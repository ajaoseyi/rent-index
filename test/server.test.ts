import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { beforeEach, test } from 'node:test'
import type { ResultPayload } from '../src/shared/submission.ts'
import { sample } from './sample.ts'

process.env.DB_FILE = ':memory:'
process.env.APP_SECRET = 'test-secret-test-secret-test-secret!'
process.env.IP_HOURLY_LIMIT = '100000'
const { app } = await import('../src/server/app.tsx')
const { all, db, get, purge, run } = await import('../src/server/db.ts')
const { hashPassword, newTotpSecret, totp } = await import('../src/server/security.ts')
const { cell, drivers, invalidate, quantile, renewalRise, trend } = await import('../src/server/stats.ts')
const { areaBySlug } = await import('../src/shared/areas.ts')
const { MIN_ANSWERS: M } = await import('../src/shared/options.ts')

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const form = (path: string, body: Record<string, string>, headers: Record<string, string> = {}) =>
  app.request(`http://localhost${path}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'http://localhost', ...headers }, body: new URLSearchParams(body) })
const send = async (p: Parameters<typeof sample>[0] = {}) => {
  const r = await post('/api/submissions', sample(p))
  assert.equal(r.status, 200, await r.clone().text())
  return ((await r.json()) as { result: ResultPayload }).result
}
const IN = { headers: { cookie: 'rdx_in=1' } } // has answered, so the index pages open
const status = (id: string) => get<{ status: string; flags: string }>('SELECT status, flags FROM submissions WHERE id = ?', id)!
/** Distinct plausible rents, spread over time so they don't look like a burst. */
const fill = async (n: number, p: Parameters<typeof sample>[0] = {}) => {
  for (let i = 0; i < n; i++) {
    await send({ amount: 1_500_000 + i * 50_000, ...p })
    run('UPDATE submissions SET created_at = created_at - 3600000')
  }
}
const yaba = { kind: 'area' as const, area: areaBySlug('yaba')! }

beforeEach(() => { db.exec('DELETE FROM submissions; DELETE FROM releases; DELETE FROM sessions; DELETE FROM users; DELETE FROM asking;'); invalidate() })

test('quantiles', () => {
  const v = (a: number[]): [number, number][] => a.map((x) => [x, 1])
  assert.equal(quantile(v([1, 2, 3]), 0.5), 2)
  assert.equal(quantile(v([1, 2, 3, 4]), 0.5), 2.5)
  assert.equal(quantile([[10, 1], [20, 3]], 0.5) > 15, true)
  // A weight-3 answer counts exactly like three identical answers.
  const expand = (a: [number, number][]) => a.flatMap(([x, w]) => Array<[number, number]>(w).fill([x, 1]))
  for (const a of [[[10, 1], [20, 3], [30, 1], [40, 1], [50, 1]], [[10, 3], [20, 1], [30, 1], [40, 3]], [[5, 1], [6, 3], [7, 3], [9, 1]]] as [number, number][][]) {
    for (const q of [0.04, 0.25, 0.5, 0.75, 0.96]) assert.equal(quantile(a, q), quantile(expand(a), q), `${JSON.stringify(a)} q=${q}`)
  }
  assert.equal(quantile([[10, 1], [20, 3], [30, 1], [40, 1], [50, 1]], 0.5), 20)
})

test('result: first, thin, then comparison at the threshold', async () => {
  let r = await send({ amount: 1_000_000 })
  assert.deepEqual([r.n, r.comparison], [1, null])
  await fill(M - 2)
  r = await send({ amount: 2_000_000, startMonth: 1, micro: 'Yaba', type: 'self-contain' })
  assert.equal(r.n, 1) // another type starts its own count
  r = await send({ amount: 1_200_000 })
  assert.equal(r.n, M)
  assert.ok(r.comparison)
  assert.equal(r.comparison.bins.reduce((a, b) => a + b), M)
  assert.ok(r.comparison.payLessThan > r.comparison.payMoreThan)
})

test('an answer waiting for review cannot unlock the comparison', async () => {
  await fill(M - 1)
  const r = await send({ amount: 25_000_000 })
  assert.deepEqual([r.n, r.comparison], [M - 1, null])
})

test('public page shows nothing below the threshold, and nothing before a release', async () => {
  await fill(M - 1)
  run(`INSERT INTO releases (at, next_date, by) VALUES (?, '2030-01-01', 't')`, Date.now())
  assert.deepEqual([cell(yaba, 'mini-flat').figure, cell(yaba, 'mini-flat').live], [null, M - 1])
  let page = await (await app.request('/lagos/yaba/mini-flat', IN)).text()
  assert.match(page, /Not enough answers yet/)
  assert.doesNotMatch(page, /₦1,[5-9]/)
  await send({ amount: 1_950_000 })
  assert.equal(cell(yaba, 'mini-flat').figure, null) // arrived after the release
  run(`INSERT INTO releases (at, next_date, by) VALUES (?, '2030-01-01', 't')`, Date.now() + 1)
  assert.equal(cell(yaba, 'mini-flat').figure?.n, M)
  page = await (await app.request('/lagos/yaba/mini-flat', IN)).text()
  assert.match(page, new RegExp(`${M} answers · `))
  assert.match(page, /Early figure/)
})

test('rent more than 24 months old does not count in the headline', async () => {
  await fill(12, { startYear: new Date().getFullYear() - 4 })
  assert.equal(cell(yaba, 'mini-flat').live, 0)
})

test('retries are idempotent; a taken receipt is refused', async () => {
  const s = sample()
  assert.equal((await post('/api/submissions', s)).status, 200)
  assert.equal((await post('/api/submissions', s)).status, 200)
  assert.equal(all('SELECT * FROM submissions').length, 1)
  assert.equal((await post('/api/submissions', { ...sample(), receipt: s.receipt })).status, 409)
})

test('flags: fast alone counts, device repeat, identical and unusual go to review', async () => {
  const device = randomUUID(), ids = Array.from({ length: 4 }, () => randomUUID())
  await send({ id: ids[0], device, duration: 12 })
  await send({ id: ids[1], device, amount: 2_100_000 })
  await send({ id: ids[2] })
  await send({ id: ids[3], amount: 24_000_000 })
  assert.deepEqual(ids.map(status).map((s) => [s.status, s.flags]), [['valid', 'fast'], ['review', 'device'], ['review', 'identical'], ['review', 'unusual']])
})

test('outlier against the area median', async () => {
  await fill(10, { })
  const id = randomUUID()
  await send({ id, amount: 560_000 })
  assert.deepEqual({ ...status(id) }, { status: 'review', flags: 'outlier' })
})

test('a burst holds the whole batch', async () => {
  for (let i = 0; i < 21; i++) await send({ amount: 1_500_000 + i * 10_000 })
  assert.deepEqual(all<{ status: string; n: number }>('SELECT status, count(*) n FROM submissions GROUP BY status').map((r) => ({ ...r })), [{ status: 'held', n: 21 }])
})

test('kept figures match a full recalculation after submissions, a release, a held burst and deletions', async () => {
  const ikeja = { kind: 'area' as const, area: areaBySlug('ikeja-gra')! }
  const scopes = [yaba, ikeja, { kind: 'zone' as const, zone: yaba.area.zone.id }, { kind: 'zone' as const, zone: ikeja.area.zone.id }, { kind: 'lagos' as const }]
  const snapshot = () => scopes.flatMap((s) => ['mini-flat', 'self-contain'].map((t) => JSON.stringify([cell(s, t), trend(s, t), drivers(s, t), renewalRise(s, t)])))
  const fresh = () => { const kept = snapshot(); invalidate(); assert.deepEqual(kept, snapshot()) }

  const keep: ReturnType<typeof sample>[] = []
  for (let i = 0; i < 12; i++) {
    const s = sample({ amount: 1_500_000 + i * 50_000, startMonth: 1 + (i % 12) })
    keep.push(s)
    await post('/api/submissions', s)
    await send({ areaId: ikeja.area.id, micro: null, amount: 4_000_000 + i * 100_000, type: 'self-contain' })
    run('UPDATE submissions SET created_at = created_at - 3600000')
  }
  invalidate() // the test moved dates in the database directly
  run(`INSERT INTO releases (at, next_date, by) VALUES (?, '2030-01-01', 't')`, Date.now())
  snapshot() // fill what is kept
  for (let i = 0; i < 3; i++) await send({ amount: 1_600_000 + i * 10_000 }) // after the release: live counts move, figures don't
  assert.equal(cell(yaba, 'mini-flat').live, 15)
  assert.equal(cell(yaba, 'mini-flat').figure?.n, 12)
  fresh()
  // A deletion from before the release changes the published figure for the area, its zone and Lagos.
  assert.equal((await form('/data-requests', { receipt: keep[0].receipt })).status, 200)
  assert.equal(cell(yaba, 'mini-flat').figure?.n, 11)
  assert.equal(cell({ kind: 'lagos' }, 'mini-flat').figure?.n, 11)
  fresh()
  // Optional answers arriving later for answers from before the release: patched in memory, same as a full reload.
  const before = JSON.stringify(drivers(yaba, 'mini-flat'))
  for (const [i, s] of keep.slice(1).entries()) {
    const r = await post(`/api/submissions/${s.id}/extras`, { receipt: s.receipt, band: i % 2 ? 'A' : 'C', flooding: i % 3 ? 'never' : 'enters', gated: i % 2 ? 'yes' : 'no' })
    assert.equal(r.status, 204)
  }
  assert.notEqual(JSON.stringify(drivers(yaba, 'mini-flat')), before)
  fresh()
  // A burst holds earlier answers in the same area: only that group is reloaded.
  for (let i = 0; i < 21; i++) await send({ amount: 1_700_000 + i * 10_000 })
  assert.equal(cell(yaba, 'mini-flat').live, 11)
  fresh()
})

test('extras arrive after the answer and replace the earlier ones', async () => {
  const s = sample()
  assert.equal((await post('/api/submissions', s)).status, 200)
  const extras = (b: unknown) => post(`/api/submissions/${s.id}/extras`, b)
  const row = () => get<{ band: string | null; flooding: string | null; size: string | null }>('SELECT band, flooding, size FROM submissions WHERE id = ?', s.id)!

  assert.equal((await extras({ receipt: s.receipt, band: 'A' })).status, 204)
  assert.deepEqual({ ...row() }, { band: 'A', flooding: null, size: null })
  // The last send wins; a cleared choice is cleared; a business-only answer on a home is ignored.
  assert.equal((await extras({ receipt: s.receipt, flooding: 'never', size: '10-30' })).status, 204)
  assert.deepEqual({ ...row() }, { band: null, flooding: 'never', size: null })

  assert.equal((await extras({ receipt: 'WRONG-CODE-123', band: 'A' })).status, 400)
  const other = sample()
  assert.equal((await extras({ receipt: other.receipt, band: 'A' })).status, 404) // someone else's code
  assert.equal((await post(`/api/submissions/${other.id}/extras`, { receipt: other.receipt })).status, 404) // not sent yet
  assert.equal((await extras({ receipt: s.receipt, band: 'Z' })).status, 400)
  assert.equal((await extras({ receipt: s.receipt, amount: 1 })).status, 400) // only the optional answers
  assert.equal(row().flooding, 'never')

  run('UPDATE submissions SET created_at = created_at - ?', 8 * 864e5)
  assert.equal((await extras({ receipt: s.receipt, band: 'A' })).status, 410)
})

test('nothing identifying is stored', async () => {
  const s = sample()
  await post('/api/submissions', s)
  const row = JSON.stringify(get('SELECT * FROM submissions'))
  assert.ok(!row.includes(s.receipt) && !row.includes(s.device!))
  const cols = all<{ name: string }>('PRAGMA table_info(submissions)').map((c) => c.name)
  assert.ok(!cols.some((c) => /lat|lng|lon|ip$|addr|phone|email|name/.test(c)), cols.join())
  run('UPDATE submissions SET created_at = created_at - ?', 31 * 864e5)
  purge()
  assert.equal(get<{ device_hash: null }>('SELECT device_hash FROM submissions')!.device_hash, null)
})

test('refusals: honeypot, extra fields, bad cell', async () => {
  assert.equal((await post('/api/submissions', { ...sample(), website: 'x' })).status, 400)
  assert.equal((await post('/api/submissions', { ...sample(), lat: 6.5 })).status, 400)
  assert.equal((await post('/api/submissions', sample({ locationMethod: 'gps', cell: '882a100d25fffff' }))).status, 400) // New York
  assert.equal(all('SELECT * FROM submissions').length, 0)
})

test('delete by receipt code', async () => {
  const s = sample()
  await post('/api/submissions', s)
  assert.equal((await form('/data-requests', { receipt: '2222-2222' })).status, 404)
  assert.equal((await form('/data-requests', { receipt: s.receipt.toLowerCase() })).status, 200)
  assert.equal(all('SELECT * FROM submissions').length, 0)
})

test('no-JavaScript form', async () => {
  const opera = await app.request('/share?c=wa', { headers: { 'user-agent': 'Opera/9.80 (Android; Opera Mini/36)' } })
  assert.equal(opera.headers.get('location'), '/share/basic?c=wa')
  const v = { use: 'home', areaId: '20', type: 'mini-flat', amount: '₦1,800,000', per: 'year', startMonth: '1', startYear: String(new Date().getFullYear()), consent: '1', t0: String(Date.now() - 9e4), c: '' }
  const ok = await form('/share/basic', v)
  assert.equal(ok.status, 200)
  assert.match(await ok.text(), /Receipt code/)
  assert.equal(get<{ source: string }>('SELECT source FROM submissions')!.source, 'basic')
  assert.match(await (await form('/share/basic', { ...v, type: 'shop' })).text(), /Pick a home type/)
})

const cookie = (r: Response) => r.headers.get('set-cookie')!.split(';')[0]
test('agents: sign in, submit, quota', async () => {
  run(`INSERT INTO users (code, name, role, password_hash) VALUES ('RDX-1', 'Tunde A.', 'agent', ?)`, hashPassword('pw'))
  assert.equal((await post('/api/agent/submissions', sample())).status, 401)
  assert.equal((await post('/api/agent/login', { code: 'rdx-1', password: 'no' })).status, 401)
  const h = { cookie: cookie(await post('/api/agent/login', { code: 'rdx-1', password: 'pw' })) }
  assert.equal((await post('/api/agent/submissions', sample({ device: undefined }), h)).status, 200)
  assert.equal(((await (await app.request('/api/agent/me', { headers: h })).json()) as { today: number }).today, 1)
  assert.equal((await app.request('/admin', { headers: h })).headers.get('location'), '/admin/login') // agents are not staff
})

test('admin: two-factor, roles, review, export, cross-site posts', async () => {
  const secret = newTotpSecret()
  for (const role of ['admin', 'analyst']) run('INSERT INTO users (code, name, role, password_hash, totp_secret) VALUES (?, ?, ?, ?, ?)', role, role, role, hashPassword('pw'), secret)
  const otp = totp(secret, Math.floor(Date.now() / 30_000))
  assert.equal((await form('/admin/login', { code: 'admin', password: 'pw', otp: '000000' })).status, 401)
  const a = { cookie: cookie(await form('/admin/login', { code: 'admin', password: 'pw', otp })) }
  assert.equal((await form('/admin/login', { code: 'admin', password: 'pw', otp })).status, 401) // a code works once
  const b = { cookie: cookie(await form('/admin/login', { code: 'analyst', password: 'pw', otp })) }

  const id = randomUUID()
  await send({ id, amount: 24_000_000 })
  assert.match(await (await app.request('/admin/review', { headers: a })).text(), /24,000,000/)
  assert.equal((await form('/admin/review', { id, to: 'valid' }, { ...a, origin: 'https://evil.example' })).status, 403)
  await form('/admin/review', { id, to: 'valid' }, b)
  assert.equal(status(id).status, 'valid')
  assert.equal((await form('/admin/release', { next: '2030-01-01' }, b)).status, 403)
  assert.equal((await form('/admin/release', { next: '2030-01-01' }, a)).status, 200)
  await form('/admin/asking', { csv: 'yaba, mini-flat, 2200000, , , NPC, Nov 2026\nnope, x' }, a)
  assert.equal(get<{ median: number }>('SELECT median FROM asking')!.median, 2_200_000)

  const csv = await (await app.request('/admin/export.csv', { headers: b })).text()
  assert.match(csv, /Yaba/)
  assert.doesNotMatch(csv, /receipt|device|agent/)
  for (const p of ['', '/coverage', '/agents', '/data', '/audit', '/leaflet']) assert.equal((await app.request(`/admin${p}`, { headers: a })).status, 200, p)
})

test('public routes', async () => {
  for (const [p, s] of [['/', 200], ['/lagos/mini-flat', 200], ['/lagos/zone/ikeja-north/shop', 200], ['/lagos/yaba', 302], ['/lagos/computer-village/mini-flat', 302], ['/lagos/nowhere', 404],
    ['/lagos/yaba/castle', 404], ['/card/lagos/yaba/mini-flat.png', 200], ['/map', 200], ['/privacy', 200], ['/method', 200], ['/share', 200], ['/agent', 200], ['/healthz', 200]] as const) {
    assert.equal((await app.request(p, IN)).status, s, p)
  }
})

test('index pages ask for a rent first', async () => {
  const r = await app.request('/lagos/yaba/mini-flat?x=1')
  assert.equal(r.status, 302)
  assert.equal(r.headers.get('location'), '/share?next=%2Flagos%2Fyaba%2Fmini-flat%3Fx%3D1')
  assert.equal((await app.request('/')).headers.get('location'), '/share?next=%2F')
  assert.equal((await app.request('/lagos/nowhere')).status, 404)
  assert.equal((await app.request('/', { headers: { 'user-agent': 'WhatsApp/2.23' } })).status, 200) // link previews
  for (const p of ['/privacy', '/method', '/share', '/card/lagos/yaba/mini-flat.png']) assert.equal((await app.request(p)).status, 200, p)
  // "I don't pay rent" lets them in, and only to a page on this site
  const skip = await app.request('/share/skip?next=%2Flagos%2Fyaba')
  assert.equal(skip.headers.get('location'), '/lagos/yaba')
  assert.match(skip.headers.get('set-cookie')!, /^rdx_in=1;/)
  for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example']) {
    assert.equal((await app.request(`/share/skip?next=${encodeURIComponent(bad)}`)).headers.get('location'), '/', bad)
  }
  // An answer through the simple form lets them in too
  const v = { use: 'home', areaId: '20', type: 'mini-flat', amount: '1800000', per: 'year', startMonth: '1', startYear: String(new Date().getFullYear()), consent: '1', t0: String(Date.now() - 9e4), c: '' }
  assert.match((await form('/share/basic', v)).headers.get('set-cookie')!, /^rdx_in=1;/)
})
