import { randomUUID } from 'node:crypto'
import { newReceipt } from '../src/shared/receipt.ts'
import type { Submission } from '../src/shared/submission.ts'

/** A valid mini flat in Yaba. */
export const sample = (p: Partial<Submission> = {}): Submission => ({
  id: randomUUID(), receipt: newReceipt(), consent: true, use: 'home', type: 'mini-flat', areaId: 20, micro: 'Akoka', cell: null, locationMethod: 'manual',
  areaVersion: 'lagos-v0', amount: 1_800_000, period: 'year', years: 1, startYear: new Date().getFullYear(), startMonth: 1, duration: 90, device: randomUUID(), ...p,
})
