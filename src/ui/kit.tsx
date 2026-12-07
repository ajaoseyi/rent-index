// Shared by the form (browser) and the public and admin pages (server). Keep it hook-free.
import type { ComponentChildren } from 'preact'
import { TIERS, type Area, type Zone } from '../shared/areas.ts'
import { GLYPHS, MARK } from '../shared/glyphs.gen.ts'
import { mosaic, mosaicTiles, type MosaicOptions } from '../shared/mosaic.ts'
import { MIN_ANSWERS, typeById } from '../shared/options.ts'

const raw = (html: string) => ({ __html: html })

export const Mark = ({ size = 23, you }: { size?: number; you?: string }) => (
  <svg width={size} height={size} viewBox="0 0 300 300" aria-hidden="true" style={you ? { '--mark-you': you } : undefined} dangerouslySetInnerHTML={raw(MARK)} />
)
export const Logo = ({ size = 23, you }: { size?: number; you?: string }) => (
  <span class="logo" style={{ fontSize: `${size * 0.79}px`, gap: `${size / 3}px` }}>
    <Mark size={size} you={you} />
    Rentdex
  </span>
)

/** id is a glyph name or a property type id. */
export function Glyph({ id, size = 34, thin }: { id: string; size?: number; thin?: boolean }) {
  let art = GLYPHS[typeById(id)?.glyph ?? id] ?? ''
  // Outline only = not enough answers yet.
  if (thin) art = art.replaceAll('fill="currentColor"', 'fill="none" stroke="currentColor" stroke-width="2"').replace(/stroke-width="6\.26"/g, 'stroke-width="2"')
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" dangerouslySetInnerHTML={raw(art)} />
}

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  search: 'M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M16 16l4 4',
  lock: 'M5 13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM8 11V8a4 4 0 0 1 8 0v3',
  info: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 11v6M12 7.5v.5',
  share: 'M12 3v12M7 8l5-5 5 5M5 13v6h14v-6',
  copy: 'M10 8h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15V6a1 1 0 0 1 1-1h9',
  offline: 'M3 9a14 14 0 0 1 18 0M6.5 12.5a9 9 0 0 1 11 0M10 16a4 4 0 0 1 4 0M3 3l18 18',
  retry: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
  person: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-4 4-6 8-6s8 2 8 6',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2',
  delete: 'M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
}
export const Icon = ({ name, size = 20, weight = 1.8 }: { name: keyof typeof ICONS; size?: number; weight?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={weight} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="icon">
    <path d={ICONS[name]} />
  </svg>
)
export const Check = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" class="icon">
    <circle cx="10" cy="10" r="9" fill="var(--color-ink)" />
    <path d="M6 10.5l2.6 2.5L14 7.5" stroke="var(--color-danfo)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
)

/**
 * The brand mosaic. With `live` it is a box holding the same static SVG plus the recipe
 * (grid, seed, colours, which cells hold a tile), and `src/client/live-mosaic.ts` swaps the
 * picture for tiles that morph and recolour. Without JavaScript or with reduced motion it stays still.
 * Leave `live` off where it can never move: print and PNG cards.
 */
export function Mosaic({ class: cls, live, ...o }: MosaicOptions & { class?: string; live?: boolean }) {
  const c = o.cell ?? 14.4
  const w = Math.round(o.cols * c), h = Math.round(o.rows * c)
  if (!live) return <svg class={cls} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" dangerouslySetInnerHTML={raw(mosaic(o))} />
  let keep = ''
  const tiles = mosaicTiles(o)
  for (let k = 0; k < tiles.length; k += 4) {
    keep += (+tiles[k].keep * 8 + +!!tiles[k + 1]?.keep * 4 + +!!tiles[k + 2]?.keep * 2 + +!!tiles[k + 3]?.keep).toString(16)
  }
  return (
    <div class={cls ? `mosaic ${cls}` : 'mosaic'} aria-hidden="true" style={{ '--w': `${w}px`, aspectRatio: `${o.cols} / ${o.rows}` }}
      data-grid={`${o.cols} ${o.rows} ${o.seed ?? 7}`} data-base={o.base ?? 'ink'} data-skip={o.skip?.join(' ') || undefined} data-keep={keep}
      dangerouslySetInnerHTML={raw(`<svg viewBox="0 0 ${w} ${h}">${mosaic(o)}</svg>`)} />
  )
}

export const zoneStyle = (z: Zone) => ({ background: `var(--zone-${z.colour})`, color: z.darkText ? 'var(--color-ink)' : 'var(--color-paper)' })
export const ZoneChip = ({ zone }: { zone: Zone }) => <span class="zone-chip" style={zoneStyle(zone)}>{zone.name}</span>
export const ZoneDot = ({ zone }: { zone: Zone }) => <span class="zone-dot" style={{ background: `var(--zone-${zone.colour})` }} aria-hidden="true" />

export const TierBadge = ({ area }: { area: Area }) =>
  area.tier ? <span class={`tier tier-${area.tier}`}>{TIERS[area.tier].label}</span> : <span class="tier tier-business">Business only</span>

/** Outlined tiles count up to the MIN_ANSWERS threshold; yours is Danfo. */
export function TileCount({ n, type, you, size = 26 }: { n: number; type: string; you?: boolean; size?: number }) {
  return (
    <div class="tile-count" role="img" aria-label={`${n} of ${MIN_ANSWERS} answers`}>
      {Array.from({ length: MIN_ANSWERS }, (_, i) => (
        <span key={i} class={i >= n ? 'empty' : you && i === n - 1 ? 'you' : ''}>
          <Glyph id={type} size={size} thin={i >= n} />
        </span>
      ))}
    </div>
  )
}

export const Note = ({ tone, icon, title, children }: { tone: 'warn' | 'calm'; icon: 'info' | 'lock'; title?: string; children: ComponentChildren }) => (
  <div class={`note note-${tone}`} role={tone === 'warn' ? 'status' : undefined}>
    <Icon name={icon} />
    <div>
      {title && <strong>{title}</strong>}
      <p>{children}</p>
    </div>
  </div>
)
