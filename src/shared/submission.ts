import { AREA_VERSION, areaById } from './areas.ts'
import { checkRent, isImpossible, type Period } from './money.ts'
import { OPTIONS, OPTION_KEYS, typeById, type OptionKey, type Use } from './options.ts'
import { normaliseReceipt } from './receipt.ts'

/** Exactly what leaves the phone. No coordinates, no identity, no free text. */
export interface Submission extends Partial<Record<OptionKey, string>> {
  id: string
  receipt: string
  consent: true
  use: Use
  type: string
  areaId: number
  micro: string | null
  /** H3 resolution-8 cell, only when found with the phone's location. */
  cell: string | null
  locationMethod: 'gps' | 'manual'
  areaVersion: string
  amount: number
  period: Period
  years: number
  startYear: number
  startMonth: number
  tenancy?: 'new' | 'renewal'
  /** Already annualised on the phone. */
  previousAnnual?: number
  floorArea?: number
  /** Seconds from Start to submit. */
  duration: number
  /** Random token in local storage, only to spot repeats. */
  device?: string
  campaign?: string
}

const KEYS = new Set<string>([
  'id', 'receipt', 'consent', 'use', 'type', 'areaId', 'micro', 'cell', 'locationMethod', 'areaVersion', 'amount', 'period', 'years',
  'startYear', 'startMonth', 'tenancy', 'previousAnnual', 'floorArea', 'duration', 'device', 'campaign', 'website', 'turnstile', ...OPTION_KEYS,
])

export const cleanCampaign = (s: unknown) =>
  typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/i.test(s) ? s.toLowerCase() : undefined

/** Set once someone has shared their rent, or said they don't pay any; it opens the index pages. Holds no identifier. */
export const GATE_COOKIE = 'rdx_in'
/** Where to go after the form: only a path on this site, never another site. */
export const safeNext = (s: unknown) => (typeof s === 'string' && /^\/(?![/\\])/.test(s) && s.length < 300 ? s : '/')

export type Parsed = { ok: true; value: Submission } | { ok: false; error: string }

/** Whitelist validation. Unknown keys are refused, so a latitude or longitude can never slip into storage. */
export function parseSubmission(body: unknown, now = new Date()): Parsed {
  const bad = (error: string): Parsed => ({ ok: false, error })
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('body')
  const b = body as Record<string, unknown>
  if (Object.keys(b).some((k) => !KEYS.has(k))) return bad('unknown field')
  const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
  const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)

  if (!uuid(b.id)) return bad('id')
  const receipt = typeof b.receipt === 'string' ? normaliseReceipt(b.receipt) : null
  if (!receipt) return bad('receipt')
  if (b.consent !== true) return bad('consent')
  if (b.use !== 'home' && b.use !== 'business' && b.use !== 'both') return bad('use')
  const type = typeof b.type === 'string' ? typeById(b.type) : undefined
  if (!type || (b.use !== 'both' && type.kind !== b.use)) return bad('type')
  const area = int(b.areaId, 1, 999) ? areaById(b.areaId) : undefined
  if (!area || (area.use === 'Business' && b.use !== 'business')) return bad('area')
  if (b.micro != null && !area.micro.includes(b.micro as string)) return bad('micro')
  if (b.locationMethod !== 'gps' && b.locationMethod !== 'manual') return bad('locationMethod')
  if (b.cell != null && (typeof b.cell !== 'string' || !/^88[0-9a-f]{13}$/.test(b.cell))) return bad('cell')

  if (b.period !== 'month' && b.period !== 'year' && b.period !== 'years') return bad('period')
  const years = b.period === 'years' ? b.years : 1
  if (!int(years, b.period === 'years' ? 2 : 1, 20)) return bad('years')
  if (!int(b.amount, 1, 99_999_999_999)) return bad('amount')
  const rent = { amount: b.amount, period: b.period as Period, years }
  if (isImpossible(checkRent(rent, type.id, area))) return bad('amount')

  const thisYear = now.getFullYear()
  if (!int(b.startYear, thisYear - 60, thisYear + 1) || !int(b.startMonth, 1, 12)) return bad('start')
  // A day of slack for phones whose clock runs ahead at a month boundary.
  if (new Date(b.startYear, b.startMonth - 1, 1).getTime() > now.getTime() + 864e5) return bad('start')
  if (b.tenancy !== undefined && b.tenancy !== 'new' && b.tenancy !== 'renewal') return bad('tenancy')
  if (b.previousAnnual !== undefined && !int(b.previousAnnual, 1, 99_999_999_999_9)) return bad('previousAnnual')
  if (b.floorArea !== undefined && !int(b.floorArea, 1, 100_000)) return bad('floorArea')

  const picked = pickOptions(b)
  if (typeof picked === 'string') return bad(picked)
  if (b.device !== undefined && !uuid(b.device)) return bad('device')

  return {
    ok: true,
    value: {
      ...picked,
      id: b.id, receipt, consent: true, use: b.use, type: type.id, areaId: area.id,
      micro: (b.micro as string | undefined) ?? null,
      cell: b.locationMethod === 'gps' ? ((b.cell as string | undefined) ?? null) : null,
      locationMethod: b.locationMethod,
      areaVersion: typeof b.areaVersion === 'string' && /^[a-z0-9.-]{1,24}$/.test(b.areaVersion) ? b.areaVersion : AREA_VERSION,
      ...rent,
      startYear: b.startYear, startMonth: b.startMonth, tenancy: b.tenancy,
      previousAnnual: b.tenancy === 'renewal' ? b.previousAnnual : undefined,
      floorArea: type.kind === 'business' ? b.floorArea : undefined,
      duration: int(b.duration, 0, 86_400) ? b.duration : 86_400,
      device: b.device,
      campaign: cleanCampaign(b.campaign),
    },
  }
}

/** The optional answers, or the name of the first one that isn't a known choice. */
function pickOptions(b: Record<string, unknown>): Partial<Record<OptionKey, string>> | string {
  const picked: Partial<Record<OptionKey, string>> = {}
  for (const k of OPTION_KEYS) {
    const v = b[k]
    if (v == null) continue
    if (!OPTIONS[k].some(([id]) => id === v)) return k
    picked[k] = v as string
  }
  return picked
}

/**
 * The optional screens (power, street, building), sent after the answer itself is saved.
 * Each send carries all of them, so a choice that was cleared is cleared on the server too.
 * The receipt code proves the phone sending them is the one that sent the answer.
 */
export interface Extras extends Partial<Record<OptionKey, string>> {
  receipt: string
  floorArea?: number
}
const EXTRA_KEYS = new Set<string>(['receipt', 'floorArea', ...OPTION_KEYS])

export function parseExtras(body: unknown): { ok: true; value: Extras } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'body' }
  const b = body as Record<string, unknown>
  if (Object.keys(b).some((k) => !EXTRA_KEYS.has(k))) return { ok: false, error: 'unknown field' }
  const receipt = typeof b.receipt === 'string' ? normaliseReceipt(b.receipt) : null
  if (!receipt) return { ok: false, error: 'receipt' }
  if (b.floorArea != null && !(Number.isInteger(b.floorArea) && (b.floorArea as number) >= 1 && (b.floorArea as number) <= 100_000)) return { ok: false, error: 'floorArea' }
  const picked = pickOptions(b)
  if (typeof picked === 'string') return { ok: false, error: picked }
  return { ok: true, value: { ...picked, receipt, floorArea: (b.floorArea as number | null | undefined) ?? undefined } }
}

/** What the respondent sees afterwards. Built on the server; contains only aggregates. */
export interface ResultPayload {
  /** Valid answers for this area and type, including this one. */
  n: number
  comparison: null | {
    median: number
    /** Share of other renters paying more / less than this person, rounded to 5. */
    payLessThan: number
    payMoreThan: number
    /** Answers per column, cheapest first. */
    bins: number[]
    youBin: number
    medianBin: number
    midLow: number
    midHigh: number
    span: string
  }
  zone: null | { median: number; n: number; span: string }
}
