// "Many tiny pieces make one picture": the brand mosaic, drawn from a seed instead of shipping the art.
export const PLAY = ['lagoon', 'hibiscus', 'sky', 'palm', 'danfo', 'laterite', 'lilac', 'okra', 'adire']

export interface MosaicOptions {
  cols: number
  rows: number
  cell?: number
  seed?: number
  /** Chance of a tile at (x, y), both 0–1. */
  density?: (x: number, y: number) => number
  /** Zone colour names to leave out, such as the background's own. */
  skip?: string[]
  /** Turns a colour name into a paint. Defaults to CSS variables; the PNG renderer passes hex values. */
  paint?: (name: string) => string
  base?: string
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number) => +n.toFixed(1)

export interface Tile { i: number; j: number; keep: boolean; colour: string; shape: number }

/** One random tile: 36% base colour, otherwise a zone colour, and one of 12 shapes (see the list in mosaic()). */
export function pickTile(r: () => number, colours: string[], base: string) {
  const colour = r() < 0.36 ? base : colours[Math.floor(r() * colours.length)]
  return { colour, shape: Math.floor(r() * 12) }
}

/** Every cell of the grid, kept or not, in a fixed order so a seed always draws the same picture. */
export function mosaicTiles({ cols, rows, seed = 7, density = () => 0.9, skip = [], base = 'ink' }: MosaicOptions): Tile[] {
  const r = rng(seed)
  const colours = PLAY.filter((c) => !skip.includes(c))
  const out: Tile[] = []
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const keep = r() < density((i + 0.5) / cols, (j + 0.5) / rows)
      out.push({ i, j, keep, ...pickTile(r, colours, base) })
    }
  }
  return out
}

/** Returns the inner markup of an SVG of size cols × cell by rows × cell. */
export function mosaic(o: MosaicOptions): string {
  const { cell = 14.4, paint } = o
  const toPaint = paint ?? ((n: string) => (n === 'ink' || n === 'paper' ? `var(--color-${n})` : `var(--zone-${n})`))
  const paths: Record<string, string> = {}
  const rings: Record<string, string> = {}
  const R = cell * 0.357
  for (const { i, j, keep, colour, shape } of mosaicTiles(o)) {
    {
      if (!keep) continue
      const x = i * cell + cell / 2, y = j * cell + cell / 2
      const l = f(x - R), t = f(y - R), e = f(x + R), b = f(y + R), d = f(R * 2), rad = f(R)
      // Round the radius first, then derive the chord, or small dots come out as ovals.
      const circle = (radius: number) => {
        const q = f(radius), w = f(q * 2)
        return `M${f(x - q)} ${f(y)}a${q} ${q} 0 1 0 ${w} 0a${q} ${q} 0 1 0-${w} 0z`
      }
      if (shape === 11) {
        rings[colour] = (rings[colour] ?? '') + circle(R * 0.8)
        continue
      }
      paths[colour] = (paths[colour] ?? '') + [
        () => circle(R), () => circle(R), () => circle(R / 2),
        () => `M${l} ${t}h${d}v${d}h-${d}z`,
        () => `M${l} ${t}h${d}a${d} ${d} 0 0 1-${d} ${d}z`,
        () => `M${e} ${t}v${d}a${d} ${d} 0 0 1-${d}-${d}z`,
        () => `M${l} ${b}v-${d}a${d} ${d} 0 0 1 ${d} ${d}z`,
        () => `M${l} ${f(y + R / 2)}a${rad} ${rad} 0 0 1 ${d} 0z`,
        () => `M${e} ${f(y - R / 2)}a${rad} ${rad} 0 0 1-${d} 0z`,
        () => `M${f(x - R / 2)} ${t}a${rad} ${rad} 0 0 1 0 ${d}z`,
        () => `M${f(x + R / 2)} ${b}a${rad} ${rad} 0 0 1 0-${d}z`,
      ][shape]()
    }
  }
  return Object.entries(paths).map(([c, d]) => `<path fill="${toPaint(c)}" d="${d}"/>`).join('') +
    Object.entries(rings).map(([c, d]) => `<path fill="none" stroke="${toPaint(c)}" stroke-width="${f(R * 0.36)}" d="${d}"/>`).join('')
}

/** The arch of the mark, as a density mask. */
export const archMask = (x: number, y: number) => {
  if (x > 1 / 3 && x < 2 / 3 && y > 2 / 3) return 0
  const cx = x < 1 / 3 ? 1 / 3 : x > 2 / 3 ? 2 / 3 : x
  return y < 1 / 3 && Math.hypot(x - cx, y - 1 / 3) > 1 / 3 + 0.02 ? 0 : 1
}
