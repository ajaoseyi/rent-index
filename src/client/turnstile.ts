// Optional invisible bot check. Only loaded when the server has a Turnstile key, and only at the moment of sending.
interface Turnstile { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void }
declare global { interface Window { turnstile?: Turnstile } }

let script: Promise<void> | null = null
const load = () => (script ??= new Promise((ok, fail) => {
  const s = document.createElement('script')
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  s.onload = () => ok()
  s.onerror = () => { script = null; fail(new Error('turnstile')) }
  document.head.append(s)
}))

export async function challenge(sitekey: string): Promise<string> {
  await load()
  const box = document.createElement('div')
  document.body.append(box)
  return new Promise<string>((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('timeout')), 15_000)
    window.turnstile!.render(box, { sitekey, appearance: 'interaction-only', callback: ok, 'error-callback': () => fail(new Error('turnstile')) })
    void timer
  }).finally(() => box.remove())
}
