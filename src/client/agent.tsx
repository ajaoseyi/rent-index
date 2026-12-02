import { useEffect, useState } from 'preact/hooks'
import { Icon } from '../ui/kit.tsx'
import { local, onQueue, queue, type AgentInfo } from './device.ts'
import { loadLookup } from './locate.ts'
import { Foot } from './steps.tsx'

// Kept on the phone so the agent can carry on for days without a signal.
const listeners = new Set<() => void>()
const save = (a: AgentInfo | null) => {
  if (a) local.set('rdx.agent', a)
  else local.remove('rdx.agent')
  listeners.forEach((fn) => fn())
}
const today = () => new Date(Date.now() + 36e5).toISOString().slice(0, 10)

export function useAgent(): AgentInfo | null {
  const [a, set] = useState(() => local.get<AgentInfo>('rdx.agent'))
  useEffect(() => {
    const fn = () => set(local.get<AgentInfo>('rdx.agent'))
    listeners.add(fn)
    return () => void listeners.delete(fn)
  }, [])
  return a
}

export async function loadAgent(): Promise<'ok' | 'signed-out' | 'offline'> {
  try {
    const r = await fetch('/api/agent/me')
    if (r.status === 401) {
      await r.text() // finish the response, so the connection is freed
      return 'signed-out'
    }
    if (!r.ok) return 'offline'
    save((await r.json()) as AgentInfo)
    // Fetch the location files now, so "Use my location" works later without a signal.
    loadLookup().catch(() => {})
    return 'ok'
  } catch {
    return 'offline'
  }
}

export function AgentBar() {
  const a = useAgent()
  const [waiting, setWaiting] = useState(() => queue().length)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const net = () => setOnline(navigator.onLine)
    const off = onQueue(() => setWaiting(queue().length))
    addEventListener('online', net)
    addEventListener('offline', net)
    return () => { off(); removeEventListener('online', net); removeEventListener('offline', net) }
  }, [])
  if (!a) return null
  const done = (a.day === today() ? a.today : 0) + waiting
  const label = `${online ? (waiting ? 'Sending' : 'Synced') : 'Offline'}${waiting ? ` · ${waiting} waiting` : ''}`
  return (
    <div class="agent-bar on-ink">
      <span><Icon name="person" size={16} />Agent {a.code} · {a.name}</span>
      <span class="num"><span><b>{done}</b>/{a.target} today</span></span>
      <span class={online && !waiting ? '' : 'off'} role="status"><i />{label}</span>
    </div>
  )
}

export function AgentSignIn({ done, waiting }: { done: () => void; waiting: number }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e: Event) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget as HTMLFormElement)
    setBusy(true)
    setError('')
    try {
      const r = await fetch('/api/agent/login', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: f.get('code'), password: f.get('password') }),
      })
      if (r.ok) { await loadAgent(); done() }
      else setError(r.status === 429 ? 'Too many tries. Wait 15 minutes and try again.' : 'That agent ID and passcode don’t match.')
    } catch {
      setError('You need a connection to sign in. After that you can work offline.')
    }
    setBusy(false)
  }
  return (
    <form onSubmit={send} style={{ display: 'contents' }}>
      <main class="screen roomy">
        <h1 tabIndex={-1}>Agent sign-in</h1>
        {waiting > 0 && <p>{waiting} {waiting === 1 ? 'answer is' : 'answers are'} safe on this phone and will be sent once you sign in.</p>}
        <label class="q"><span class="q-label">Agent ID</span><span class="field"><input name="code" required autocomplete="username" autocapitalize="characters" placeholder="RDX-0142" /></span></label>
        <label class="q"><span class="q-label">Passcode</span><span class="field"><input name="password" type="password" required autocomplete="current-password" /></span></label>
        {error && <div class="error" role="alert"><Icon name="info" />{error}</div>}
      </main>
      <Foot><button class="btn" disabled={busy}>Sign in</button></Foot>
    </form>
  )
}

export function QrScreen({ back }: { back: () => void }) {
  const [svg, setSvg] = useState('')
  const a = useAgent()
  const url = `${location.origin}/share?c=qr-${(a?.code ?? 'agent').toLowerCase()}`
  useEffect(() => {
    import('qrcode-generator').then(({ default: qrcode }) => {
      const q = qrcode(0, 'M')
      q.addData(url)
      q.make()
      setSvg(q.createSvgTag({ scalable: true, margin: 0 }))
    })
  }, [url])
  return (
    <>
      <main class="screen roomy">
        <h1 tabIndex={-1}>Scan with your phone camera</h1>
        <p>No name, no phone number, no address. It takes 2 minutes.</p>
        <div class="qr" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: svg }} />
        <p class="muted" style={{ textAlign: 'center', overflowWrap: 'anywhere' }}>{url.replace(/^https?:\/\//, '')}</p>
      </main>
      <Foot><button type="button" class="btn line" onClick={back}>Back</button></Foot>
    </>
  )
}
