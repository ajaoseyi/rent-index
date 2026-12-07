import { randomUUID } from 'node:crypto'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { getCookie, setCookie } from 'hono/cookie'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { renderToString } from 'preact-render-to-string'
import { areaById, areaBySlug, zoneById } from '../shared/areas.ts'
import { digits, checkRent, isImpossible, type Period } from '../shared/money.ts'
import { DEFAULT_TYPE, typeById, type PropertyType } from '../shared/options.ts'
import { newReceipt } from '../shared/receipt.ts'
import { GATE_COOKIE, cleanCampaign, parseExtras, parseSubmission, safeNext } from '../shared/submission.ts'
import { Logo } from '../ui/kit.tsx'
import { admin } from './admin.tsx'
import { config } from './config.ts'
import { count, get, lagosDay, lagosDayStart } from './db.ts'
import { basicForm, basicResult, contactPage, dataRequestPage, methodPage, notFoundPage, privacyPage } from './pages/docs.tsx'
import { TileMap, indexPage, scopePath } from './pages/index-page.tsx'
import { html } from './pages/layout.tsx'
import { shareCard } from './pages/print.tsx'
import { clientIp, currentUser, humanCheck, limited, login } from './security.ts'
import type { Scope } from './stats.ts'
import { deleteByReceipt, saveExtras, saveSubmission } from './submissions.ts'

export const app = new Hono()

app.onError((e, c) => {
  if (e instanceof HTTPException) return e.getResponse()
  console.error(e) // never logs the request, its body or its address
  return c.text('Something went wrong on our side. Please try again.', 500)
})
app.use(compress())
app.use(secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", ...(config.turnstileSiteKey ? ['https://challenges.cloudflare.com'] : [])],
    frameSrc: config.turnstileSiteKey ? ['https://challenges.cloudflare.com'] : ["'none'"],
    styleSrc: ["'self'", "'unsafe-inline'"], // style attributes for chart positions
    imgSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
  },
  referrerPolicy: 'same-origin',
  permissionsPolicy: { geolocation: ['self'], camera: [], microphone: [] },
  strictTransportSecurity: config.siteUrl.startsWith('https') ? 'max-age=31536000' : false,
}))
app.use(bodyLimit({ maxSize: 64 * 1024 }))
app.use(csrf({ origin: (o, c) => o === new URL(c.req.url).origin || o === config.siteUrl }))

// ── Static files ────────────────────────────────────────────────────────────
const year = 'public, max-age=31536000, immutable'
app.use('/assets/*', serveStatic({ root: 'dist/client', onFound: (_p, c) => c.header('Cache-Control', year) }))
app.use('/geo/*', serveStatic({ root: 'dist/client', onFound: (_p, c) => c.header('Cache-Control', 'public, max-age=86400') }))
for (const f of ['/sw.js', '/icon.svg', '/app.webmanifest']) app.get(f, serveStatic({ root: 'dist/client', onFound: (_p, c) => c.header('Cache-Control', 'no-cache') }))
app.get('/robots.txt', (c) => c.text(config.demo ? 'User-agent: *\nDisallow: /\n' : 'User-agent: *\nDisallow: /admin\nDisallow: /agent\nDisallow: /api\n'))
app.get('/healthz', (c) => c.json({ ok: !!get('SELECT 1') }))

// ── Answer first ────────────────────────────────────────────────────────────
// People see the index only after they've shared their rent or said they don't pay any. The cookie holds no
// identifier, just "1". Link-preview bots and signed-in staff and agents go straight through.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|lighthouse/i
const letIn = (c: Context) => setCookie(c, GATE_COOKIE, '1', { path: '/', sameSite: 'Lax', secure: config.siteUrl.startsWith('https'), maxAge: 365 * 86400 })
const unlocked = (c: Context) => getCookie(c, GATE_COOKIE) === '1' || BOT.test(c.req.header('user-agent') ?? '') || !!currentUser(c)
const gate = (c: Context) => {
  const u = new URL(c.req.url)
  return c.redirect(`/share?${new URLSearchParams({ next: u.pathname + u.search })}`)
}
app.get('/share/skip', (c) => {
  letIn(c)
  return c.redirect(safeNext(c.req.query('next')))
})

// ── Form ────────────────────────────────────────────────────────────────────
const shell = (c: Context, agent: boolean) => {
  const area = areaBySlug(c.req.query('area') ?? '')
  const type = typeById(c.req.query('t') ?? '')
  c.header('Cache-Control', 'no-cache')
  const basic = `/share/basic?${new URLSearchParams({ c: cleanCampaign(c.req.query('c')) ?? '', area: area?.slug ?? '', next: safeNext(c.req.query('next')) })}`
  return c.html(html({
    title: agent ? 'Agent | Rentdex' : 'How much rent do you really pay? | Rentdex', noindex: agent, path: '/share',
    description: 'See how your rent compares in 2 minutes. No name. No phone number. Your exact location never leaves your phone.',
    image: `/card/lagos/${area ? `${area.slug}/` : ''}${type?.id ?? 'mini-flat'}.png`,
  }, 'src/client/form.tsx', (
    <div id="app" class="app">
      <header class="top"><Logo /></header>
      <main class="screen roomy"><h1>How much rent do you really pay?</h1><p class="muted">Loading…</p>
        <noscript><p><a class="btn" href={basic}>Open the simple form</a></p></noscript>
      </main>
    </div>
  ), { 'data-turnstile': config.turnstileSiteKey || undefined }))
}
app.get('/share', (c) => {
  // Opera Mini runs pages on its own servers, so the full form can't work there.
  if (/Opera Mini/i.test(c.req.header('user-agent') ?? '')) return c.redirect(`/share/basic${new URL(c.req.url).search}`)
  return shell(c, false)
})
app.get('/agent', (c) => shell(c, true))

const EVENTS = new Set(['start', 'geo-ok', 'geo-denied', 'geo-inaccurate', 'geo-not-found', 'geo-manual'])
app.post('/api/events', async (c) => {
  const b = await c.req.json().catch(() => null) as { name?: string; campaign?: string } | null
  if (b?.name && EVENTS.has(b.name) && !limited(`ev:${clientIp(c)}`, 300, 36e5)) count(b.name, cleanCampaign(b.campaign))
  return c.body(null, 204)
})

const tooMany = (c: Context) => limited(`sub:${clientIp(c)}`, config.ipHourly, 36e5)
app.post('/api/submissions', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'body' }, 400)
  if (body.website) return c.json({ error: 'refused' }, 400) // honeypot
  const p = parseSubmission(body)
  if (!p.ok) return c.json({ error: p.error }, 400)
  if (tooMany(c)) return c.json({ error: 'busy' }, 429)
  if (!(await humanCheck(body.turnstile, clientIp(c)))) return c.json({ error: 'challenge' }, 403)
  const r = saveSubmission(p.value, 'online')
  return r.ok ? c.json({ result: r.result }) : c.json({ error: r.error }, r.error === 'receipt-taken' ? 409 : 400)
})

// The optional screens, after the answer is already saved. The receipt code is the proof, for agents too.
app.post('/api/submissions/:id/extras', async (c) => {
  if (limited(`ext:${clientIp(c)}`, config.ipHourly * 4, 36e5)) return c.json({ error: 'busy' }, 429)
  const p = parseExtras(await c.req.json().catch(() => null))
  if (!p.ok) return c.json({ error: p.error }, 400)
  const r = saveExtras(c.req.param('id'), p.value)
  return r === 'ok' ? c.body(null, 204) : c.json({ error: r }, r === 'missing' ? 404 : 410)
})

app.get('/share/basic', (c) => {
  count('start', cleanCampaign(c.req.query('c')))
  return c.html(basicForm({ c: c.req.query('c') ?? '', area: c.req.query('area') ?? '', next: safeNext(c.req.query('next')) }))
})
app.post('/share/basic', async (c) => {
  const raw = await c.req.parseBody()
  const v = Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string'))
  if (v.website) return c.html(basicForm({}), 400)
  const years = Number(v.per)
  const period: Period = v.per === 'month' || v.per === 'year' ? v.per : 'years'
  const business = typeById(v.type)?.kind === 'business'
  const body = {
    id: randomUUID(), receipt: newReceipt(), consent: v.consent === '1', use: v.use, type: v.type, areaId: Number(v.areaId), micro: null, cell: null, locationMethod: 'manual',
    amount: Number(digits(v.amount ?? '')), period, years: period === 'years' ? years : 1, startYear: Number(v.startYear), startMonth: Number(v.startMonth),
    band: v.band || undefined, hours: v.hours || undefined, road: v.road || undefined, flooding: v.flooding || undefined,
    duration: Math.max(0, Math.round((Date.now() - Number(v.t0 || 0)) / 1000)), campaign: v.c || undefined,
  }
  const p = parseSubmission(body)
  if (!p.ok) {
    const area = areaById(body.areaId)
    const money = p.error === 'amount' && area && typeById(v.type) && isImpossible(checkRent(body, v.type, area))
    return c.html(basicForm(v, {
      type: `Pick a ${business ? 'home' : 'business'} type, or change “Home or business?”.`, area: 'That area is a market district, so it only takes business spaces.',
      start: 'That date is in the future. Check the month and year.', consent: 'Please tick the box to agree.',
    }[p.error] ?? (money || p.error === 'amount' ? 'That can’t be a rent amount. Check the number and how often you pay it.' : 'Please answer every question that isn’t optional.')), 400)
  }
  if (tooMany(c)) return c.html(basicForm(v, 'Rentdex is busy right now. Please try again later.'), 429)
  const r = saveSubmission(p.value, 'basic')
  if (r.ok) letIn(c)
  return r.ok ? c.html(basicResult(r.result, p.value.receipt, p.value.areaId, p.value.type)) : c.html(basicForm(v, 'Please try again.'), 409)
})

// ── Field agents ────────────────────────────────────────────────────────────
app.post('/api/agent/login', async (c) => {
  const b = await c.req.json().catch(() => ({})) as { code?: unknown; password?: unknown }
  if (typeof b.code !== 'string' || typeof b.password !== 'string' || b.password.length > 200) return c.json({ error: 'wrong' }, 401)
  const r = login(c, b.code.trim(), b.password, '', false)
  return r.ok ? c.json({ ok: true }) : c.json({ error: r.reason }, r.reason === 'limited' ? 429 : 401)
})
const agentUser = (c: Context) => {
  const u = currentUser(c)
  return u?.role === 'agent' ? u : undefined
}
app.get('/api/agent/me', (c) => {
  const u = agentUser(c)
  c.header('Cache-Control', 'no-store')
  if (!u) return c.json({ error: 'signed-out' }, 401)
  const { n } = get<{ n: number }>('SELECT count(*) n FROM submissions WHERE agent_id = ? AND created_at >= ?', u.id, lagosDayStart())!
  return c.json({ code: u.code, name: u.name, target: u.daily_target, today: n, day: lagosDay(), areas: u.areas.split(',').filter(Boolean) })
})
app.post('/api/agent/submissions', async (c) => {
  const u = agentUser(c)
  if (!u) return c.json({ error: 'signed-out' }, 401)
  const p = parseSubmission(await c.req.json().catch(() => null))
  if (!p.ok) return c.json({ error: p.error }, 400)
  const r = saveSubmission(p.value, 'agent', u)
  return r.ok ? c.json({ result: r.result }) : c.json({ error: r.error }, r.error === 'receipt-taken' ? 409 : 400)
})

// ── Public index ────────────────────────────────────────────────────────────
/** Turns the path after /lagos/ into a scope and type. null = not found; a string = redirect. */
function resolve(parts: string[]): { scope: Scope; type: PropertyType } | string | null {
  const lagos: Scope = { kind: 'lagos' }
  const mini = typeById(DEFAULT_TYPE.home)!
  if (!parts.length) return { scope: lagos, type: mini }
  if (parts.length === 1 && typeById(parts[0])) return { scope: lagos, type: typeById(parts[0])! }
  const isZone = parts[0] === 'zone'
  const [slug, typeId, extra] = isZone ? parts.slice(1) : parts
  const area = isZone ? undefined : areaBySlug(slug ?? '')
  const zone = isZone ? zoneById(slug ?? '') : undefined
  if ((!area && !zone) || extra !== undefined) return null
  const scope: Scope = area ? { kind: 'area', area } : { kind: 'zone', zone: zone!.id }
  const fallback = DEFAULT_TYPE[area?.use === 'Business' ? 'business' : 'home']
  if (!typeId) return scopePath(scope, fallback)
  const type = typeById(typeId)
  if (!type) return null
  // Market districts have no homes.
  if (area?.use === 'Business' && type.kind === 'home') return scopePath(scope, fallback)
  return { scope, type }
}
const index = (c: Context, parts: string[]) => {
  const r = resolve(parts)
  if (r === null) return c.html(notFoundPage(), 404)
  if (!unlocked(c)) return gate(c)
  if (typeof r === 'string') return c.redirect(r)
  c.header('Cache-Control', 'private, max-age=60')
  c.header('Vary', 'Cookie')
  return c.html(indexPage(r.scope, r.type))
}
app.get('/', (c) => index(c, []))
app.get('/lagos', (c) => c.redirect('/'))
app.get('/lagos/*', (c) => index(c, c.req.path.split('/').slice(2).filter(Boolean)))
app.get('/card/lagos/*', (c) => {
  if (!c.req.path.endsWith('.png')) return c.notFound()
  const r = resolve(c.req.path.slice(0, -4).split('/').slice(3).filter(Boolean))
  if (!r || typeof r === 'string') return c.notFound()
  return c.body(new Uint8Array(shareCard(r.scope, r.type)), 200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' })
})
app.get('/map', (c) => {
  c.header('Cache-Control', 'public, max-age=86400')
  return c.html(renderToString(<TileMap current={areaBySlug(c.req.query('area') ?? '')} type={typeById(c.req.query('type') ?? '')?.id} />))
})

app.get('/privacy', (c) => c.html(privacyPage()))
app.get('/method', (c) => c.html(methodPage()))
app.get('/contact', (c) => c.html(contactPage()))
app.get('/data-requests', (c) => c.html(dataRequestPage()))
app.post('/data-requests', async (c) => {
  if (limited(`del:${clientIp(c)}`, 20, 36e5)) return c.html(dataRequestPage('limited'), 429)
  const { receipt } = await c.req.parseBody()
  const ok = typeof receipt === 'string' && deleteByReceipt(receipt, 'respondent')
  return c.html(dataRequestPage(ok ? 'deleted' : 'missing'), ok ? 200 : 404)
})

app.route('/admin', admin)
app.notFound((c) => c.html(notFoundPage(), 404))
