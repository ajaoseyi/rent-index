import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const env = process.env
const demo = process.argv.includes('--demo') || env.DEMO === '1'
const prod = env.NODE_ENV === 'production'
const dataDir = path.resolve(env.DATA_DIR ?? 'data')

/** Keys receipt and device hashes and sessions. Losing it means receipt codes stop working. */
function loadSecret(): string {
  if (env.APP_SECRET) {
    if (env.APP_SECRET.length < 32) throw new Error('APP_SECRET must be at least 32 characters')
    return env.APP_SECRET
  }
  if (prod) throw new Error('APP_SECRET is required in production (see .env.example)')
  const file = path.join(dataDir, 'dev-secret')
  fs.mkdirSync(dataDir, { recursive: true })
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 })
  return fs.readFileSync(file, 'utf8')
}

export const config = {
  prod,
  demo,
  port: Number(env.PORT ?? 3000),
  siteUrl: (env.SITE_URL ?? `http://localhost:${env.PORT ?? 3000}`).replace(/\/$/, ''),
  dbFile: env.DB_FILE ?? path.join(dataDir, demo ? 'demo.sqlite' : 'rentdex.sqlite'),
  secret: loadSecret(),
  /** Number of trusted reverse proxies in front of the app; 0 uses the socket address. */
  trustProxy: Number(env.TRUST_PROXY ?? 0),
  contactEmail: env.CONTACT_EMAIL ?? 'set CONTACT_EMAIL',
  turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? '',
  turnstileSecret: env.TURNSTILE_SECRET ?? '',
  /** Submissions per IP per hour. Generous, because Nigerian mobile networks share addresses (CGNAT). */
  ipHourly: Number(env.IP_HOURLY_LIMIT ?? 60),
  burstArea: Number(env.BURST_AREA ?? 20),
  burstCampaign: Number(env.BURST_CAMPAIGN ?? 60),
  burstMinutes: 10,
  /** Flag a second answer from the same phone within 30 days. `npm run dev` turns it off for testing. */
  repeatCheck: !process.argv.includes('--dev'),
  qualityThreshold: 50,
  /** A published figure covers rents that started in the last this-many months. */
  windowMonths: 24,
  methodVersion: '0.1',
}
if (prod && !process.env.CONTACT_EMAIL) console.warn('CONTACT_EMAIL is not set: the privacy notice needs a real contact')
if (prod && !config.siteUrl.startsWith('https://')) console.warn('SITE_URL is not https: geolocation and secure cookies need HTTPS')
