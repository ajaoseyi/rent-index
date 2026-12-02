// npm run cli -- create-admin <username> [analyst]   first team account, with two-factor
// npm run cli -- backup <file>                       safe copy while the app is running
// npm run demo                                       made-up data in its own database
import { randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs'

const [cmd, arg, extra] = process.argv.slice(2)
if (cmd === 'seed-demo') process.env.DEMO = '1'

const { config } = await import('./server/config.ts')
if (cmd === 'seed-demo') {
  if (config.prod) throw new Error('Demo data is not for production')
  for (const s of ['', '-wal', '-shm']) fs.rmSync(config.dbFile + s, { force: true })
}
const { audit, db, run, tx } = await import('./server/db.ts')
const { hashPassword, newTotpSecret } = await import('./server/security.ts')

if (cmd === 'create-admin' && arg) {
  const role = extra === 'analyst' ? 'analyst' : 'admin'
  const pass = randomBytes(12).toString('base64url')
  const secret = newTotpSecret()
  run('INSERT INTO users (code, name, role, password_hash, totp_secret) VALUES (?, ?, ?, ?, ?)', arg, arg, role, hashPassword(pass), secret)
  audit('cli', 'user.create', `${arg} (${role})`)
  console.log(`\n${role} "${arg}" created. Shown once:\n\n  Password:           ${pass}\n  Authenticator key:  ${secret}\n  Setup link:         otpauth://totp/Rentdex:${encodeURIComponent(arg)}?secret=${secret}&issuer=Rentdex\n\nSign in at ${config.siteUrl}/admin\n`)
} else if (cmd === 'backup' && arg) {
  run('VACUUM INTO ?', arg)
  console.log(`Saved ${arg}`)
} else if (cmd === 'seed-demo') {
  const { AREAS, TIERS, AREA_VERSION } = await import('./shared/areas.ts')
  const { PROPERTY_TYPES, typeById } = await import('./shared/options.ts')
  const { newReceipt } = await import('./shared/receipt.ts')
  const { hmac } = await import('./server/security.ts')
  let seed = 42
  const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]
  const bell = () => (r() + r() + r() + r() - 2) / 1.2
  const now = new Date()

  for (const [code, name, role, totp] of [['demo-admin', 'Demo', 'admin', 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'], ['RDX-0142', 'Tunde A.', 'agent', null]] as const) {
    run('INSERT INTO users (code, name, role, password_hash, totp_secret, areas) VALUES (?, ?, ?, ?, ?, ?)', code, name, role, hashPassword('demo-pass'), totp, role === 'agent' ? 'yaba,surulere' : '')
  }
  const add = (areaId: number, typeId: string, monthsAgo: number, status = 'valid', flags = '') => {
    const area = AREAS.find((a) => a.id === areaId)!, type = typeById(typeId)!
    const tier = TIERS[area.tier ?? 'middle']
    const band = pick(['A', 'A', 'B', 'C', 'D', 'unknown']), road = pick(['tarred-good', 'tarred-bad', 'untarred-ok', 'untarred-hard'])
    const flooding = pick(['never', 'never', 'heavy-rain', 'every-season', 'enters']), gated = pick(['yes', 'no', 'no'])
    let rent = Math.sqrt(tier.low * tier.high) * type.scale * Math.exp(bell() * 0.35) * 0.985 ** monthsAgo
    if (band === 'A') rent *= 1.14
    if (road === 'tarred-good') rent *= 1.08
    if (flooding === 'enters') rent *= 0.84
    if (gated === 'yes') rent *= 1.12
    if (status !== 'valid') rent *= 5
    const annual = Math.max(60_000, Math.round(rent / 50_000) * 50_000)
    const start = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1)
    const agent = r() < 0.3, renewal = r() < 0.4
    run(
      `INSERT INTO submissions (id, receipt_hash, created_at, source, agent_id, campaign, use, kind, type, area_id, micro_area, lga, location_method, area_version, amount, period, years, annual,
       start_year, start_month, tenancy, previous_annual, band, road, flooding, gated, duration, quality, flags, status) VALUES (${Array(30).fill('?').join(',')})`,
      randomUUID(), hmac('receipt', newReceipt()), now.getTime() - 864e5 - Math.floor(r() * 60) * 864e5, agent ? 'agent' : 'online', agent ? 2 : null, agent ? null : pick(['whatsapp', 'instagram', 'x', 'leaflet', null]),
      type.kind, type.kind, typeId, areaId, area.micro[0] ?? null, area.lga, agent ? 'gps' : pick(['gps', 'manual']), AREA_VERSION, annual, 'year', 1, annual,
      start.getFullYear(), start.getMonth() + 1, renewal ? 'renewal' : 'new', renewal ? Math.round((annual * (0.7 + r() * 0.2)) / 10_000) * 10_000 : null,
      band, road, flooding, gated, 60 + Math.floor(r() * 180), flags ? 70 : 100, flags, status)
  }
  tx(() => {
    for (const a of AREAS) {
      const business = a.use === 'Business'
      for (const t of PROPERTY_TYPES) {
        if (t.id.startsWith('other') || (business && t.kind === 'home')) continue
        const popular = ['mini-flat', 'self-contain', '2-bed-flat', 'shop'].includes(t.id)
        const n = a.slug === 'yaba' ? (t.kind === 'home' ? { 'mini-flat': 96, duplex: 4, '4-bed-flat': 7 }[t.id] ?? 24 : 11)
          : a.slug === 'ojodu' ? (t.id === 'self-contain' ? 7 : 3) : Math.floor(r() * (popular ? 34 : 13))
        for (let i = 0; i < n; i++) add(a.id, t.id, Math.floor(r() * 18))
      }
    }
    for (const [name, n] of [['start', 8200], ['geo-ok', 2600], ['geo-denied', 1500], ['geo-inaccurate', 300], ['geo-manual', 1900]] as const) {
      run('INSERT INTO counters (day, name, n) VALUES (?, ?, ?)', now.toISOString().slice(0, 10), name, n)
    }
    for (let i = 0; i < 6; i++) add(pick([20, 22, 27]), 'mini-flat', 2, 'review', 'unusual,outlier')
    for (const [id, f] of [[20, 1.22], [22, 1.18], [27, 1.15]] as const) {
      const m = Math.round((2_300_000 * f) / 50_000) * 50_000
      run('INSERT INTO asking VALUES (?, ?, ?, ?, ?, ?, ?)', id, 'mini-flat', m, m * 0.8, m * 1.3, 'made-up listing data', 'demo')
    }
    run('INSERT INTO releases (at, next_date, by) VALUES (?, ?, ?)', now.getTime() - 36e5, new Date(now.getTime() + 90 * 864e5).toISOString().slice(0, 10), 'demo')
  })
  console.log('Demo data ready.\n  Agent:  RDX-0142 / demo-pass at /agent\n  Admin:  demo-admin / demo-pass at /admin, authenticator key JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP')
} else {
  console.log('Commands: create-admin <username> [analyst] | backup <file> | seed-demo')
}
db.close()
