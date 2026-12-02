import { TIERS, type Area } from './areas.ts'
import { typeById } from './options.ts'

export const commas = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
export const naira = (n: number) => `₦${commas(n)}`

/** Published figures are rounded so they never echo one person's exact rent. */
export const roundRent = (n: number) => {
  const step = n < 100_000 ? 1_000 : n < 1_000_000 ? 5_000 : n < 10_000_000 ? 10_000 : 100_000
  return Math.round(n / step) * step
}
export const digits = (s: string) => s.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11)

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function under1000(n: number): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  const tail = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : '')
  return [h ? `${ONES[h]} hundred` : '', tail].filter(Boolean).join(' and ')
}

/** 1800000 → "One million, eight hundred thousand naira" */
export function nairaInWords(n: number): string {
  if (!n) return ''
  let s = ''
  for (const [size, name] of [[1e9, ' billion'], [1e6, ' million'], [1e3, ' thousand'], [1, '']] as const) {
    const chunk = Math.floor(n / size) % 1000
    if (!chunk) continue
    s += (s ? (size === 1 && chunk < 100 ? ' and ' : ', ') : '') + under1000(chunk) + name
  }
  return `${s[0].toUpperCase()}${s.slice(1)} naira`
}

export type Period = 'month' | 'year' | 'years'
export interface Rent { amount: number; period: Period; years: number }
export const annualRent = ({ amount, period, years }: Rent) =>
  Math.round(period === 'month' ? amount * 12 : period === 'year' ? amount : amount / years)

export const periodLabel = (period: Period, years: number) =>
  period === 'month' ? 'per month' : period === 'year' ? 'per year' : `for ${years} years`

const MIN_ANNUAL = 12_000 // ₦1,000 a month
const MAX_ANNUAL = 5_000_000_000

/** Plausible annual range: the area's starting tier (typical 2-bed rent) scaled by property type. */
export function plausibleRange(typeId: string, area: Area) {
  const type = typeById(typeId)!
  const tier = TIERS[area.tier ?? 'middle']
  const slack = type.kind === 'business' || type.id.startsWith('other') ? 3 : 1
  return { low: (tier.low * type.scale * 0.35) / slack, high: tier.high * type.scale * 3 * slack }
}

export type Verdict = 'ok' | 'too-low' | 'too-high' | 'high' | 'low' | 'maybe-month' | 'maybe-year'

export function checkRent(rent: Rent, typeId: string, area: Area): Verdict {
  const annual = annualRent(rent)
  const { low, high } = plausibleRange(typeId, area)
  if (annual < MIN_ANNUAL) return 'too-low'
  if (annual > MAX_ANNUAL || annual > high * 20) return 'too-high'
  const fits = (v: number) => v >= low && v <= high
  if (fits(annual)) return 'ok'
  if (rent.period === 'year' && annual < low && fits(rent.amount * 12)) return 'maybe-month'
  if (rent.period === 'month' && annual > high && fits(rent.amount)) return 'maybe-year'
  return annual > high ? 'high' : 'low'
}
export const isImpossible = (v: Verdict) => v === 'too-low' || v === 'too-high'
