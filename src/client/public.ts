// Small extras for the public pages. Everything works as plain links without this file.
import '../styles/public.css'
import type { Area } from '../shared/areas.ts'
import { liveMosaics } from './live-mosaic.ts'

document.documentElement.classList.add('js')
liveMosaics()
const $ = <T extends Element>(s: string, root: ParentNode = document) => root.querySelector<T>(s)

// ── Lookup dialogs ──────────────────────────────────────────────────────────
const areaDialog = $<HTMLDialogElement>('#dlg-area')
let pickerReady = false
async function mountPicker() {
  if (pickerReady || !areaDialog) return
  pickerReady = true
  const [{ render, h }, { AreaPicker }, { areasFor }] = await Promise.all([import('preact'), import('../ui/area-picker.tsx'), import('../shared/areas.ts')])
  const kind = areaDialog.dataset.kind as 'home' | 'business'
  render(h(AreaPicker, { pool: areasFor(kind), onPick: (a: Area) => visit(`/lagos/${a.slug}/${areaDialog.dataset.type}`, a.short) }), $('[data-picker]', areaDialog)!)
}
document.addEventListener('click', async (e) => {
  const el = e.target as Element
  const open = el.closest<HTMLElement>('[data-open]')
  if (open && typeof HTMLDialogElement === 'function') {
    e.preventDefault()
    if (open.dataset.open === 'area') await mountPicker()
    $<HTMLDialogElement>(`#dlg-${open.dataset.open}`)!.showModal()
    return
  }
  // Close button, or a tap on the backdrop.
  if (el.closest('[data-close]') || el instanceof HTMLDialogElement) return el.closest('dialog')!.close()
  if (el.closest('[data-list]')) {
    $('.zone-list')!.classList.add('open')
    $<HTMLDetailsElement>('.zone-list details')!.open = true
  }
  const link = el.closest<HTMLAnchorElement>('a[href^="/lagos/"]')
  if (link && !(e as MouseEvent).metaKey && !(e as MouseEvent).ctrlKey && !(e as MouseEvent).shiftKey && e.button === 0) skeleton(link.textContent?.trim() ?? '')
})

// ── Slow data: never a blank page ───────────────────────────────────────────
let saved: { el: Element; html: string } | null = null
function skeleton(what: string) {
  const card = $('.answer')
  if (!card || saved) return
  // Only if the next page is actually slow to arrive.
  const timer = setTimeout(() => {
    saved = { el: card, html: card.innerHTML }
    card.setAttribute('aria-busy', 'true')
    card.innerHTML = '<div class="sk" style="width:40%;height:22px"></div><div class="sk" style="width:70%;height:64px"></div><div style="display:flex;gap:10px"><div class="sk" style="width:30%;height:32px"></div><div class="sk" style="width:30%;height:32px"></div><div class="sk" style="width:25%;height:32px"></div></div><p class="muted" role="status"></p>'
    $('p', card)!.textContent = `Fetching ${what.length && what.length < 40 ? what : 'the answer'}…`
    scrollTo({ top: 0 })
  }, 350)
  addEventListener('pagehide', () => clearTimeout(timer), { once: true })
}
addEventListener('pageshow', (e) => {
  if (e.persisted && saved) {
    saved.el.innerHTML = saved.html
    saved.el.removeAttribute('aria-busy')
    saved = null
  }
})
function visit(url: string, what: string) {
  areaDialog?.close()
  skeleton(what)
  location.href = url
}

// ── Map: the heaviest part, so it only loads when scrolled into view on a wide screen ──
const hold = $<HTMLElement>('[data-map]')
if (hold && 'IntersectionObserver' in window) {
  new IntersectionObserver(async (entries, io) => {
    if (!entries.some((x) => x.isIntersecting)) return
    io.disconnect()
    const r = await fetch(hold.dataset.map!)
    if (r.ok) hold.outerHTML = await r.text()
  }, { rootMargin: '300px' }).observe(hold)
}
