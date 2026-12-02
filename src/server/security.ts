import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { config } from './config.ts'
import { get, run } from './db.ts'

export const hmac = (purpose: string, value: string) => createHmac('sha256', config.secret).update(`${purpose}:${value}`).digest('hex')

// ── Passwords and two-factor ────────────────────────────────────────────────
export function hashPassword(pw: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${scryptSync(pw, salt, 32).toString('hex')}`
}
export function checkPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'))
}
const DUMMY = hashPassword('no such user')

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const newTotpSecret = () => Array.from(randomBytes(32), (b) => B32[b & 31]).join('')
export function totp(secret: string, step: number) {
  let bits = ''
  for (const ch of secret) bits += B32.indexOf(ch).toString(2).padStart(5, '0')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(step))
  const h = createHmac('sha1', key).update(msg).digest()
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0')
}
const usedSteps = new Map<number, number>()
function checkTotp(userId: number, secret: string, code: string) {
  const now = Math.floor(Date.now() / 30_000)
  for (const s of [now - 1, now, now + 1]) {
    if (totp(secret, s) === code && s > (usedSteps.get(userId) ?? 0)) {
      usedSteps.set(userId, s) // a code works once
      return true
    }
  }
  return false
}

// ── Rate limits: memory only, never written anywhere ────────────────────────
const hits = new Map<string, number[]>()
export function limited(key: string, max: number, windowMs: number) {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs)
  if (recent.length >= max) return true
  recent.push(now)
  hits.set(key, recent)
  return false
}
setInterval(() => {
  const cut = Date.now() - 36e5
  for (const [k, v] of hits) if (v[v.length - 1] < cut) hits.delete(k)
}, 6e5).unref()

export function clientIp(c: Context) {
  if (config.trustProxy > 0) {
    const chain = (c.req.header('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    const ip = chain[chain.length - config.trustProxy]
    if (ip) return ip
  }
  try {
    return getConnInfo(c).remote.address ?? 'unknown'
  } catch {
    return 'unknown' // in-process test requests have no socket
  }
}

// ── Users and sessions ──────────────────────────────────────────────────────
export interface User {
  id: number; code: string; name: string; role: 'admin' | 'analyst' | 'agent'
  password_hash: string; totp_secret: string | null; daily_target: number; areas: string; active: number
}
const COOKIE = 'rdx_session'
const DAYS = { admin: 0.5, analyst: 0.5, agent: 30 } // agents work offline for days at a time

export type Login = { ok: true; user: User } | { ok: false; reason: 'limited' | 'wrong' }
export function login(c: Context, code: string, password: string, otp: string, staff: boolean): Login {
  if (limited(`login-ip:${clientIp(c)}`, 30, 9e5) || limited(`login:${code.toLowerCase()}`, 8, 9e5)) return { ok: false, reason: 'limited' }
  const user = get<User>('SELECT * FROM users WHERE code = ? AND active = 1', code)
  const passOk = checkPassword(password, user?.password_hash ?? DUMMY)
  if (!user || !passOk || staff === (user.role === 'agent')) return { ok: false, reason: 'wrong' }
  // Staff accounts always need the second factor; one without it cannot sign in at all.
  if (staff && (!user.totp_secret || !checkTotp(user.id, user.totp_secret, otp.replace(/\s/g, '')))) return { ok: false, reason: 'wrong' }
  const token = randomBytes(32).toString('base64url')
  const ms = DAYS[user.role] * 864e5
  run('INSERT INTO sessions VALUES (?, ?, ?)', hmac('session', token), user.id, Date.now() + ms)
  setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: config.siteUrl.startsWith('https'), path: '/', maxAge: ms / 1000 })
  return { ok: true, user }
}
export function currentUser(c: Context): User | undefined {
  const token = getCookie(c, COOKIE)
  if (!token) return
  return get<User>(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1',
    hmac('session', token), Date.now(),
  )
}
export function logout(c: Context) {
  const token = getCookie(c, COOKIE)
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', hmac('session', token))
  deleteCookie(c, COOKIE, { path: '/' })
}

// ── Bot check (optional) ────────────────────────────────────────────────────
export async function humanCheck(token: unknown, ip: string): Promise<boolean> {
  if (!config.turnstileSecret) return true
  if (typeof token !== 'string' || !token) return false
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.turnstileSecret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    })
    return ((await r.json()) as { success: boolean }).success
  } catch {
    return false
  }
}
