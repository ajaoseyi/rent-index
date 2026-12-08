import { cellToLatLng, isValidCell } from 'h3-js'
import { areaById } from '../shared/areas.ts'
import { annualRent, checkRent } from '../shared/money.ts'
import { MIN_ANSWERS, OPTION_KEYS, typeById } from '../shared/options.ts'
import { normaliseReceipt } from '../shared/receipt.ts'
import type { Extras, ResultPayload, Submission } from '../shared/submission.ts'
import { config } from './config.ts'
import { all, audit, get, run, tx } from './db.ts'
import { hmac, type User } from './security.ts'
import { addValid, quantile, refresh, resultFor, updateValid, validAnswers } from './stats.ts'

export const FLAGS: Record<string, string> = {
  fast: 'Finished in under 30 seconds',
  basic: 'Came through the no-JavaScript form',
  unusual: 'Rent outside the usual range for this type and area',
  device: 'Same device answered in the last 30 days',
  identical: 'Same answers from the same place in the last 24 hours',
  outlier: 'More than 3× or under ⅓ of the area median for this type',
  burst: 'Part of a sudden burst from one area or link',
}
/** Points off the quality score. Any flag except these two also sends the answer to review. */
const PENALTY: Record<string, number> = { fast: 40, basic: 20, unusual: 20, device: 40, identical: 40, outlier: 30, burst: 30 }
const SCORE_ONLY = new Set(['fast', 'basic'])

const inLagos = (cell: string) => {
  if (!isValidCell(cell)) return false
  const [lat, lng] = cellToLatLng(cell)
  return lat > 6.3 && lat < 6.75 && lng > 2.65 && lng < 4.4
}

/** Which group an answer belongs to, so the stats reload only that one. */
export type Changed = { type: string; area_id: number; created_at: number }

export type SaveResult = { ok: true; result: ResultPayload } | { ok: false; error: 'receipt-taken' | 'cell' }

export function saveSubmission(s: Submission, source: 'online' | 'agent' | 'basic', agent?: User, now = Date.now()): SaveResult {
  const area = areaById(s.areaId)!
  const type = typeById(s.type)!
  const annual = annualRent(s)
  const receipt = hmac('receipt', s.receipt)
  const row = { id: s.id, area, type: s.type, annual }

  // Phones retry, so the same answer can arrive twice. Same id and same receipt: just answer again.
  const seen = get<{ receipt_hash: string }>('SELECT receipt_hash FROM submissions WHERE id = ?', s.id)
  if (seen) return seen.receipt_hash === receipt ? { ok: true, result: resultFor(row) } : { ok: false, error: 'receipt-taken' }
  if (get('SELECT 1 FROM submissions WHERE receipt_hash = ?', receipt)) return { ok: false, error: 'receipt-taken' }
  if (s.cell && !inLagos(s.cell)) return { ok: false, error: 'cell' }

  const flags: string[] = []
  const since = now - config.burstMinutes * 6e4
  const device = s.device && source === 'online' ? hmac('device', s.device) : null
  if (s.duration < 30) flags.push('fast')
  if (source === 'basic') flags.push('basic')
  if (checkRent(s, s.type, area) !== 'ok') flags.push('unusual')
  // Off under npm run dev, so repeat test answers from one browser still count.
  if (device && config.repeatCheck && get('SELECT 1 FROM submissions WHERE device_hash = ? AND created_at > ?', device, now - 30 * 864e5)) flags.push('device')
  if (get(
    `SELECT 1 FROM submissions WHERE area_id = ? AND type = ? AND use = ? AND amount = ? AND period = ? AND years = ? AND start_year = ?
     AND start_month = ? AND ifnull(cell,'') = ? AND created_at > ?`,
    area.id, s.type, s.use, s.amount, s.period, s.years, s.startYear, s.startMonth, s.cell ?? '', now - 864e5,
  )) flags.push('identical')
  const peers = validAnswers(area.id, s.type) // already in memory
  if (peers.length >= MIN_ANSWERS) {
    const m = quantile(peers.map((p) => [p.annual, 1]), 0.5)
    if (annual > m * 3 || annual < m / 3) flags.push('outlier')
  }
  const recentCount = (col: 'area_id' | 'campaign', v: string | number) =>
    get<{ n: number }>(`SELECT count(*) n FROM submissions WHERE ${col} = ? AND source != 'agent' AND created_at > ?`, v, since)!.n
  const areaBurst = source !== 'agent' && recentCount('area_id', area.id) >= config.burstArea
  const linkBurst = source !== 'agent' && !!s.campaign && recentCount('campaign', s.campaign) >= config.burstCampaign
  if (areaBurst || linkBurst) flags.push('burst')

  const quality = Math.max(0, 100 - flags.reduce((t, f) => t + PENALTY[f], 0))
  const status = flags.includes('burst') ? 'held'
    : quality < config.qualityThreshold || flags.some((f) => !SCORE_ONLY.has(f)) ? 'review' : 'valid'

  const held: Changed[] = []
  const saved = tx(() => {
    const cols = {
      id: s.id, receipt_hash: receipt, created_at: now, source, agent_id: agent?.id ?? null, campaign: s.campaign ?? null, device_hash: device,
      use: s.use, kind: type.kind, type: s.type, area_id: area.id, micro_area: s.micro, lga: area.lga, cell: s.cell,
      location_method: s.locationMethod, area_version: s.areaVersion, amount: s.amount, period: s.period, years: s.years, annual,
      start_year: s.startYear, start_month: s.startMonth, tenancy: s.tenancy ?? null, previous_annual: s.previousAnnual ?? null,
      band: s.band ?? null, hours: s.hours ?? null, meter: s.meter ?? null, road: s.road ?? null, flooding: s.flooding ?? null,
      water: s.water ?? null, units: s.units ?? null, age: s.age ?? null, gated: s.gated ?? null, size: s.size ?? null, floor: s.floor ?? null,
      main_road: s.mainRoad ?? null, floor_area: s.floorArea ?? null, duration: s.duration, quality, flags: flags.join(','), status,
    }
    const keys = Object.keys(cols)
    run(`INSERT INTO submissions (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...Object.values(cols))
    // "Hold the batch": earlier answers in the same burst wait for review too.
    for (const [on, col, v] of [[areaBurst, 'area_id', area.id], [linkBurst, 'campaign', s.campaign]] as const) {
      if (on) held.push(...all<Changed>(
        `UPDATE submissions SET status = 'held', flags = trim(flags || ',burst', ',')
         WHERE ${col} = ? AND status = 'valid' AND reviewed_at IS NULL AND source != 'agent' AND created_at > ?
         RETURNING type, area_id, created_at`, v!, since))
    }
    return cols
  })
  // Only the groups this answer and any held batch belong to change; nothing else is recalculated.
  if (status === 'valid') addValid(saved)
  refresh(held)
  return { ok: true, result: resultFor(row) }
}

/** How long after the answer its optional screens may still arrive (a phone may have been offline). */
const EXTRAS_WINDOW = 7 * 864e5
const HOME_ONLY = new Set<string>(['units', 'age', 'gated'])
const BUSINESS_ONLY = new Set<string>(['size', 'floor', 'mainRoad', 'floorArea'])

/**
 * The optional screens arrive after the answer is saved. They replace whatever extras the answer had,
 * so the last send wins. Unknown id and wrong receipt look the same, so nobody can probe for answers.
 */
export function saveExtras(id: string, e: Extras, now = Date.now()): 'ok' | 'missing' | 'closed' {
  const row = get<Changed & { receipt_hash: string; kind: string; status: string }>(
    'SELECT receipt_hash, kind, type, area_id, created_at, status FROM submissions WHERE id = ?', id)
  if (!row || row.receipt_hash !== hmac('receipt', e.receipt)) return 'missing'
  if (now - row.created_at > EXTRAS_WINDOW) return 'closed'
  const skip = row.kind === 'business' ? HOME_ONLY : BUSINESS_ONLY
  const val = (k: string) => (skip.has(k) ? null : (e as unknown as Record<string, string | number | undefined>)[k] ?? null)
  const cols: Record<string, string | number | null> = Object.fromEntries(
    OPTION_KEYS.map((k) => [k === 'mainRoad' ? 'main_road' : k, val(k)]))
  cols.floor_area = val('floorArea')
  run(`UPDATE submissions SET ${Object.keys(cols).map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...Object.values(cols), id)
  // Power, road, flooding and gated feed the "what goes with higher rent" figures. Patched in memory:
  // reloading the group would cost a full read of it on every optional screen.
  if (row.status === 'valid') updateValid({ ...row, id }, { band: cols.band as string | null, road: cols.road as string | null, flooding: cols.flooding as string | null, gated: cols.gated as string | null })
  return 'ok'
}

/** Hard delete. The audit entry records that it happened, not what was in it. */
export function deleteByReceipt(input: string, actor: string): boolean {
  const code = normaliseReceipt(input)
  if (!code) return false
  const gone = all<Changed & { status: string }>('DELETE FROM submissions WHERE receipt_hash = ? RETURNING type, area_id, created_at, status', hmac('receipt', code))
  if (!gone.length) return false
  audit(actor, 'submission.delete', 'by receipt code')
  refresh(gone.filter((g) => g.status === 'valid'))
  return true
}
