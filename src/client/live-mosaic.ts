// Brings the brand mosaic to life: tiles morph between the 12 shapes, turn, and change colour on a
// springy curve. Every shape is one box with a border radius, a turn and a squash, so CSS can tween
// any shape into any other. The server sends a still SVG and the recipe; this file swaps one for the
// other. Without JavaScript, or when the person asks for reduced motion, the still picture stays.
import { PLAY, mosaicTiles, pickTile } from '../shared/mosaic.ts'

// Kinds: 0 circle, 1 dot, 2 square, 3 quarter disc, 4 half disc, 5 ring.
// Each of the 12 generator shapes is a kind at a turn (degrees, clockwise) of its upright form.
const SHAPES: [number, number][] = [[0, 0], [0, 0], [1, 0], [2, 0], [3, 0], [3, 90], [3, 270], [4, 0], [4, 180], [4, 90], [4, 270], [5, 0]]
// Upright forms: the quarter is round at bottom right; the half is a dome over a flat base.
const RADIUS = ['50%', '50%', '0%', '0% 0% 100% 0% / 0% 0% 100% 0%', '50% 50% 0% 0% / 100% 100% 0% 0%', '50%']
const SCALE = ['1, 1', '.5, .5', '1, 1', '1, 1', '1, .5', '.98, .98']
// Kinds that look the same after a quarter turn: they get a playful extra turn instead.
const ROUND = new Set([0, 1, 2, 5])

const TICK = 150
/** On average a tile changes once every this many milliseconds. */
const EVERY = 18000
const WAVE_EVERY = 7000

interface Live { el: HTMLElement; i: number; j: number; kind: number; turn: number; colour: string; out?: boolean }

const paint = (n: string) => (n === 'ink' || n === 'paper' ? `var(--color-${n})` : `var(--zone-${n})`)
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

function draw(t: Live) {
  const s = t.el.style
  s.background = paint(t.colour)
  s.borderRadius = RADIUS[t.kind]
  s.transform = `rotate(${t.turn}deg) scale(${t.out ? '0, 0' : SCALE[t.kind]})`
  t.el.classList.toggle('ring', t.kind === 5)
}

/** Turns toward `target` (an upright turn for that kind) the short way round. */
function turnTo(t: Live, target: number) {
  const delta = ((((target - t.turn) % 360) + 540) % 360) - 180
  t.turn += delta === 0 && ROUND.has(t.kind) ? pick([-90, 90]) : delta
}

/** The colour behind the mosaic, so ring holes match it on any background. */
function backdrop(el: Element | null): string {
  for (; el; el = el.parentElement) {
    const c = getComputedStyle(el).backgroundColor
    if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c
  }
  return 'var(--color-paper)'
}

function liven(box: HTMLElement) {
  box.dataset.live = '1'
  const [cols, rows, seed] = box.dataset.grid!.split(' ').map(Number)
  const base = box.dataset.base ?? 'ink'
  const skip = box.dataset.skip?.split(' ') ?? []
  const bits = box.dataset.keep ?? ''
  const colours = PLAY.filter((c) => !skip.includes(c))
  // The server already chose which cells hold a tile; the seed fills in the rest exactly as drawn.
  const kept = (x: number, y: number) => {
    const k = Math.round(x * cols - 0.5) * rows + Math.round(y * rows - 0.5)
    return (parseInt(bits[k >> 2] ?? '0', 16) >> (3 - (k & 3))) & 1
  }
  const R = 0.357
  const tiles: Live[] = []
  const frag = document.createDocumentFragment()
  for (const { i, j, keep, colour, shape } of mosaicTiles({ cols, rows, seed, base, skip, density: kept })) {
    if (!keep) continue
    const el = document.createElement('i')
    const s = el.style
    s.left = `${((i + 0.5 - R) / cols) * 100}%`
    s.top = `${((j + 0.5 - R) / rows) * 100}%`
    s.width = `${((2 * R) / cols) * 100}%`
    s.height = `${((2 * R) / rows) * 100}%`
    const t: Live = { el, i, j, kind: SHAPES[shape][0], turn: SHAPES[shape][1], colour }
    draw(t)
    tiles.push(t)
    frag.append(el)
  }
  box.style.setProperty('--hole', backdrop(box.parentElement))
  box.replaceChildren(frag)
  if (!tiles.length) return

  const change = (t: Live, delay = 0) => {
    t.el.style.transitionDelay = `${delay}ms`
    if (t.out) {
      t.out = false
    } else if (Math.random() < 0.12) {
      // Breathe: shrink away, then come back as a new tile.
      t.out = true
      draw(t)
      setTimeout(() => change(t), 700 + Math.random() * 900)
      return
    }
    let next = pickTile(Math.random, colours, base)
    if (next.colour === t.colour && next.shape !== 11 && SHAPES[next.shape][0] === t.kind) next = pickTile(Math.random, colours, base)
    const [kind, turn] = SHAPES[next.shape]
    t.kind = kind
    t.colour = next.colour
    turnTo(t, turn)
    draw(t)
  }

  // A ripple runs across from one corner: every tile it passes turns a quarter, some take a new colour.
  const wave = () => {
    const fromRight = Math.random() < 0.5, fromBottom = Math.random() < 0.5
    for (const t of tiles) {
      if (t.out) continue
      const d = (fromRight ? cols - 1 - t.i : t.i) + (fromBottom ? rows - 1 - t.j : t.j) * 0.8
      t.el.style.transitionDelay = `${Math.round(d * 32)}ms`
      t.turn += fromRight ? -90 : 90
      if (Math.random() < 0.3) t.colour = pickTile(Math.random, colours, base).colour
      draw(t)
    }
  }

  let seen = true
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting }) : null
  io?.observe(box)
  let carry = 0, sinceWave = WAVE_EVERY - 2200
  const timer = setInterval(() => {
    if (!box.isConnected) {
      clearInterval(timer)
      io?.disconnect()
      return
    }
    if (document.hidden || !seen) return
    carry += (tiles.length * TICK) / EVERY
    for (; carry >= 1; carry--) change(pick(tiles), Math.random() * TICK)
    if ((sinceWave += TICK) >= WAVE_EVERY) {
      sinceWave = 0
      wave()
    }
  }, TICK)
}

/** Brings every live mosaic under `root` to life, once. */
export function liveMosaics(root: ParentNode = document) {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
  root.querySelectorAll<HTMLElement>('.mosaic[data-grid]:not([data-live])').forEach(liven)
}
