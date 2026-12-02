import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { areaAt } from '../src/client/locate.ts'
import { AREAS, TIERS, areaBySlug, areasFor, searchAreas, suggestAreas } from '../src/shared/areas.ts'
import { checkRent, nairaInWords } from '../src/shared/money.ts'
import { newReceipt, normaliseReceipt } from '../src/shared/receipt.ts'
import { parseSubmission } from '../src/shared/submission.ts'
import { sample } from './sample.ts'

test('areas match docs/areas.json exactly', () => {
  const doc = JSON.parse(fs.readFileSync('docs/areas.json', 'utf8')).areas as { id: number; name: string; zone: string; use: string; starting_tier: string | null }[]
  assert.equal(AREAS.length, 56)
  for (const d of doc) {
    const a = AREAS.find((x) => x.id === d.id)!
    assert.deepEqual([a.name, a.zone.name, a.use, a.tier && TIERS[a.tier].label], [d.name, d.zone, d.use, d.starting_tier])
  }
})

test('picker search: names, aliases, micro-areas, near misses', () => {
  assert.deepEqual(new Set(searchAreas('Ik').map((m) => m.area.slug).slice(0, 6)), new Set(['ikate', 'ikeja-gra', 'ikeja', 'ikotun', 'ikorodu-town', 'ikorodu-outer']))
  for (const q of ['Ikate', 'elegushi', 'Ikate-Elegushi']) {
    assert.equal(searchAreas(q)[0].area.slug, 'ikate')
    assert.equal(searchAreas(q)[0].micro, 'Ikate')
  }
  assert.equal(searchAreas('akoka')[0].micro, 'Akoka')
  assert.equal(searchAreas('zzzz').length, 0)
  assert.ok(suggestAreas('Yabba').some((a) => a.slug === 'yaba'))
  assert.ok(suggestAreas('Surulare').some((a) => a.slug === 'surulere'))
  assert.equal(areasFor('home').length, 51)
})

test('naira in words', () => {
  assert.equal(nairaInWords(1_800_000), 'One million, eight hundred thousand naira')
  assert.equal(nairaInWords(25_000_000), 'Twenty-five million naira')
  assert.equal(nairaInWords(150_000), 'One hundred and fifty thousand naira')
  assert.equal(nairaInWords(50), 'Fifty naira')
  assert.equal(nairaInWords(1_000_050), 'One million and fifty naira')
})

test('rent checks match the designed states', () => {
  const yaba = areaBySlug('yaba')!, surulere = areaBySlug('surulere')!
  const year = (amount: number) => ({ amount, period: 'year' as const, years: 1 })
  assert.equal(checkRent(year(1_800_000), 'mini-flat', yaba), 'ok')
  assert.equal(checkRent(year(25_000_000), 'mini-flat', yaba), 'high')
  assert.equal(checkRent(year(150_000), '3-bed-flat', surulere), 'maybe-month')
  assert.equal(checkRent(year(50), 'mini-flat', yaba), 'too-low')
  assert.equal(checkRent(year(50_000_000), 'single-room', areaBySlug('ajegunle')!), 'too-high')
  assert.equal(checkRent({ amount: 1_800_000, period: 'month', years: 1 }, 'mini-flat', yaba), 'maybe-year')
  assert.equal(checkRent({ amount: 3_600_000, period: 'years', years: 2 }, 'mini-flat', yaba), 'ok')
})

test('submission whitelist', () => {
  assert.equal(parseSubmission(sample()).ok, true)
  const refused = (p: object) => assert.equal(parseSubmission({ ...sample(), ...p }).ok, false, JSON.stringify(p))
  refused({ lat: 6.5 })
  refused({ latitude: 6.5, longitude: 3.3 })
  refused({ name: 'Ada' })
  refused({ consent: false })
  refused({ micro: '12 Herbert Macaulay Way' })
  refused({ band: 'free text' })
  refused({ cell: '8a1234567890abc' }) // wrong resolution
  refused({ type: 'shop' }) // business type on a home
  refused({ areaId: 32 }) // Computer Village takes no homes
  refused({ startYear: new Date().getFullYear() + 1 })
  refused({ amount: 50 })
})

test('receipt codes', () => {
  const r = newReceipt()
  assert.match(r, /^[2-9A-Z]{4}-[2-9A-Z]{4}$/)
  assert.equal(normaliseReceipt(` ${r.toLowerCase().replace('-', ' ')} `), r)
  assert.equal(normaliseReceipt('short'), null)
})

test('on-device area lookup', () => {
  const geo = JSON.parse(fs.readFileSync('public/geo/lagos-v0.json', 'utf8'))
  assert.equal(areaAt(3.378, 6.512, geo, false)?.slug, 'yaba')
  assert.equal(areaAt(3.34, 6.595, geo, true)?.slug, 'computer-village')
  assert.notEqual(areaAt(3.34, 6.595, geo, false)?.slug, 'computer-village')
  assert.equal(areaAt(7.49, 9.05, geo, false), undefined) // Abuja
})
