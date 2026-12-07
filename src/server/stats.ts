// All published numbers come from this file. The rules that matter:
//  - nothing below MIN_ANSWERS valid answers, for any cut of the data;
//  - homes and business spaces never mix (a property type belongs to exactly one);
//  - the public page only sees answers received before the latest release.
import { AREAS, ZONES, areaById, type Area } from '../shared/areas.ts'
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

export interface Release { id: number; at: number; next_date: string }
export const latestRelease = () => get<Release>('SELECT * FROM releases ORDER BY at DESC, id DESC LIMIT 1')

// ── What is kept in memory ──────────────────────────────────────────────────
// Valid answers, grouped by property type and then area: the unit one submission changes.
// A new answer is added to its group; review, holds and deletions reload only the groups they touched.
// Published figures only use answers received before the latest release, so they are worked out once per
// release and kept. They are dropped only when a change touches an answer from before that release, and
// then only for the area, its zone and all of Lagos, for that one type.
const COLS = `id, created_at, source, type, area_id, annual, start_year, start_month, band, road, flooding, gated, tenancy, previous_annual`
let groups: Map<string, Map<number, Row[]>> | null = null
/** SQLite hands back rows as slow dictionary-mode objects; a plain object of fixed shape reads many times faster. */
const plain = (r: Row): Row => ({
  id: r.id, created_at: r.created_at, source: r.source, type: r.type, area_id: r.area_id, annual: r.annual, start_year: r.start_year,
  start_month: r.start_month, band: r.band, road: r.road, flooding: r.flooding, gated: r.gated, tenancy: r.tenancy, previous_annual: r.previous_annual,
})
const load = (where: string, ...params: (string | number)[]) => all<Row>(`SELECT ${COLS} FROM submissions WHERE status = 'valid'${where}`, ...params).map(plain)
const loadGroups = () => {
  if (groups) return groups
  groups = new Map()
  for (const r of load('')) group(r.type, r.area_id).push(r)
  return groups
}
function group(type: string, areaId: number): Row[] {
  const byArea = groups!.get(type) ?? groups!.set(type, new Map()).get(type)!
  return byArea.get(areaId) ?? byArea.set(areaId, []).get(areaId)!
}

/** Live counts per group, for the month they were counted in (the 24-month window moves). */
const liveCounts = new Map<string, { month: number; n: number }>()
/** Published results per scope and type, for one release. */
let published = new Map<string, Map<string, unknown>>()
let publishedFor = -1

const scopeKey = (s: Scope) => (s.kind === 'area' ? `a${s.area.id}` : s.kind === 'zone' ? `z${s.zone}` : 'lagos')
const keysAround = (areaId: number) => ['lagos', `a${areaId}`, ...(areaById(areaId) ? [`z${areaById(areaId)!.zone.id}`] : [])]

/** Valid answers of one type in a scope. */
function rowsIn(scope: Scope, type: string): Row[] {
  const byArea = loadGroups().get(type)
  if (!byArea) return []
  if (scope.kind === 'area') return byArea.get(scope.area.id) ?? []
  const out: Row[] = []
  for (const [id, rows] of byArea) if (scope.kind === 'lagos' || areaById(id)?.zone.id === scope.zone) for (const r of rows) out.push(r)
  return out
}

/** Every valid answer for one area and type, from memory. */
export const validAnswers = (areaId: number, type: string): readonly Row[] => loadGroups().get(type)?.get(areaId) ?? []

/** Works a published result out once per release, then keeps it. */
function kept<T>(name: string, scope: Scope, type: string, make: (rel: Release) => T, none: T): T {
  const rel = latestRelease()
  if (!rel) return none
  if (rel.id !== publishedFor) { published = new Map(); publishedFor = rel.id }
  const key = `${scopeKey(scope)}|${type}`
  const slot = published.get(key) ?? published.set(key, new Map()).get(key)!
  if (!slot.has(name)) slot.set(name, make(rel))
  return slot.get(name) as T
}

/** Drop what one group's change affects. Published results only if the change reaches back before the release. */
function touched(type: string, areaId: number, createdAt: number) {
  liveCounts.delete(`${type}|${areaId}`)
  const rel = latestRelease()
  if (rel && createdAt <= rel.at) for (const k of keysAround(areaId)) published.delete(`${k}|${type}`)
}

/**
 * Load every answer and work out the headline figure for every scope and type, so no visitor pays for it.
 * Run at startup before taking requests, and right after a release. Trends and drivers follow on first view.
 */
export function warm() {
  const types = [...loadGroups().keys()]
  const scopes: Scope[] = [{ kind: 'lagos' }, ...ZONES.map((z) => ({ kind: 'zone' as const, zone: z.id })), ...AREAS.map((area) => ({ kind: 'area' as const, area }))]
  for (const s of scopes) for (const t of types) cell(s, t)
}

/** Full reset. For tests and one-off scripts that change the database directly. */
export const invalidate = () => { groups = null; liveCounts.clear(); published = new Map(); publishedFor = -1 }

/** A new answer that counts: added to its group, nothing reloaded. */
export function addValid(row: Row) {
  if (!groups) return // loads with it on first use
  group(row.type, row.area_id).push(plain(row))
  touched(row.type, row.area_id, row.created_at)
}

/** The optional answers of one valid answer changed: patch it in place, nothing reloaded. */
export function updateValid(c: { id: string; type: string; area_id: number; created_at: number }, fields: Pick<Row, 'band' | 'road' | 'flooding' | 'gated'>) {
  touched(c.type, c.area_id, c.created_at)
  if (!groups) return // loads with it on first use
  const r = groups.get(c.type)?.get(c.area_id)?.find((x) => x.id === c.id)
  if (r) Object.assign(r, fields)
}

/** After review, holds or deletions: reload only the groups these answers belong to. */
export function refresh(changed: { type: string; area_id: number; created_at: number }[]) {
  const seen = new Set<string>()
  for (const c of changed) {
    touched(c.type, c.area_id, c.created_at) // every answer, because any of them may reach back before the release
    const k = `${c.type}|${c.area_id}`
    if (!groups || seen.has(k)) continue
    seen.add(k)
    group(c.type, c.area_id) // makes sure the type's map exists
    groups.get(c.type)!.set(c.area_id, load(' AND area_id = ? AND type = ?', c.area_id, c.type))
  }
}

const monthIndex = (r: Row) => r.start_year * 12 + r.start_month - 1
const nowIndex = (t: number) => { const d = new Date(t + 36e5); return d.getUTCFullYear() * 12 + d.getUTCMonth() }
const monthName = (i: number) => `${MONTHS[i % 12]} ${Math.floor(i / 12)}`
const span = (rows: Row[]) => {
  let lo = Infinity, hi = -Infinity
  for (const r of rows) { const i = monthIndex(r); lo = Math.min(lo, i); hi = Math.max(hi, i) }
  return lo === hi ? monthName(lo) : `${monthName(lo)} – ${monthName(hi)}`
}

/**
 * Weighted quantile with midpoint interpolation; equal weights give the usual median.
 * An answer of weight w (a whole number, 1 or more) counts exactly as w identical answers: it holds its value
 * from its first copy's position to its last, and we only interpolate in the gap between neighbouring answers.
 */
export const quantile = (values: [number, number][], q: number): number => quantiles(values, [q])[0]

/** Several quantiles from one sort: sorting is most of the cost. */
export function quantiles(values: [number, number][], qs: number[]): number[] {
  if (values.every(([, w]) => w === 1)) return evenQuantiles(Float64Array.from(values, ([v]) => v), qs)
  const s = [...values].sort((a, b) => a[0] - b[0])
  const total = s.reduce((t, [, w]) => t + w, 0)
  return qs.map((q) => fromSorted(s, total, q))
}

function fromSorted(s: [number, number][], total: number, q: number): number {
  let cum = 0, prevEnd = 0, prevVal = s[0][0]
  for (const [v, w] of s) {
    const start = (cum + 0.5) / total, end = (cum + w - 0.5) / total
    if (start >= q) return cum === 0 || start === prevEnd ? v : prevVal + ((v - prevVal) * (q - prevEnd)) / (start - prevEnd)
    if (end >= q) return v
    cum += w; prevEnd = end; prevVal = v
  }
  return prevVal
}
/**
 * The same rule when every answer weighs 1 (nearly always): a native numeric sort, no pairs to build or compare.
 * With w = 1 an answer's start and end positions coincide, so only the interpolation branch remains.
 */
function evenQuantiles(v: Float64Array, qs: number[]): number[] {
  const s = v.sort(), total = s.length
  return qs.map((q) => {
    let prevPos = 0, prevVal = s[0]
    for (let i = 0; i < total; i++) {
      const pos = (i + 0.5) / total
      if (pos >= q) return i === 0 || pos === prevPos ? s[i] : prevVal + ((s[i] - prevVal) * (q - prevPos)) / (pos - prevPos)
      prevPos = pos; prevVal = s[i]
    }
    return prevVal
  })
}
const median = (rows: Row[]) => evenQuantiles(Float64Array.from(rows, (r) => r.annual), [0.5])[0]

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
  const [q1, median, q3] = quantiles(weighted(rows, area), [0.25, 0.5, 0.75])
  return {
    n: rows.length, median: roundRent(median), q1: roundRent(q1), q3: roundRent(q3),
    span: span(rows), reliable: rows.length >= RELIABLE_ANSWERS,
  }
}
const recent = (rows: Row[], at: number) => {
  const now = nowIndex(at)
  return rows.filter((r) => monthIndex(r) > now - config.windowMonths)
}

export interface Cell { figure: Figure | null; /** Valid answers so far, including after the last release. */ live: number }

/** Valid answers in one group within the 24-month window, counted once a month or after a change. */
function liveIn(type: string, areaId: number, rows: Row[], month: number): number {
  const k = `${type}|${areaId}`
  const c = liveCounts.get(k)
  if (c && c.month === month) return c.n
  const n = rows.reduce((t, r) => t + (monthIndex(r) > month - config.windowMonths ? 1 : 0), 0)
  liveCounts.set(k, { month, n })
  return n
}

/** Public figure for one scope and property type. */
export function cell(scope: Scope, type: string): Cell {
  const month = nowIndex(Date.now())
  let live = 0
  for (const [id, rows] of loadGroups().get(type) ?? []) {
    if (scope.kind === 'lagos' || (scope.kind === 'area' ? id === scope.area.id : areaById(id)?.zone.id === scope.zone)) live += liveIn(type, id, rows, month)
  }
  return { figure: kept('figure', scope, type, (rel) => figure(recent(released(scope, type, rel), rel.at), scope.kind === 'area'), null), live }
}

const released = (scope: Scope, type: string, rel: Release) => rowsIn(scope, type).filter((r) => r.created_at <= rel.at)

export interface Quarter { label: string; index: number; median: number; q1: number; q3: number; n: number }
export const trend = (scope: Scope, type: string): Quarter[] => kept('trend', scope, type, (rel) => {
  const current = Math.floor(nowIndex(rel.at) / 3) // still filling up, so never shown as a finished point
  const quarters = new Map<number, Row[]>()
  for (const r of released(scope, type, rel)) {
    const q = Math.floor(monthIndex(r) / 3)
    const list = quarters.get(q)
    if (list) list.push(r)
    else quarters.set(q, [r])
  }
  return [...quarters].filter(([q, rows]) => q < current && rows.length >= MIN_ANSWERS).sort((a, b) => a[0] - b[0]).slice(-8).map(([index, rows]) => {
    const f = figure(rows, scope.kind === 'area')!
    return { index, label: `Q${(index % 4) + 1} ${Math.floor(index / 4)}`, median: f.median, q1: f.q1, q3: f.q3, n: f.n }
  })
}, [])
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
export const drivers = (scope: Scope, type: string): Driver[] => kept('drivers', scope, type, (rel) => {
  const rows = recent(released(scope, type, rel), rel.at)
  return DRIVERS.flatMap(([label, test]) => {
    const yes = rows.filter((r) => test(r) === true)
    const no = rows.filter((r) => test(r) === false)
    if (yes.length < MIN_ANSWERS || no.length < MIN_ANSWERS) return []
    return [{ label, pct: Math.round(((median(yes) - median(no)) / median(no)) * 100), n: yes.length + no.length }]
  })
}, [])

export const renewalRise = (scope: Scope, type: string): { pct: number; n: number } | null => kept('renewal', scope, type, (rel) => {
  const rows = released(scope, type, rel).filter((r) => r.tenancy === 'renewal' && r.previous_annual)
  if (rows.length < MIN_ANSWERS) return null
  return { pct: Math.round(quantile(rows.map((r) => [(r.annual / r.previous_annual! - 1) * 100, 1]), 0.5)), n: rows.length }
}, null)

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
  // Only this area's and this zone's answers for the type, straight from their groups.
  const areaRows = rowsIn(scope, row.type)
  const here = recent(areaRows.filter((r) => r.id !== row.id), now)
  const zoneRows = recent(rowsIn({ kind: 'zone', zone: row.area.zone.id }, row.type).filter((r) => r.id !== row.id), now)
  const counted = areaRows.some((r) => r.id === row.id)
  const set = counted ? recent(areaRows, now) : here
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
