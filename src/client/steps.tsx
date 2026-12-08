// The question screens. Each takes the draft and a patch function; flow lives in form.tsx.
import type { ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { areaById, type Area } from '../shared/areas.ts'
import { annualRent, checkRent, commas, digits, isImpossible, naira, nairaInWords, type Period, type Verdict } from '../shared/money.ts'
import { MONTHS, OPTIONS, PROPERTY_TYPES, sizeBandFor, typeById, type OptionKey, type Use } from '../shared/options.ts'
import { Glyph, Icon, Note } from '../ui/kit.tsx'

export interface Draft extends Partial<Record<OptionKey, string>> {
  startedAt: number
  consent?: boolean
  use?: Use
  areaId?: number
  micro?: string | null
  cell?: string | null
  locationMethod?: 'gps' | 'manual'
  areaVersion?: string
  type?: string
  amount?: number
  period: Period
  years: number
  /** The exact amount, type and area the person has confirmed as right. */
  confirmed?: string
  startMonth?: number
  startYear: number
  tenancy?: 'new' | 'renewal'
  previous?: number
  floorArea?: number
}
export interface StepProps { d: Draft; patch: (p: Partial<Draft>) => void; next: () => void }

export const Foot = ({ children }: { children: ComponentChildren }) => <div class="foot">{children}</div>

export function Chips({ label, options, value, onPick, class: cls = 'chips' }: {
  label: string; options: readonly (readonly [string, string])[]; value?: string; onPick: (v: string | undefined) => void; class?: string
}) {
  return (
    <fieldset class="q">
      <legend>{label}</legend>
      <div class={cls}>
        {options.map(([id, text]) => (
          <button type="button" key={id} class="chip" aria-pressed={value === id} onClick={() => onPick(value === id ? undefined : id)}>{text}</button>
        ))}
      </div>
    </fieldset>
  )
}
const Opt = ({ k, label, d, patch }: { k: OptionKey; label: string } & Pick<StepProps, 'd' | 'patch'>) => (
  <Chips label={label} options={OPTIONS[k]} value={d[k]} onPick={(v) => patch({ [k]: v })} />
)

// ── 2 · Home or business ────────────────────────────────────────────────────
const USES: [Use, string, string, string, string][] = [
  ['home', 'Home', 'A room, flat or house you live in', '3-bed-flat', 'sky'],
  ['business', 'Business', 'A shop, office, warehouse or kiosk', 'shop', 'laterite'],
  ['both', 'Both', 'You live and trade in the same space', 'both', 'lilac'],
]
export const UseStep = ({ d, patch, next }: StepProps) => (
  <>
    <main class="screen roomy">
      <h1 tabIndex={-1}>Is this rent for a home or a business?</h1>
      {USES.map(([id, label, sub, glyph, colour]) => (
        <button type="button" key={id} class="use-card" aria-pressed={d.use === id}
          onClick={() => {
            // One tap answers and moves on: no Continue button on this screen.
            if (d.use !== id) {
              const type = d.type && (id === 'both' || typeById(d.type)!.kind === id) ? d.type : undefined
              const area = d.areaId && areaById(d.areaId)
              patch({ use: id, type, ...(area && area.use === 'Business' && id !== 'business' ? { areaId: undefined } : {}) })
            }
            next()
          }}>
          <span class="art" style={{ background: `var(--zone-${colour})` }}><Glyph id={glyph} size={44} /></span>
          <span class="words">{label}<small>{sub}</small></span>
          <span class="radio" aria-hidden="true" />
        </button>
      ))}
    </main>
  </>
)

// ── 4 · Type ────────────────────────────────────────────────────────────────
export function TypeStep({ d, patch, next, area, changeArea }: StepProps & { area?: Area; changeArea?: () => void }) {
  const grid = (kind: 'home' | 'business') => (
    <div class="grid2">
      {PROPERTY_TYPES.filter((t) => t.kind === kind).map((t) => (
        // One tap answers and moves on: no Continue button on this screen.
        <button type="button" key={t.id} class="type-card" aria-pressed={d.type === t.id} onClick={() => { patch({ type: t.id }); next() }}>
          <Glyph id={t.id} /><span>{t.label}</span>
        </button>
      ))}
    </div>
  )
  return (
    <>
      <main class="screen">
        <h1 tabIndex={-1}>{d.use === 'business' ? 'What kind of business space?' : 'What kind of place is it?'}</h1>
        {area && changeArea && (
          <p class="area-line"><span class="muted">In <b>{area.name}</b>.</span> <button type="button" class="linkish" onClick={changeArea}>Change area</button></p>
        )}
        {d.use === 'both' ? (
          <>
            <p class="muted">Pick what it mostly is.</p>
            <h2 class="q-label">More of a home</h2>{grid('home')}
            <h2 class="q-label">More of a business space</h2>{grid('business')}
          </>
        ) : grid(d.use!)}
      </main>
    </>
  )
}

// ── 5 · Rent ────────────────────────────────────────────────────────────────
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del']

export function RentStep({ d, patch, next }: StepProps) {
  const input = useRef<HTMLInputElement>(null)
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const area = areaById(d.areaId!)!
  const type = typeById(d.type!)!
  const change = (p: Partial<Draft>) => { setVerdict(null); patch(p) }
  // Taps can land faster than Preact re-renders, so keypad presses build on this ref, not on the last-rendered d.amount
  const amt = useRef(d.amount)
  amt.current = d.amount
  const set = (s: string) => { const a = Number(digits(s)) || undefined; amt.current = a; change({ amount: a }) }
  const press = (k: string) => { const cur = String(amt.current ?? ''); set(k === 'del' ? cur.slice(0, -1) : cur + k) }
  const rent = { amount: d.amount ?? 0, period: d.period, years: d.years }
  const keyOf = (p: Period) => `${rent.amount}/${p}/${d.years}/${d.type}/${d.areaId}`

  const go = () => {
    const v = checkRent(rent, type.id, area)
    if (v === 'ok' || d.confirmed === keyOf(d.period)) return next()
    setVerdict(v)
  }
  const accept = (period = d.period) => {
    patch({ period, confirmed: keyOf(period) })
    next()
  }
  const impossible = verdict !== null && isImpossible(verdict)
  const each = d.period === 'month' ? 'a month' : d.period === 'year' ? 'a year' : `for ${d.years} years`

  return (
    <>
      <main class="screen" style={{ gap: '14px' }}>
        <h1 tabIndex={-1}>How much is your rent?</h1>
        <div>
          <label for="amt" class="muted" style={{ fontSize: '14px' }}>{type.label} · {area.short}</label>
          <div class={`amount${impossible ? ' bad' : ''}`}>
            <span aria-hidden="true">₦</span>
            {/* inputMode none: our keypad replaces the phone's, and a hardware keyboard still works */}
            <input id="amt" ref={input} inputMode="none" autocomplete="off" placeholder="0" value={d.amount ? commas(d.amount) : ''}
              aria-describedby="amt-words" aria-invalid={impossible} onInput={(e) => { set(e.currentTarget.value); e.currentTarget.value = commas(Number(digits(e.currentTarget.value))).replace(/^0$/, '') }} />
          </div>
          <p id="amt-words" class="words-line" aria-live="polite">{nairaInWords(d.amount ?? 0)}</p>
        </div>
        <div class="chips" role="group" aria-label="How often">
          {([['month', 1, 'Per month'], ['year', 1, 'Per year'], ['years', 2, 'For 2 years'], ['years', 3, 'Other']] as const).map(([p, y, text]) => {
            const on = d.period === p && (p !== 'years' || (y === 2 ? d.years === 2 : d.years > 2))
            return <button type="button" key={text} class="chip" aria-pressed={on} onClick={() => { if (!on) change({ period: p, years: y }) }}>{text}</button>
          })}
        </div>
        {d.period === 'years' && d.years > 2 && (
          <div class="stepper">
            <button type="button" aria-label="Fewer years" onClick={() => change({ years: Math.max(3, d.years - 1) })}>−</button>
            <span aria-live="polite">For {d.years} years</span>
            <button type="button" aria-label="More years" onClick={() => change({ years: Math.min(20, d.years + 1) })}>+</button>
          </div>
        )}
        {(verdict === 'high' || verdict === 'low') && (
          <Note tone="warn" icon="info" title="Just checking">
            That’s much {verdict === 'high' ? 'higher' : 'lower'} than most {type.many} in {area.short}. Is it right?
          </Note>
        )}
        {(verdict === 'maybe-month' || verdict === 'maybe-year') && (
          <Note tone="warn" icon="info" title="Per month or per year?">
            {naira(rent.amount)} {each} is very {verdict === 'maybe-month' ? 'low' : 'high'} for a {type.one}. Did you mean per {verdict === 'maybe-month' ? 'month' : 'year'}?
          </Note>
        )}
        {impossible && (
          <div class="error" role="alert">
            <Icon name="info" />
            <span><b>That can’t be a rent amount.</b> {verdict === 'too-low' ? 'Check the number: the smallest we accept is ₦1,000 a month.' : 'Check the number: there may be extra zeros.'}</span>
          </div>
        )}
        <div class="keypad">
          {KEYS.map((k) => (
            <button type="button" key={k} aria-label={k === 'del' ? 'Delete' : k} onClick={() => press(k)}>
              {k === 'del' ? <Icon name="delete" size={24} /> : k}
            </button>
          ))}
        </div>
      </main>
      <Foot>
        {verdict === 'high' || verdict === 'low' ? (
          <>
            <button type="button" class="btn" onClick={() => accept()}>Yes, that’s right</button>
            <button type="button" class="btn line" onClick={() => { setVerdict(null); input.current?.focus() }}>Edit amount</button>
          </>
        ) : verdict === 'maybe-month' || verdict === 'maybe-year' ? (
          <>
            <button type="button" class="btn" onClick={() => accept(verdict === 'maybe-month' ? 'month' : 'year')}>It’s per {verdict === 'maybe-month' ? 'month' : 'year'}</button>
            <button type="button" class="btn line" onClick={() => accept()}>Yes, per {verdict === 'maybe-month' ? 'year' : 'month'}</button>
          </>
        ) : (
          <button type="button" class="btn" disabled={!d.amount || impossible} onClick={go}>Continue</button>
        )}
      </Foot>
    </>
  )
}

// ── 6 · When it started ─────────────────────────────────────────────────────
export function WhenStep({ d, patch, next }: StepProps) {
  const now = new Date()
  const year = now.getFullYear()
  const [older, setOlder] = useState(d.startYear < year - 2)
  const future = (m: number, y = d.startYear) => y === year && m > now.getMonth() + 1
  const pickYear = (y: number) => patch({ startYear: y, ...(d.startMonth && future(d.startMonth, y) ? { startMonth: undefined } : {}) })
  return (
    <>
      <main class="screen">
        <h1 tabIndex={-1}>When did this rent start?</h1>
        <fieldset class="q">
          <legend>Month</legend>
          <div class="months">
            {MONTHS.map((m, i) => (
              <button type="button" key={m} class="chip" disabled={future(i + 1)} aria-pressed={d.startMonth === i + 1} onClick={() => patch({ startMonth: i + 1 })}>{m}</button>
            ))}
          </div>
        </fieldset>
        <fieldset class="q">
          <legend>Year</legend>
          <div class="chips">
            {[year, year - 1, year - 2].map((y) => (
              <button type="button" key={y} class="chip" aria-pressed={!older && d.startYear === y} onClick={() => { setOlder(false); pickYear(y) }}>{y}</button>
            ))}
            <button type="button" class="chip" aria-pressed={older} onClick={() => { setOlder(true); if (d.startYear > year - 3) pickYear(year - 3) }}>Earlier</button>
          </div>
          {older && (
            <select class="select" aria-label="Which year" value={d.startYear} onChange={(e) => pickYear(Number(e.currentTarget.value))}>
              {Array.from({ length: 40 }, (_, i) => year - 3 - i).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          )}
        </fieldset>
        <Chips class="segment" label="Was it a new tenancy or a renewal?" options={[['new', 'New tenancy'], ['renewal', 'Renewal']]} value={d.tenancy}
          onPick={(v) => patch({ tenancy: v as Draft['tenancy'] })} />
        {d.tenancy === 'renewal' && (
          <label class="q">
            <span class="q-label">Previous rent <span>(optional)</span></span>
            <span class="field">
              <span>₦</span>
              <input inputMode="numeric" autocomplete="off" value={d.previous ? commas(d.previous) : ''} onInput={(e) => patch({ previous: Number(digits(e.currentTarget.value)) || undefined })} />
              <span>{d.period === 'month' ? 'per month' : 'per year'}</span>
            </span>
          </label>
        )}
      </main>
      <Foot><button type="button" class="btn" disabled={!d.startMonth} onClick={next}>Continue</button></Foot>
    </>
  )
}
export const previousAnnual = (d: Draft) => d.previous && annualRent({ amount: d.previous, period: d.period === 'month' ? 'month' : 'year', years: 1 })

// ── 8 · Power ───────────────────────────────────────────────────────────────
export const PowerStep = ({ d, patch, next, skip }: StepProps & { skip: () => void }) => (
  <>
    <main class="screen">
      <h1 tabIndex={-1}>Power</h1>
      <Opt k="band" label="Electricity band" d={d} patch={patch} />
      <details class="tip"><summary>What’s my band?</summary>It’s printed on your electricity bill or prepaid token receipt.</details>
      <Opt k="hours" label="Hours of light on a typical day" d={d} patch={patch} />
      <Opt k="meter" label="Prepaid meter?" d={d} patch={patch} />
    </main>
    <Foot>
      <button type="button" class="btn" onClick={next}>Continue</button>
      <button type="button" class="btn text" onClick={skip}>Skip to results</button>
    </Foot>
  </>
)

// ── 9 · Street ──────────────────────────────────────────────────────────────
const road = (fill: string, extra?: ComponentChildren) => <><rect x="2" y="10" width="52" height="16" rx="3" fill={fill} />{extra}</>
const ink = 'var(--color-ink)', earth = 'var(--tier-uppermid)', water = 'var(--zone-lagoon)', paper = 'var(--color-paper)'
const ROADS: Record<string, ComponentChildren> = {
  'tarred-good': road(ink, <path d="M8 18h8M24 18h8M40 18h8" stroke="var(--color-danfo)" stroke-width="2" />),
  'tarred-bad': road(ink, <><circle cx="16" cy="18" r="4" fill={paper} /><circle cx="36" cy="16" r="3" fill={paper} /><circle cx="44" cy="21" r="2.5" fill={paper} /></>),
  'untarred-ok': road(earth),
  'untarred-hard': road(earth, <><ellipse cx="20" cy="19" rx="8" ry="3.5" fill={water} /><ellipse cx="40" cy="17" rx="5" ry="2.5" fill={water} /></>),
  footpath: <path d="M4 26C18 22 30 16 52 10" stroke={earth} stroke-width="4" stroke-linecap="round" fill="none" />,
}
const FLOOD: Record<string, [number, number] | null> = { never: null, 'heavy-rain': [26, 4], 'every-season': [23, 7], enters: [17, 13] }

export function StreetStep({ d, patch, next, skip }: StepProps & { skip: () => void }) {
  const pick = (k: 'road' | 'flooding', id: string) => patch({ [k]: d[k] === id ? undefined : id })
  return (
    <>
      <main class="screen">
        <h1 tabIndex={-1}>Your street</h1>
        <fieldset class="q">
          <legend>Access road</legend>
          <div class="rows">
            {OPTIONS.road.map(([id, text]) => (
              <button type="button" key={id} class="pic" aria-pressed={d.road === id} onClick={() => pick('road', id)}>
                <svg width="56" height="36" viewBox="0 0 56 36" aria-hidden="true">{ROADS[id]}</svg><span>{text}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset class="q">
          <legend>Flooding</legend>
          <div class="grid2">
            {OPTIONS.flooding.map(([id, text]) => {
              const w = FLOOD[id]
              return (
                <button type="button" key={id} class="pic tall" aria-pressed={d.flooding === id} onClick={() => pick('flooding', id)}>
                  <svg width="56" height="32" viewBox="0 0 56 32" aria-hidden="true">
                    <rect x="10" y="6" width="22" height="22" fill="var(--color-white)" stroke={ink} stroke-width="2" />
                    <path d="M8 28h40" stroke={ink} stroke-width="2" />
                    {w && <rect x="2" y={w[0]} width="52" height={w[1]} fill={water} opacity="0.85" />}
                  </svg>
                  <span>{text}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      </main>
      <Foot>
        <button type="button" class="btn" onClick={next}>Continue</button>
        <button type="button" class="btn text" onClick={skip}>Skip to results</button>
      </Foot>
    </>
  )
}

// ── 10 · Building or space ──────────────────────────────────────────────────
export function BuildingStep({ d, patch, next }: StepProps) {
  const business = typeById(d.type!)!.kind === 'business'
  return (
    <>
      <main class="screen">
        <h1 tabIndex={-1}>{business ? 'The space' : 'The building'}</h1>
        {business ? (
          <>
            <div class="q">
              <label for="m2" class="q-label">Floor area<br /><span style={{ fontSize: '14px' }}>Square metres, or pick a size</span></label>
              <span class="field">
                <input id="m2" inputMode="numeric" autocomplete="off" value={d.floorArea ?? ''}
                  onInput={(e) => { const n = Number(digits(e.currentTarget.value).slice(0, 5)) || undefined; patch({ floorArea: n, size: n ? sizeBandFor(n) : d.size }) }} />
                <span>m²</span>
              </span>
              <div class="chips" role="group" aria-label="Size band">
                {OPTIONS.size.map(([id, text]) => (
                  <button type="button" key={id} class="chip" aria-pressed={d.size === id} onClick={() => patch({ size: d.size === id ? undefined : id, floorArea: undefined })}>{text}</button>
                ))}
              </div>
            </div>
            <Opt k="floor" label="Floor" d={d} patch={patch} />
            <Opt k="mainRoad" label="Faces the main road?" d={d} patch={patch} />
            <Opt k="water" label="Water source" d={d} patch={patch} />
          </>
        ) : (
          <>
            <Opt k="water" label="Water source" d={d} patch={patch} />
            <Opt k="units" label="Units in the compound" d={d} patch={patch} />
            <Opt k="age" label="Building age" d={d} patch={patch} />
            <Opt k="gated" label="In a gated estate?" d={d} patch={patch} />
          </>
        )}
      </main>
      <Foot><button type="button" class="btn" onClick={next}>See my result</button></Foot>
    </>
  )
}

export const areaName = (a: Area) => (a.lga === a.short ? a.short : `${a.short}, ${a.lga}`)
