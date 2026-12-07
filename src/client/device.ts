// Everything the phone keeps: the answer in progress, the queue of unsent answers, the agent's details.
import { newReceipt } from '../shared/receipt.ts'
import { GATE_COOKIE, type Extras, type ResultPayload, type Submission } from '../shared/submission.ts'

// Storage can be blocked in some in-app browsers; fall back to memory so the form still works.
const memory = new Map<string, string>()
const store = (kind: 'localStorage' | 'sessionStorage') => ({
  get<T>(key: string): T | null {
    try {
      const v = window[kind].getItem(key) ?? memory.get(key)
      return v ? (JSON.parse(v) as T) : null
    } catch {
      const v = memory.get(key)
      return v ? (JSON.parse(v) as T) : null
    }
  },
  set(key: string, value: unknown) {
    const v = JSON.stringify(value)
    try {
      window[kind].setItem(key, v)
      memory.delete(key)
    } catch {
      memory.set(key, v)
    }
  },
  remove(key: string) {
    memory.delete(key)
    try { window[kind].removeItem(key) } catch { /* blocked */ }
  },
})
export const local = store('localStorage')
export const session = store('sessionStorage')

/** crypto.randomUUID needs a 2021+ browser; this works on older Android WebViews too. */
export function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function deviceToken() {
  let t = local.get<string>('rdx.device')
  if (!t) local.set('rdx.device', (t = uuid()))
  return t
}

export interface Shared { at: number; area: string }
export const lastShared = () => {
  const s = local.get<Shared>('rdx.shared')
  return s && Date.now() - s.at < 30 * 864e5 ? s : null
}

/** Opens the index pages on this phone. Set when an answer is queued (even offline) or someone says they don't pay rent. */
export const letIn = () => {
  document.cookie = `${GATE_COOKIE}=1; path=/; max-age=${365 * 86400}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`
}
/** Shared before the gate existed: let them through without asking again. */
export const sharedBefore = () => !!local.get<Shared>('rdx.shared')

export interface AgentInfo { code: string; name: string; target: number; today: number; day: string; areas: string[] }

// ── Queue ───────────────────────────────────────────────────────────────────
/** An answer. Items queued before extras existed have no kind. */
export interface Queued { kind?: 'answer'; payload: Submission & { website?: string }; agent: boolean }
/** The optional screens for an answer already queued or sent. Only the latest copy is kept. */
export interface QueuedExtras { kind: 'extras'; id: string; extras: Extras }
type Item = Queued | QueuedExtras
const QUEUE = 'rdx.queue'
const all = () => local.get<Item[]>(QUEUE) ?? []
const key = (x: Item) => (x.kind === 'extras' ? `x:${x.id}` : x.payload.id)
const isAnswer = (x: Item): x is Queued => x.kind !== 'extras'
/** Answers still waiting to go. */
export const queue = () => all().filter(isAnswer)
const listeners = new Set<() => void>()
export const onQueue = (fn: () => void) => { listeners.add(fn); return () => void listeners.delete(fn) }
const write = (q: Item[]) => { local.set(QUEUE, q); listeners.forEach((fn) => fn()) }
export const enqueue = (item: Item) => write([...all().filter((x) => key(x) !== key(item)), item])
const drop = (k: string) => write(all().filter((x) => key(x) !== k))

export type Sent =
  | { state: 'sent'; result: ResultPayload; receipt: string }
  | { state: 'waiting'; why: 'offline' | 'sign-in' | 'busy' }
  | { state: 'refused' }

async function post(item: Queued): Promise<Sent> {
  let turnstile: string | undefined
  if (!item.agent) {
    const key = document.documentElement.dataset.turnstile
    if (key) turnstile = await import('./turnstile.ts').then((m) => m.challenge(key)).catch(() => undefined)
  }
  let r: Response
  try {
    r = await fetch(item.agent ? '/api/agent/submissions' : '/api/submissions', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...item.payload, turnstile }),
    })
  } catch {
    return { state: 'waiting', why: 'offline' }
  }
  if (r.ok) return { state: 'sent', ...((await r.json()) as { result: ResultPayload }), receipt: item.payload.receipt }
  if (r.status === 401) return { state: 'waiting', why: 'sign-in' }
  if (r.status === 409) {
    // Another answer already has this code. Vanishingly rare, so just take a new one and try again.
    const payload = { ...item.payload, receipt: newReceipt() }
    const next = { ...item, payload }
    enqueue(next)
    // Extras waiting for this answer must prove ownership with the new code.
    const x = all().find((q): q is QueuedExtras => q.kind === 'extras' && q.id === payload.id)
    if (x) enqueue({ ...x, extras: { ...x.extras, receipt: payload.receipt } })
    return post(next)
  }
  if (r.status === 400) return { state: 'refused' }
  return { state: 'waiting', why: 'busy' }
}

/** Sent, refused for good (drop it), or try again later. */
async function postExtras(x: QueuedExtras): Promise<'done' | 'offline' | 'later'> {
  try {
    const r = await fetch(`/api/submissions/${x.id}/extras`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x.extras),
    })
    return r.ok || (r.status >= 400 && r.status < 429) ? 'done' : 'later'
  } catch {
    return 'offline'
  }
}

let running: Promise<Map<string, Sent>> | null = null
/** Send everything waiting, in order. An item leaves the queue only when the server has answered it for good. */
export function sync(): Promise<Map<string, Sent>> {
  return (running ??= (async () => {
    const out = new Map<string, Sent>()
    for (const k of all().map(key)) {
      const item = all().find((x) => key(x) === k) // re-read: a retry may have changed its receipt
      if (!item) continue
      if (!isAnswer(item)) {
        if (queue().some((a) => a.payload.id === item.id)) continue // its answer hasn't gone yet
        const r = await postExtras(item)
        if (r === 'done') drop(k)
        else if (r === 'offline') break
        continue
      }
      const r = await post(item)
      out.set(item.payload.id, r)
      if (r.state !== 'waiting') drop(k)
      if (r.state === 'refused') drop(`x:${item.payload.id}`)
      else if (r.state === 'waiting' && r.why === 'offline') break
    }
    return out
  })().finally(() => { running = null }))
}

/** Is anything (answer or extras) still waiting to go? */
export const pending = () => all().length > 0

/** The item must already be enqueued. */
export async function submit(item: Queued): Promise<Sent> {
  // A background sync may be running, with or without this item in its list.
  const earlier = running && (await running).get(item.payload.id)
  return earlier || ((await sync()).get(item.payload.id) ?? { state: 'waiting', why: 'offline' })
}

export const ping = (name: string, campaign?: string) => {
  fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, campaign }), keepalive: true }).catch(() => {})
}
