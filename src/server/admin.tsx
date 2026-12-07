// Internal dashboard: plain server-rendered forms, no client code to ship or secure.
import { randomBytes, randomInt } from 'node:crypto'
import { Hono } from 'hono'
import type { ComponentChildren } from 'preact'
import { AREAS, areaById, areaBySlug } from '../shared/areas.ts'
import { commas, digits, naira, periodLabel } from '../shared/money.ts'
import { MIN_ANSWERS, MONTHS, OPTIONS, OPTION_KEYS, typeById } from '../shared/options.ts'
/** An area-type counts as "nearly there" from 60% of the publication threshold. */
const NEARLY = Math.ceil(MIN_ANSWERS * 0.6)
import { cleanCampaign } from '../shared/submission.ts'
import { Logo } from '../ui/kit.tsx'
import { config } from './config.ts'
import { all, audit, get, lagosDay, lagosDayStart, run, tx } from './db.ts'
import { TILES } from './map.gen.ts'
import { html } from './pages/layout.tsx'
import { leaflet } from './pages/print.tsx'
import { currentUser, hashPassword, login, logout, type User } from './security.ts'
import { benchmark, latestRelease, refresh, warm, type Row } from './stats.ts'
import { FLAGS, deleteByReceipt, type Changed } from './submissions.ts'

export const admin = new Hono<{ Variables: { user: User } }>()
const CSS = 'src/styles/admin.css'
const when = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' })
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
const form = async (c: { req: { parseBody: () => Promise<Record<string, unknown>> } }) => {
  const b = await c.req.parseBody()
  return (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '')
}

const NAV = [['/admin', 'Overview'], ['/admin/review', 'Review'], ['/admin/coverage', 'Coverage'], ['/admin/agents', 'Agents'], ['/admin/data', 'Data and releases'], ['/admin/audit', 'Audit log']]
const page = (user: User, path: string, title: string, body: ComponentChildren, msg?: ComponentChildren) => html({ title: `${title} · Rentdex admin`, noindex: true }, CSS, (
  <>
    <header class="adm-head on-ink">
      <div>
        <a href="/admin" class="logo" aria-label="Admin home"><Logo size={26} /></a>
        <nav aria-label="Admin">{NAV.map(([h, t]) => <a key={h} href={h} aria-current={h === path ? 'page' : undefined}>{t}</a>)}</nav>
        <form method="post" action="/admin/logout"><button class="b" style={{ borderColor: 'var(--color-paper)' }}>Sign out {user.name}</button></form>
      </div>
    </header>
    <main class="adm">{config.demo && <p class="msg">Demo data. Every answer here is made up.</p>}<h1>{title}</h1>{msg && <div class="msg" role="status">{msg}</div>}{body}</main>
  </>
))

// ── Sign in ─────────────────────────────────────────────────────────────────
const signIn = (error?: string) => html({ title: 'Sign in · Rentdex admin', noindex: true }, CSS, (
  <main class="signin">
    <Logo size={30} />
    <h1>Team sign-in</h1>
    {error && <p class="note note-warn" role="alert">{error}</p>}
    <form method="post" action="/admin/login" class="f">
      <label>Username<input name="code" required autocomplete="username" /></label>
      <label>Password<input name="password" type="password" required autocomplete="current-password" /></label>
      <label>6-digit code from your authenticator app<input name="otp" required inputMode="numeric" autocomplete="one-time-code" maxLength={7} /></label>
      <button class="b" style={{ justifyContent: 'center' }}>Sign in</button>
    </form>
  </main>
))
admin.get('/login', (c) => c.html(signIn()))
admin.post('/login', async (c) => {
  const f = await form(c)
  const r = login(c, f('code'), f('password'), f('otp'), true)
  if (!r.ok) return c.html(signIn(r.reason === 'limited' ? 'Too many tries. Wait 15 minutes.' : 'Those details don’t match.'), r.reason === 'limited' ? 429 : 401)
  audit(r.user.code, 'login')
  return c.redirect('/admin', 303)
})
admin.use('*', async (c, next) => {
  const user = currentUser(c)
  if (!user || user.role === 'agent') return c.redirect('/admin/login', 303)
  c.set('user', user)
  c.header('Cache-Control', 'no-store')
  await next()
})
/** Analysts can look, review and export. Accounts, releases and asking rents need an admin. */
const adminOnly = (u: User) => u.role === 'admin'
admin.post('/logout', (c) => { logout(c); return c.redirect('/admin/login', 303) })

// ── Overview ────────────────────────────────────────────────────────────────
admin.get('/', (c) => {
  const since = lagosDayStart() - 29 * 864e5
  const n = (sql: string, ...p: (string | number)[]) => get<{ n: number }>(sql, ...p)!.n
  const total = n('SELECT count(*) n FROM submissions'), valid = n(`SELECT count(*) n FROM submissions WHERE status = 'valid'`)
  const flagged = n(`SELECT count(*) n FROM submissions WHERE flags != ''`)
  const waiting = n(`SELECT count(*) n FROM submissions WHERE status IN ('review','held')`)
  const times = all<{ d: number }>(`SELECT duration d FROM submissions WHERE source = 'online' ORDER BY duration`)
  const med = times[Math.floor(times.length / 2)]?.d
  const ctr = Object.fromEntries(all<{ name: string; n: number }>('SELECT name, sum(n) n FROM counters GROUP BY name').map((r) => [r.name, r.n]))
  const online = n(`SELECT count(*) n FROM submissions WHERE source = 'online'`)
  const geoAsked = ['geo-ok', 'geo-denied', 'geo-inaccurate', 'geo-not-found'].reduce((t, k) => t + (ctr[k] ?? 0), 0)
  const geoGranted = geoAsked - (ctr['geo-denied'] ?? 0)
  const areas30 = n(`SELECT count(*) n FROM (SELECT area_id FROM submissions WHERE status = 'valid' GROUP BY area_id HAVING count(*) >= 30)`)
  const perDay = new Map(all<{ d: string; n: number; f: number }>(
    `SELECT date(created_at / 1000 + 3600, 'unixepoch') d, count(*) n, sum(flags != '') f FROM submissions WHERE created_at >= ? GROUP BY d`, since).map((r) => [r.d, r]))
  const days = Array.from({ length: 30 }, (_, i) => lagosDay(since + i * 864e5))
  const max = Math.max(1, ...[...perDay.values()].map((d) => d.n))
  const channels = all<{ ch: string; source: string; n: number; f: number; v: number }>(
    `SELECT ifnull(campaign, '(no tag)') ch, source, count(*) n, sum(flags != '') f, sum(status = 'valid') v FROM submissions GROUP BY ch, source ORDER BY n DESC LIMIT 20`)
  return c.html(page(c.get('user'), '/admin', 'Overview', (
    <>
      <div class="tiles">
        {([[commas(valid), 'valid answers (target 1,500)'], [areas30, 'areas with 30+ valid (target 5)'], [waiting, 'waiting for review'], [pct(flagged, total), 'flagged (target under 15%)'],
          [pct(online, ctr.start ?? 0), 'started to submitted online (target 60%)'], [med === undefined ? '–' : `${Math.floor(med / 60)}m ${med % 60}s`, 'median time online (target 3m)'],
          [pct(geoGranted, geoAsked), 'allowed location when asked (target 50%)']] as const).map(([v, l]) => <div class="tile" key={l}><b>{v}</b>{l}</div>)}
      </div>
      <section class="box">
        <h2>Answers per day, last 30 days</h2>
        <svg class="days" viewBox="0 0 900 170" role="img" aria-label={days.map((d) => `${d}: ${perDay.get(d)?.n ?? 0}`).join(', ')}>
          {days.map((d, i) => {
            const v = perDay.get(d)?.n ?? 0, h = (v / max) * 120
            return <g key={d}><rect x={i * 30 + 3} y={140 - h} width="24" height={h} rx="3" fill="var(--color-ink)"><title>{`${d}: ${v}`}</title></rect>{v > 0 && <text x={i * 30 + 15} y={134 - h} text-anchor="middle">{v}</text>}{i % 5 === 0 && <text x={i * 30 + 3} y="160">{d.slice(5)}</text>}</g>
          })}
        </svg>
      </section>
      <section class="box scroll">
        <h2>By channel</h2>
        <table><thead><tr><th>Link tag</th><th>How</th><th class="r">Answers</th><th class="r">Valid</th><th class="r">Flagged</th></tr></thead>
          <tbody>{channels.map((r) => <tr key={r.ch + r.source}><td>{r.ch}</td><td>{r.source}</td><td class="r">{r.n}</td><td class="r">{r.v}</td><td class="r">{pct(r.f, r.n)}</td></tr>)}</tbody></table>
      </section>
    </>
  )))
})

// ── Review queue ────────────────────────────────────────────────────────────
type Full = Row & Record<string, string | number | null>
admin.get('/review', (c) => {
  const rows = all<Full>(`SELECT s.*, u.code AS agent FROM submissions s LEFT JOIN users u ON u.id = s.agent_id WHERE s.status IN ('review','held') ORDER BY s.status, s.created_at DESC LIMIT 100`)
  const total = get<{ n: number }>(`SELECT count(*) n FROM submissions WHERE status IN ('review','held')`)!.n
  const held = get<{ n: number }>(`SELECT count(*) n FROM submissions WHERE status = 'held'`)!.n
  const peers = all<Row>(`SELECT * FROM submissions WHERE status = 'valid'`)
  return c.html(page(c.get('user'), '/admin/review', 'Review queue', (
    <section class="box">
      <p>{total} waiting{total > 100 ? ', showing the first 100' : ''}. Answers here don’t count until approved.</p>
      {held > 0 && (
        <div class="acts" style={{ margin: '12px 0' }}>
          <form method="post" action="/admin/review/held"><input type="hidden" name="to" value="valid" /><button class="b line">Approve all {held} held in bursts</button></form>
          <form method="post" action="/admin/review/held"><input type="hidden" name="to" value="rejected" /><button class="b line">Reject all {held}</button></form>
        </div>
      )}
      {rows.map((r) => {
        const area = areaById(r.area_id)!
        const same = peers.filter((p) => p.area_id === r.area_id && p.type === r.type).map((p) => p.annual).sort((a, b) => a - b)
        const extras = OPTION_KEYS.flatMap((k) => { const v = r[k === 'mainRoad' ? 'main_road' : k]; return v ? [OPTIONS[k].find(([id]) => id === v)?.[1]] : [] })
        return (
          <article class="sub" key={r.id}>
            <div>
              <h3>{naira(r.amount as number)} {periodLabel(r.period as 'year', r.years as number)} · {typeById(r.type)!.label} · {area.name}</h3>
              <p class="muted">{naira(r.annual)} a year. Started {MONTHS[r.start_month - 1]} {r.start_year}. {r.agent ? `Agent ${r.agent}` : `${r.source}`}{r.campaign ? ` · ${r.campaign}` : ''} · {r.location_method} · took {r.duration}s · score {r.quality} · {when(r.created_at)}</p>
              <p class="muted">{same.length ? `Area median for this type: ${naira(same[Math.floor(same.length / 2)])} from ${same.length} valid` : 'No valid answers yet for this area and type'}{extras.length ? `. ${extras.join(', ')}` : ''}</p>
              <ul>{String(r.flags).split(',').filter(Boolean).map((f) => <li key={f} class="flag">{FLAGS[f] ?? f}</li>)}</ul>
            </div>
            <form method="post" action="/admin/review" class="acts">
              <input type="hidden" name="id" value={r.id} />
              <button class="b" name="to" value="valid">Approve</button>
              <button class="b line" name="to" value="rejected">Reject</button>
            </form>
          </article>
        )
      })}
      {!rows.length && <p>Nothing to review.</p>}
    </section>
  )))
})
admin.post('/review', async (c) => {
  const f = await form(c), to = f('to'), u = c.get('user')
  if (to === 'valid' || to === 'rejected') {
    const r = all<Changed>(`UPDATE submissions SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ? AND status IN ('review','held') RETURNING type, area_id, created_at`, to, Date.now(), u.id, f('id'))
    if (r.length) { audit(u.code, `submission.${to}`, f('id')); if (to === 'valid') refresh(r) }
  }
  return c.redirect('/admin/review', 303)
})
admin.post('/review/held', async (c) => {
  const f = await form(c), to = f('to'), u = c.get('user')
  if (to === 'valid' || to === 'rejected') {
    const r = all<Changed>(`UPDATE submissions SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE status = 'held' RETURNING type, area_id, created_at`, to, Date.now(), u.id)
    audit(u.code, `submission.${to}.held`, `${r.length} answers`)
    if (to === 'valid') refresh(r)
  }
  return c.redirect('/admin/review', 303)
})

// ── Coverage ────────────────────────────────────────────────────────────────
admin.get('/coverage', (c) => {
  const rows = all<Row>(`SELECT * FROM submissions WHERE status = 'valid'`)
  const by = AREAS.map((a) => {
    const mine = rows.filter((r) => r.area_id === a.id)
    const types = new Map<string, Row[]>()
    for (const r of mine) types.set(r.type, [...(types.get(r.type) ?? []), r])
    return {
      a, n: mine.length, door: mine.filter((r) => r.source === 'agent').length, ready: [...types.values()].filter((v) => v.length >= MIN_ANSWERS).length,
      close: [...types].filter(([, v]) => v.length >= NEARLY && v.length < MIN_ANSWERS).map(([t, v]) => `${typeById(t)!.label} ${v.length}`),
      off: [...types].flatMap(([t, v]) => { const b = benchmark(v); return b?.diverges ? [`${typeById(t)!.label} ${Math.round(b.gap * 100)}%`] : [] }),
    }
  })
  const max = Math.max(1, ...by.map((b) => b.n))
  return c.html(page(c.get('user'), '/admin/coverage', 'Coverage', (
    <>
      <section class="box">
        <h2>Valid answers by area</h2>
        <svg class="map" viewBox="30 20 970 400" role="img" aria-label="Map of valid answers by area; the table below has the same numbers">
          {by.map(({ a, n }) => {
            const [x, y] = TILES[a.id]
            const s = n / max
            return <g key={a.id}><title>{`${a.name}: ${n}`}</title><rect x={x - 1} y={y - 1} width="22" height="22" rx="4" fill="var(--color-ink)" fill-opacity={n ? 0.12 + s * 0.88 : 0} stroke="var(--color-stone-dark)" /><text x={x + 10} y={y + 14} text-anchor="middle" fill={s > 0.5 ? 'var(--color-paper)' : 'var(--color-ink)'}>{n}</text></g>
          })}
        </svg>
      </section>
      <section class="box scroll">
        <table>
          <thead><tr><th>Area</th><th>Zone</th><th class="r">Valid</th><th class="r">Door to door</th><th class="r">Types at {MIN_ANSWERS}+</th><th>Nearly there ({NEARLY}–{MIN_ANSWERS - 1})</th><th>Online vs door-to-door gap over 25%</th></tr></thead>
          <tbody>{by.sort((x, y) => y.n - x.n).map((b) => <tr key={b.a.id}><td>{b.a.name}</td><td>{b.a.zone.name}</td><td class="r">{b.n}</td><td class="r">{b.door}</td><td class="r">{b.ready}</td><td>{b.close.join(', ')}</td><td>{b.off.join(', ')}</td></tr>)}</tbody>
        </table>
      </section>
    </>
  )))
})

// ── Agents ──────────────────────────────────────────────────────────────────
const agentsPage = (u: User, msg?: ComponentChildren) => {
  const rows = all<User & { n: number; today: number; flagged: number; rejected: number; gps: number; secs: number }>(
    `SELECT u.*, count(s.id) n, ifnull(sum(s.created_at >= ?), 0) today, ifnull(sum(s.flags != ''), 0) flagged, ifnull(sum(s.status = 'rejected'), 0) rejected,
     ifnull(sum(s.location_method = 'gps'), 0) gps, ifnull(avg(s.duration), 0) secs
     FROM users u LEFT JOIN submissions s ON s.agent_id = u.id WHERE u.role = 'agent' GROUP BY u.id ORDER BY u.active DESC, u.code`, lagosDayStart())
  return page(u, '/admin/agents', 'Field agents', (
    <>
      <section class="box scroll">
        <p class="muted">Spot-check 5% of each agent’s work. High flags, few GPS fixes or very fast forms are the first signs to look at.</p>
        <table>
          <thead><tr><th>ID</th><th>Name</th><th>Areas</th><th class="r">Today</th><th class="r">Total</th><th class="r">Flagged</th><th class="r">Rejected</th><th class="r">GPS</th><th class="r">Avg time</th><th></th></tr></thead>
          <tbody>{rows.map((a) => (
            <tr key={a.id}>
              <td>{a.code}</td><td>{a.name}{a.active ? '' : ' (off)'}</td><td>{a.areas.split(',').filter(Boolean).map((s) => areaBySlug(s)?.short).join(', ')}</td>
              <td class="r">{a.today}/{a.daily_target}</td><td class="r">{a.n}</td><td class="r">{pct(a.flagged, a.n)}</td><td class="r">{pct(a.rejected, a.n)}</td><td class="r">{pct(a.gps, a.n)}</td><td class="r">{Math.round(a.secs)}s</td>
              <td>{adminOnly(u) && <form method="post" action="/admin/agents/toggle"><input type="hidden" name="id" value={a.id} /><button class="b line">{a.active ? 'Switch off' : 'Switch on'}</button></form>}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
      {adminOnly(u) && (
        <section class="box">
          <h2>Add an agent</h2>
          <form method="post" action="/admin/agents" class="f">
            <label>Name on ID card<input name="name" required maxLength={30} placeholder="Tunde A." /></label>
            <label>Daily target<input name="target" type="number" min="1" max="200" value="25" required /></label>
            <label>Areas (slugs, commas)<input name="areas" placeholder="yaba,surulere" /></label>
            <button class="b">Create</button>
          </form>
        </section>
      )}
      <section class="box">
        <h2>QR leaflet</h2>
        <form method="get" action="/admin/leaflet" class="f"><label>Link tag<input name="c" required pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{0,31}" value="leaflet" /></label><button class="b">Open leaflet</button></form>
      </section>
    </>
  ), msg)
}
admin.get('/agents', (c) => c.html(agentsPage(c.get('user'))))
admin.post('/agents', async (c) => {
  const u = c.get('user')
  if (!adminOnly(u)) return c.text('Not allowed', 403)
  const f = await form(c)
  let code: string
  do code = `RDX-${randomInt(1000, 10000)}`
  while (get('SELECT 1 FROM users WHERE code = ?', code))
  const pass = randomBytes(6).toString('base64url')
  const areas = f('areas').split(',').map((s) => s.trim().toLowerCase()).filter((s) => areaBySlug(s)).join(',')
  const target = Math.min(200, Math.max(1, Number(f('target')) || 25))
  run('INSERT INTO users (code, name, role, password_hash, daily_target, areas) VALUES (?, ?, ?, ?, ?, ?)', code, f('name').slice(0, 30) || 'Agent', 'agent', hashPassword(pass), target, areas)
  audit(u.code, 'agent.create', code)
  return c.html(agentsPage(u, <>Created <code>{code}</code> with passcode <code>{pass}</code>. Write it down now: it won’t be shown again. They sign in at <code>{config.siteUrl}/agent</code></>))
})
admin.post('/agents/toggle', async (c) => {
  const u = c.get('user')
  if (!adminOnly(u)) return c.text('Not allowed', 403)
  const id = Number((await form(c))('id'))
  tx(() => {
    run(`UPDATE users SET active = 1 - active WHERE id = ? AND role = 'agent'`, id)
    run(`DELETE FROM sessions WHERE user_id = ? AND user_id IN (SELECT id FROM users WHERE role = 'agent')`, id)
    audit(u.code, 'agent.toggle', String(id))
  })
  return c.redirect('/admin/agents', 303)
})
admin.get('/leaflet', (c) => c.html(leaflet(cleanCampaign(c.req.query('c')) ?? 'leaflet')))

// ── Data: releases, export, deletion, asking rents ──────────────────────────
const dataPage = (u: User, msg?: ComponentChildren) => {
  const rel = latestRelease()
  const next = new Date(Date.now() + 91 * 864e5).toISOString().slice(0, 10)
  const since = get<{ n: number }>(`SELECT count(*) n FROM submissions WHERE status = 'valid' AND created_at > ?`, rel?.at ?? 0)!.n
  const ask = all<{ area_id: number; type: string; median: number; source: string; as_of: string }>('SELECT * FROM asking ORDER BY area_id, type')
  return page(u, '/admin/data', 'Data and releases', (
    <>
      <section class="box">
        <h2>Publish an update</h2>
        <p>{rel ? `Last update ${when(rel.at)}.` : 'Nothing is public yet.'} {since} valid answers since then. Publishing makes every area and type with {MIN_ANSWERS}+ answers visible on the public pages.</p>
        {adminOnly(u) && <form method="post" action="/admin/release" class="f" style={{ marginTop: '12px' }}><label>Next update due<input type="date" name="next" value={next} required /></label><button class="b">Publish now</button></form>}
      </section>
      <section class="box">
        <h2>Export clean data</h2>
        <p>Valid answers only. No receipt, device or agent details. For internal use: single answers must never be published.</p>
        <p style={{ marginTop: '12px' }}><a class="b line" href="/admin/export.csv">Download CSV</a></p>
      </section>
      <section class="box">
        <h2>Delete by receipt code</h2>
        <p>People can do this themselves at <a href="/data-requests">/data-requests</a>. Use this for requests by email.</p>
        <form method="post" action="/admin/delete" class="f" style={{ marginTop: '12px' }}><label>Receipt code<input name="receipt" required maxLength={12} autocomplete="off" /></label><button class="b">Delete answer</button></form>
      </section>
      <section class="box">
        <h2>Asking rents</h2>
        <p>Listing medians for the “below listed rents” comparison. One per line: <code>area-slug, type, median, q1, q3, source, as of</code>. q1 and q3 can be empty.</p>
        {adminOnly(u) && (
          <form method="post" action="/admin/asking" class="f" style={{ marginTop: '12px' }}>
            <label>Lines to add or replace<textarea name="csv" required placeholder="yaba, mini-flat, 2200000, 1800000, 2800000, Nigeria Property Centre, Nov 2026" /></label><button class="b">Save</button>
          </form>
        )}
        <div class="scroll"><table><tbody>{ask.map((r) => <tr key={`${r.area_id}${r.type}`}><td>{areaById(r.area_id)?.name}</td><td>{typeById(r.type)?.label}</td><td class="r">{naira(r.median)}</td><td>{r.source}</td><td>{r.as_of}</td></tr>)}</tbody></table></div>
      </section>
    </>
  ), msg)
}
admin.get('/data', (c) => c.html(dataPage(c.get('user'))))
admin.post('/release', async (c) => {
  const u = c.get('user')
  if (!adminOnly(u)) return c.text('Not allowed', 403)
  const next = (await form(c))('next')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return c.html(dataPage(u, 'Pick a date for the next update.'), 400)
  run('INSERT INTO releases (at, next_date, by) VALUES (?, ?, ?)', Date.now(), next, u.code)
  audit(u.code, 'release')
  warm() // the new figures are worked out now, while the admin waits, not by the first visitor
  return c.html(dataPage(u, <>Published. <a href="/">See the public page</a></>))
})
admin.post('/delete', async (c) => {
  const u = c.get('user')
  return c.html(dataPage(u, deleteByReceipt((await form(c))('receipt'), u.code) ? 'Deleted.' : 'No answer has that code.'))
})
admin.post('/asking', async (c) => {
  const u = c.get('user')
  if (!adminOnly(u)) return c.text('Not allowed', 403)
  const csv = (await form(c))('csv')
  const bad: string[] = []
  let ok = 0
  tx(() => {
    for (const line of csv.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [slug, type, median, q1, q3, source, asOf] = line.split(',').map((v) => v.trim())
      const area = areaBySlug(slug ?? ''), m = Number(digits(median ?? ''))
      if (!area || !typeById(type ?? '') || !m || !source || !asOf) { bad.push(line.slice(0, 60)); continue }
      run('INSERT OR REPLACE INTO asking (area_id, type, median, q1, q3, source, as_of) VALUES (?, ?, ?, ?, ?, ?, ?)',
        area.id, type, m, Number(digits(q1)) || null, Number(digits(q3)) || null, source.slice(0, 80), asOf.slice(0, 40))
      ok++
    }
    audit(u.code, 'asking.save', `${ok} rows`)
  })
  return c.html(dataPage(u, `${ok} saved.${bad.length ? ` Couldn’t read: ${bad.join(' | ')}` : ''}`))
})

const EXPORT = ['created_day', 'source', 'use', 'kind', 'type', 'area_id', 'micro_area', 'lga', 'state', 'cell', 'location_method', 'area_version', 'amount', 'period', 'years', 'annual',
  'start_year', 'start_month', 'tenancy', 'previous_annual', 'band', 'hours', 'meter', 'road', 'flooding', 'water', 'units', 'age', 'gated', 'size', 'floor', 'main_road', 'floor_area', 'quality']
admin.get('/export.csv', (c) => {
  const rows = all<Record<string, string | number | null>>(`SELECT *, date(created_at / 1000 + 3600, 'unixepoch') created_day FROM submissions WHERE status = 'valid' ORDER BY created_day, area_id, type, annual`)
  const q = (v: string | number | null) => (v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
  audit(c.get('user').code, 'export', `${rows.length} answers`)
  const lines = [['area', 'zone', ...EXPORT].join(','), ...rows.map((r) => [areaById(r.area_id as number)!.name, areaById(r.area_id as number)!.zone.name, ...EXPORT.map((k) => r[k])].map(q).join(','))]
  return c.body(`﻿${lines.join('\r\n')}`, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="rentdex-${lagosDay()}.csv"` })
})

admin.get('/audit', (c) => c.html(page(c.get('user'), '/admin/audit', 'Audit log', (
  <section class="box scroll"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead>
    <tbody>{all<{ id: number; at: number; actor: string; action: string; detail: string }>('SELECT * FROM audit ORDER BY id DESC LIMIT 300').map((r) => <tr key={r.id}><td>{when(r.at)}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.detail}</td></tr>)}</tbody></table></section>
))))
