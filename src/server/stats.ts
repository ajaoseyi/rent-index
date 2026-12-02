// All published numbers come from this file. The rules that matter:
//  - nothing below MIN_ANSWERS valid answers, for any cut of the data;
//  - homes and business spaces never mix (a property type belongs to exactly one);
//  - the public page only sees answers received before the latest release.
import { areaById, type Area } from '../shared/areas.ts'
import { roundRent } from '../shared/money.ts'
import { MIN_ANSWERS, MONTHS, RELIABLE_ANSWERS } from '../shared/options.ts'
import type { ResultPayload } from '../shared/submission.ts'
import { config } from './config.ts'
import { all, get } from './db.ts'
import { CENTRES } from './map.gen.ts'

export interface Row {
  id: string; created_at: number; source: string; type: string; area_id: number; annual: number; start_year: number; start_month: number
  band: string | null; road: string | null; flooding: string | null; gated: string | null; tenancy: string | null; previous_annual: number | null
}
export type Scope = { kind: 'lagos' } | { kind: 'zone'; zone: string } | { kind: 'area'; area: Area }

let cache: Row[] | null = null
/** Call after any write that changes which answers count. */
export const invalidate = () => { cache = null }
const validRows = () => (cache ??= all<Row>(
  `SELECT id, created_at, source, type, area_id, annual, start_year, start_month, band, road, flooding, gated, tenancy, previous_annual
   FROM submissions WHERE status = 'valid'`))

export interface Release { id: number; at: number; next_date: string }
export const latestRelease = () => get<Release>('SELECT * FROM releases ORDER BY at DESC, id DESC LIMIT 1')

const inScope = (scope: Scope) => (r: Row) =>
  scope.kind === 'lagos' || (scope.kind === 'area' ? r.area_id === scope.area.id : areaById(r.area_id)?.zone.id === scope.zone)

const monthIndex = (r: Row) => r.start_year * 12 + r.start_month - 1
const nowIndex = (t: number) => { const d = new Date(t + 36e5); return d.getUTCFullYear() * 12 + d.getUTCMonth() }
const monthName = (i: number) => `${MONTHS[i % 12]} ${Math.floor(i / 12)}`
const span = (rows: Row[]) => {
  let lo = Infinity, hi = -Infinity
  for (const r of rows) { const i = monthIndex(r); lo = Math.min(lo, i); hi = Math.max(hi, i) }
  return lo === hi ? monthName(lo) : `${monthName(lo)} – ${monthName(hi)}`
}

/** Weighted quantile with midpoint interpolation; equal weights give the usual median. */
export function quantile(values: [number, number][], q: number): number {
  const s = [...values].sort((a, b) => a[0] - b[0])
  const total = s.reduce((t, [, w]) => t + w, 0)
  let cum = 0, prevPos = 0, prevVal = s[0][0]
  for (const [v, w] of s) {
    const pos = (cum + w / 2) / total
    if (pos >= q) return pos === prevPos || cum === 0 ? v : prevVal + ((v - prevVal) * (q - prevPos)) / (pos - prevPos)
    cum += w; prevPos = pos; prevVal = v
  }
  return prevVal
}
const median = (rows: Row[]) => quantile(rows.map((r) => [r.annual, 1]), 0.5)

/** PRD benchmark rule: if online and door-to-door medians differ by over 25%, lean on door-to-door. */
export function benchmark(rows: Row[]) {
  const door = rows.filter((r) => r.source === 'agent')
  const online = rows.filter((r) => r.source !== 'agent')
  if (door.length < MIN_ANSWERS || online.length < MIN_ANSWERS) return null
  const d = median(door), o = median(online)
  return { door: d, online: o, gap: (o - d) / d, diverges: Math.abs(o - d) / d > 0.25 }
}
const weighted = (rows: Row[], area: boolean): [number, number][] => {
  const w = area && benchmark(rows)?.diverges ? 3 : 1
  return rows.map((r) => [r.annual, r.source === 'agent' ? w : 1])
}

export interface Figure { n: number; median: number; q1: number; q3: number; span: string; reliable: boolean }
function figure(rows: Row[], area: boolean): Figure | null {
  if (rows.length < MIN_ANSWERS) return null
  const v = weighted(rows, area)
  return {
    n: rows.length, median: roundRent(quantile(v, 0.5)), q1: roundRent(quantile(v, 0.25)), q3: roundRent(quantile(v, 0.75)),
    span: span(rows), reliable: rows.length >= RELIABLE_ANSWERS,
  }
}
const recent = (rows: Row[], at: number) => {
  const now = nowIndex(at)
  return rows.filter((r) => monthIndex(r) > now - config.windowMonths)
}

export interface Cell { figure: Figure | null; /** Valid answers so far, including after the last release. */ live: number }

/** Public figure for one scope and property type. */
export function cell(scope: Scope, type: string): Cell {
  const rel = latestRelease()
  const rows = validRows().filter((r) => r.type === type && inScope(scope)(r))
  return {
    figure: rel ? figure(recent(rows.filter((r) => r.created_at <= rel.at), rel.at), scope.kind === 'area') : null,
    live: recent(rows, Date.now()).length,
  }
}

const released = (scope: Scope, type: string) => {
  const rel = latestRelease()
  return rel ? validRows().filter((r) => r.type === type && r.created_at <= rel.at && inScope(scope)(r)) : []
}

export interface Quarter { label: string; index: number; median: number; q1: number; q3: number; n: number }
export function trend(scope: Scope, type: string): Quarter[] {
  const rel = latestRelease()
  if (!rel) return []
  const current = Math.floor(nowIndex(rel.at) / 3) // still filling up, so never shown as a finished point
  const groups = new Map<number, Row[]>()
  for (const r of released(scope, type)) {
    const q = Math.floor(monthIndex(r) / 3)
    groups.set(q, [...(groups.get(q) ?? []), r])
  }
  return [...groups].filter(([q, rows]) => q < current && rows.length >= MIN_ANSWERS).sort((a, b) => a[0] - b[0]).slice(-8).map(([index, rows]) => {
    const f = figure(rows, scope.kind === 'area')!
    return { index, label: `Q${(index % 4) + 1} ${Math.floor(index / 4)}`, median: f.median, q1: f.q1, q3: f.q3, n: f.n }
  })
}
export function quarterChange(q: Quarter[]): number | null {
  const [a, b] = q.slice(-2)
  return a && b && b.index === a.index + 1 ? Math.round(((b.median - a.median) / a.median) * 100) : null
}

const DRIVERS: [string, (r: Row) => boolean | null][] = [
  ['Band A power (20+ hours)', (r) => (!r.band || r.band === 'unknown' ? null : r.band === 'A')],
  ['Tarred road in good condition', (r) => (r.road ? r.road === 'tarred-good' : null)],
  ['Street never floods', (r) => (r.flooding ? r.flooding === 'never' : null)],
  ['Gated estate', (r) => (r.gated ? r.gated === 'yes' : null)],
  ['Water enters the property', (r) => (r.flooding ? r.flooding === 'enters' : null)],
]
export interface Driver { label: string; pct: number; n: number }
/** Median rent with a feature against without it. Both sides need the minimum. */
export function drivers(scope: Scope, type: string): Driver[] {
  const rel = latestRelease()
  const rows = rel ? recent(released(scope, type), rel.at) : []
  return DRIVERS.flatMap(([label, test]) => {
    const yes = rows.filter((r) => test(r) === true)
    const no = rows.filter((r) => test(r) === false)
    if (yes.length < MIN_ANSWERS || no.length < MIN_ANSWERS) return []
    return [{ label, pct: Math.round(((median(yes) - median(no)) / median(no)) * 100), n: yes.length + no.length }]
  })
}

export function renewalRise(scope: Scope, type: string): { pct: number; n: number } | null {
  const rows = released(scope, type).filter((r) => r.tenancy === 'renewal' && r.previous_annual)
  if (rows.length < MIN_ANSWERS) return null
  return { pct: Math.round(quantile(rows.map((r) => [(r.annual / r.previous_annual! - 1) * 100, 1]), 0.5)), n: rows.length }
}

export interface Asking { median: number; q1: number | null; q3: number | null; source: string; as_of: string }
export const asking = (areaId: number, type: string) =>
  get<Asking>('SELECT median, q1, q3, source, as_of FROM asking WHERE area_id = ? AND type = ?', areaId, type)

export function nearest(area: Area, pool: Area[], n = 4): Area[] {
  const [la, lo] = CENTRES[area.id]
  const d = (a: Area) => Math.hypot(CENTRES[a.id][0] - la, CENTRES[a.id][1] - lo)
  return pool.filter((a) => a !== area).sort((a, b) => d(a) - d(b)).slice(0, n)
}

/** The respondent's own comparison. Uses live data, because it is their reward for answering. */
export function resultFor(row: { id: string; area: Area; type: string; annual: number }): ResultPayload {
  const now = Date.now()
  const scope: Scope = { kind: 'area', area: row.area }
  const others = recent(validRows().filter((r) => r.type === row.type && r.id !== row.id), now)
  const here = others.filter(inScope(scope))
  const zoneRows = others.filter(inScope({ kind: 'zone', zone: row.area.zone.id }))
  const counted = validRows().some((r) => r.id === row.id)
  const set = counted ? recent(validRows().filter((r) => r.type === row.type && inScope(scope)(r)), now) : here
  const zf = figure(zoneRows, false)
  const zone = zf && { median: zf.median, n: zf.n, span: zf.span }

  const f = figure(set, true)
  if (!f || here.length < MIN_ANSWERS - 1) {
    // An answer waiting for review must not be able to unlock the comparison.
    return { n: Math.min(here.length + 1, MIN_ANSWERS - (counted ? 0 : 1)), comparison: null, zone }
  }
  const v = weighted(set, true)
  const lo = Math.min(quantile(v, 0.04), row.annual), hi = Math.max(quantile(v, 0.96), row.annual)
  const COLS = 12
  // Log scale: rents are skewed, and one mansion should not squash everyone else into a column.
  const bin = (x: number) =>
    hi === lo ? COLS / 2 : Math.max(0, Math.min(COLS - 1, Math.floor((Math.log(x / lo) / Math.log(hi / lo)) * COLS)))
  const bins = Array<number>(COLS).fill(0)
  for (const r of here) bins[bin(r.annual)]++
  const youBin = bin(row.annual)
  bins[youBin]++
  const pct = (k: number) => Math.round((k / here.length) * 20) * 5
  return {
    n: here.length + 1,
    zone,
    comparison: {
      median: f.median, span: f.span, bins, youBin, medianBin: bin(f.median), midLow: bin(f.q1), midHigh: bin(f.q3),
      payLessThan: pct(here.filter((r) => r.annual > row.annual).length),
      payMoreThan: pct(here.filter((r) => r.annual < row.annual).length),
    },
  }
}
