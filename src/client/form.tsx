import '../styles/form.css'
import { render } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { AREA_VERSION, areaById, areaBySlug, areasFor, type Area } from '../shared/areas.ts'
import { DEFAULT_TYPE, OPTION_KEYS, typeById } from '../shared/options.ts'
import { newReceipt } from '../shared/receipt.ts'
import { cleanCampaign, safeNext, type Extras, type ResultPayload, type Submission } from '../shared/submission.ts'
import { AreaPicker } from '../ui/area-picker.tsx'
import { Icon, Logo, Mosaic, Note, TileCount, ZoneChip } from '../ui/kit.tsx'
import { AgentBar, AgentSignIn, QrScreen, loadAgent, useAgent } from './agent.tsx'
import { deviceToken, enqueue, lastShared, letIn, local, pending, ping, queue, session, sharedBefore, submit, sync, uuid, type Queued, type Sent } from './device.ts'
import { liveMosaics } from './live-mosaic.ts'
import { findArea, type Found } from './locate.ts'
import { Receipt, ResultBody } from './result.tsx'
import { BuildingStep, Foot, PowerStep, RentStep, StreetStep, TypeStep, UseStep, WhenStep, areaName, previousAnnual, type Draft } from './steps.tsx'

const AGENT = location.pathname.startsWith('/agent')
const params = new URLSearchParams(location.search)
const campaign = cleanCampaign(params.get('c'))
const presetArea = areaBySlug(params.get('area') ?? '')
/** The index page that sent them here to answer first. */
const NEXT = safeNext(params.get('next'))
const skipToIndex = () => { letIn(); location.href = NEXT }
if (!AGENT && sharedBefore()) {
  letIn()
  if (params.has('next')) location.replace(NEXT)
}

type Step = 'welcome' | 'use' | 'location' | 'type' | 'rent' | 'when' | 'optional' | 'power' | 'street' | 'building' | 'result' | 'qr'
const REQUIRED: Step[] = ['use', 'location', 'type', 'rent', 'when', 'optional']
const EXTRA: Step[] = ['power', 'street', 'building']
const TILES = ['lagoon', 'sky', 'danfo', 'lilac', 'adire', 'hibiscus']
const EXTRA_TILES = ['laterite', 'adire', 'sky']

const blank = (): Draft => ({ startedAt: Date.now(), period: 'year', years: 1, startYear: new Date().getFullYear() })

/** The saved answer. While `extras` is true the person is still on the optional screens. */
interface Outcome { areaId: number; type: string; receipt: string; id: string; sent: Sent | null; extras?: boolean }

/** The first question still unanswered; nobody can land past it with the Back button or a reload. */
function firstGap(d: Draft): Step {
  if (!d.consent) return 'welcome'
  if (!d.use) return 'use'
  if (!d.areaId) return 'location'
  if (!d.type) return 'type'
  if (!d.amount) return 'rent'
  if (!d.startMonth) return 'when'
  return 'building'
}
const ORDER: Step[] = ['welcome', ...REQUIRED, ...EXTRA]

function Header({ step, back }: { step: Step; back?: () => void }) {
  const extra = EXTRA.indexOf(step)
  const at = extra >= 0 ? extra : REQUIRED.indexOf(step)
  if (at < 0) return (
    <header class="top">
      <Logo />
      {step === 'result' && !AGENT && <a class="done" href={NEXT}>Done</a>}
    </header>
  )
  const total = extra >= 0 ? 3 : 6
  const tiles = extra >= 0 ? EXTRA_TILES : TILES
  return (
    <header class="top">
      {back ? <button type="button" class="back" aria-label="Back" onClick={back}><Icon name="back" size={22} /></button> : <span class="back" />}
      <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={at + 1} aria-label="Progress">
        <div>{Array.from({ length: total }, (_, i) => <i key={i} style={i <= at ? { background: `var(--zone-${tiles[i]})` } : undefined} />)}</div>
        <span>{extra >= 0 ? 'Optional ' : ''}{at + 1} of {total}</span>
      </div>
    </header>
  )
}

const fade = (_x: number, y: number) => Math.max(0, 1.05 - y * 1.1)

function Welcome({ d, patch, start, showQr }: { d: Draft; patch: (p: Partial<Draft>) => void; start: (honeypot: string) => void; showQr: () => void }) {
  const hp = useRef<HTMLInputElement>(null)
  const agent = useAgent()
  const [noRent, setNoRent] = useState(false)
  return (
    <>
      <main class="screen roomy welcome">
        {AGENT ? (
          <>
            <Note tone="calm" icon="lock" title="Agent script">
              Read this to the respondent: “I’m collecting rents for Rentdex, an independent rent index. I don’t need your name, phone or address. It takes 2 minutes.”
            </Note>
            {!!agent?.areas.length && <p class="muted">Your areas: {agent.areas.map((s) => areaBySlug(s)?.short ?? s).join(', ')}</p>}
          </>
        ) : <Mosaic live class="mosaic-top" cols={25} rows={6} seed={11} density={fade} />}
        <h1 tabIndex={-1}>How much rent do you really pay?</h1>
        {!AGENT && (
          <>
            <p class="lead">See how your rent compares in <b>2 minutes</b>.</p>
          </>
        )}
        {!noRent && <div class="consent">
          <input type="checkbox" id="consent" checked={!!d.consent} onChange={(e) => patch({ consent: e.currentTarget.checked })} />
          <span>
            <label for="consent">{AGENT ? 'Respondent agrees' : 'I agree'} to share {AGENT ? 'their' : 'my'} rent <b>anonymously</b>.</label>{' '}
            <a href="/privacy" target="_blank" rel="noopener">{AGENT ? 'Plain-language notice' : 'Read the plain-language notice'}</a>
          </span>
        </div>}
        {!AGENT && (
          <div class="consent">
            <input type="checkbox" id="no-rent" checked={noRent} onChange={(e) => setNoRent(e.currentTarget.checked)} />
            <label for="no-rent">I don’t pay rent. I own my place, or live with family for free.</label>
          </div>
        )}
        {AGENT && (
          <button type="button" class="qr-card" onClick={showQr}>
            <span class="art"><Icon name="qr" size={24} /></span>
            <span>They’d rather fill it in?<small>Show the QR code for their own phone</small></span>
          </button>
        )}
        <input ref={hp} class="hp" name="website" tabIndex={-1} autocomplete="off" aria-hidden="true" />
      </main>
      {noRent ? (
        <Foot>
          <button type="button" class="btn" onClick={skipToIndex}>See what Lagos pays</button>
          <small>You can still share a rent later.</small>
        </Foot>
      ) : (
        <Foot>
          <button type="button" class="btn" disabled={!d.consent} onClick={() => start(hp.current?.value ?? '')}>Start</button>
          <small>{d.consent ? 'Takes about 2 minutes · English' : 'Tick the box to start'}</small>
        </Foot>
      )}
    </>
  )
}

const GridArt = () => (
  <svg width="318" height="140" viewBox="0 0 318 140" role="img" aria-label="A grid of tiles; only one tile, about one square kilometre, is kept" style={{ width: '100%', height: 'auto' }}>
    {Array.from({ length: 60 }, (_, i) => {
      const on = i === 31
      return <rect key={i} x={4 + (i % 12) * 26} y={5 + Math.floor(i / 12) * 26} width="22" height="22" rx="4" fill={on ? 'var(--color-danfo)' : 'none'}
        stroke={on ? 'var(--color-ink)' : 'var(--color-stone)'} stroke-width={on ? 2 : 1.5} />
    })}
  </svg>
)

function LocationStep({ d, patch, next, picking }: { d: Draft; patch: (p: Partial<Draft>) => void; next: () => void; picking?: boolean }) {
  const [view, setView] = useState<'ask' | 'finding' | 'confirm' | 'pick'>(picking ? 'pick' : d.areaId ? 'confirm' : 'ask')
  const [miss, setMiss] = useState<Extract<Found, { ok: false }>['why'] | null>(null)
  const pool = useMemo(() => areasFor(d.use!), [d.use])
  const area = d.areaId ? areaById(d.areaId) : undefined
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [view])

  const locate = async () => {
    setView('finding')
    const f = await findArea(d.use === 'business')
    ping(f.ok ? 'geo-ok' : `geo-${f.why}`, campaign)
    if (f.ok) {
      patch({ areaId: f.area.id, micro: null, cell: f.cell, locationMethod: 'gps', areaVersion: f.version })
      setView('confirm')
    } else {
      setMiss(f.why)
      setView('pick')
    }
  }
  const pick = (a: Area, micro: string | null) => {
    patch({ areaId: a.id, micro, cell: null, locationMethod: 'manual', areaVersion: AREA_VERSION })
    next()
  }

  if (view === 'finding') return (
    <main class="screen roomy" aria-busy="true">
      <h1 ref={heading} tabIndex={-1}>Finding your neighbourhood…</h1>
      <div class="spin" />
      <p class="muted">This happens on your phone.</p>
      <button type="button" class="linkish" onClick={() => setView('pick')}>Choose my area instead</button>
    </main>
  )
  if (view === 'confirm' && area) return (
    <>
      <main class="screen roomy">
        <h1 ref={heading} tabIndex={-1}>{d.locationMethod === 'gps' ? 'Looks like you’re in' : 'Is this place in'} {areaName(area)}{d.locationMethod === 'gps' ? '. Is that right?' : '?'}</h1>
        <div class="card">
          <strong style={{ fontSize: '22px', lineHeight: 1.2 }}>{area.name}</strong>
          <div class="chips" style={{ alignItems: 'center' }}><ZoneChip zone={area.zone} /><span class="muted" style={{ fontSize: '14px' }}>{area.lga} LGA</span></div>
          {d.locationMethod === 'gps' && <span class="muted" style={{ fontSize: '14px' }}>Found with your phone’s location. Coordinates were discarded on your phone.</span>}
        </div>
      </main>
      <Foot>
        <button type="button" class="btn" onClick={next}>Yes, that’s right</button>
        <button type="button" class="btn line" onClick={() => { setMiss(null); setView('pick') }}>Change area</button>
      </Foot>
    </>
  )
  if (view === 'pick') return (
    <main class="screen">
      {miss && (
        <Note tone="calm" icon="lock">
          {miss === 'denied' ? 'No problem. Pick your area below. It works just as well.'
            : miss === 'inaccurate' ? 'Your phone couldn’t get a clear fix. Pick your area below. It works just as well.'
              : 'We couldn’t match that spot to a Lagos area. Pick yours below.'}
        </Note>
      )}
      <h1 ref={heading} tabIndex={-1}>Choose your area</h1>
      <AreaPicker pool={pool} onPick={pick} />
    </main>
  )
  return (
    <>
      <main class="screen roomy">
        <h1 ref={heading} tabIndex={-1}>Where is this place?</h1>
        <div class="card">
          <GridArt />
          <p>We’ll use your location <b>once</b> to find your neighbourhood. Your exact location is not sent or stored.</p>
          <span class="muted" style={{ fontSize: '14px' }}>Your phone turns it into a tile of about 1 km² before anything is sent. We never see your street or house.</span>
        </div>
        {!AGENT && <p class="muted" style={{ fontSize: '14px' }}>Not at the place right now? Choose the area instead.</p>}
      </main>
      <Foot>
        <button type="button" class="btn" onClick={locate}>Use my location</button>
        <button type="button" class="btn line" onClick={() => { ping('geo-manual', campaign); setView('pick') }}>Choose my area instead</button>
      </Foot>
    </>
  )
}

const OptionalStep = ({ next, skip }: { next: () => void; skip: () => void }) => (
  <>
    <main class="screen roomy">
      <Mosaic live class="mosaic-wide" cols={27} rows={15} seed={4} density={(_x, y) => 1 - y * y * 0.6} />
      <p class="saved"><Icon name="check" size={18} />Your rent is saved.</p>
      <h1 tabIndex={-1}>Make your answer count more</h1>
      <p>Optional, about 1 minute. Three quick screens on power, your street and the building. They help explain why rents differ.</p>
    </main>
    <Foot>
      <button type="button" class="btn" onClick={next}>Continue</button>
      <button type="button" class="btn line" onClick={skip}>Skip to results</button>
    </Foot>
  </>
)

const typePath = (area: Area, type: string) => {
  const t = typeById(type)
  return `/lagos/${area.slug}/${t ? t.id : DEFAULT_TYPE.home}`
}

function share(area: Area, type: string, result: ResultPayload | null) {
  const url = `${location.origin}/share?c=wa-share&area=${area.slug}&t=${type}`
  const text = result?.comparison
    ? `I just saw how my rent in ${area.short} compares with what people really pay. Check yours: 2 minutes, no name, no phone number. ${url}`
    : `Help show what rent in ${area.short} really costs. Add yours: 2 minutes, no name, no phone number. ${url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

function ResultStep({ o, retry, restart, showQr }: { o: Outcome; retry: () => void; restart: () => void; showQr: () => void }) {
  const area = areaById(o.areaId)!
  const s = o.sent
  const agentFoot = (
    <Foot>
      <button type="button" class="btn danfo" onClick={restart}>Next respondent</button>
      <button type="button" class="btn text" onClick={showQr}>Show QR for their own phone</button>
    </Foot>
  )
  if (!s) return <main class="screen roomy" aria-busy="true"><h1 tabIndex={-1}>Adding your tile…</h1><div class="spin" /></main>
  if (s.state === 'refused') return (
    <>
      <main class="screen roomy"><h1 tabIndex={-1}>That answer didn’t go through</h1><p>Something in it didn’t add up on our side, so it wasn’t saved. Please check the rent and the date.</p></main>
      <Foot><button type="button" class="btn" onClick={restart}>Start again</button></Foot>
    </>
  )
  if (s.state === 'waiting') return (
    <>
      <main class="screen roomy">
        <div class="badge-box"><Icon name="offline" size={34} /></div>
        <h1 tabIndex={-1}>Saved on your phone</h1>
        <p>
          {s.why === 'offline' ? `You’re offline, so we couldn’t send it yet. ${AGENT ? 'The' : 'Your'} answer is safe here and we’ll send it automatically when you’re back online.`
            : s.why === 'sign-in' ? 'You’ve been signed out, so it hasn’t been sent yet. Sign in again and everything waiting will go.'
              : 'Rentdex is busy right now. Your answer is safe here and we’ll keep trying.'}
        </p>
        {AGENT ? <Receipt code={o.receipt} /> : <Note tone="calm" icon="lock">Keep this page open, or come back later on this phone. Nothing is lost if you close it.</Note>}
      </main>
      {AGENT ? agentFoot : <Foot><button type="button" class="btn" onClick={retry}><Icon name="retry" />Try again now</button></Foot>}
    </>
  )
  return (
    <>
      <main class="screen"><ResultBody result={s.result} area={area} type={o.type} receipt={s.receipt} agent={AGENT} /></main>
      {AGENT ? agentFoot : (
        <Foot>
          <a class="btn danfo" href={share(area, o.type, s.result)} target="_blank" rel="noopener"><Icon name="share" />Share on WhatsApp</a>
          <a class="btn text" href={typePath(area, o.type)}>See rents in {area.short}</a>
        </Foot>
      )}
    </>
  )
}

function Duplicate({ again }: { again: () => void }) {
  const area = areaBySlug(lastShared()?.area ?? '')
  return (
    <>
      <header class="top"><Logo /></header>
      <main class="screen roomy">
        <TileCount n={10} type="self-contain" you />
        <h1 tabIndex={-1}>You’ve already shared your rent this month</h1>
        <p>Thank you. One answer per home each month keeps the index fair. You can see how rents in your area are moving now.</p>
      </main>
      <Foot>
        <a class="btn" href={area ? `/lagos/${area.slug}` : '/'}>See rents in {area?.short ?? 'Lagos'}</a>
        <button type="button" class="btn text" onClick={again}>I moved or my rent changed</button>
      </Foot>
    </>
  )
}

function App() {
  const [draft, setDraft] = useState<Draft>(() => session.get<Draft>('rdx.draft') ?? {
    ...blank(), ...(presetArea ? { areaId: presetArea.id, micro: null, locationMethod: 'manual', areaVersion: AREA_VERSION } : {}),
  })
  const [outcome, setOutcome] = useState<Outcome | null>(() => session.get<Outcome>('rdx.outcome'))
  const [step, setStep] = useState<Step>('welcome')
  const [again, setAgain] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  const agent = useAgent()
  const honeypot = useRef('')
  const state = useRef({ draft, outcome })
  state.current = { draft, outcome }

  // Updated at once, so a tap can answer and move on in the same handler.
  const patch = (p: Partial<Draft>) => {
    const next = { ...state.current.draft, ...p }
    state.current.draft = next
    session.set('rdx.draft', next)
    setDraft(next)
  }
  /** They came from an area page and kept that area: no need to ask where the place is. */
  const fromAreaPage = (d: Draft) => !!presetArea && d.areaId === presetArea.id && d.locationMethod === 'manual'
  /** "Change area" opens the area list straight away. */
  const picking = useRef(false)
  const keep = (o: Outcome | null) => {
    setOutcome(o)
    state.current.outcome = o
    if (o) session.set('rdx.outcome', o)
    else session.remove('rdx.outcome')
  }

  // Each screen is a history entry, so the phone's Back button does what people expect.
  const allowed = (s: Step): Step => {
    const { draft: d, outcome: o } = state.current
    if (s === 'qr') return AGENT ? 'qr' : 'welcome'
    // Saved: the required questions are closed; only the optional screens, then the result.
    if (o?.extras) return s === 'optional' || EXTRA.includes(s) ? s : 'optional'
    if (o) return 'result'
    if (s === 'result') return firstGap(d) === 'building' ? 'optional' : firstGap(d)
    const gap = firstGap(d)
    return ORDER.indexOf(s) > ORDER.indexOf(gap) ? gap : s
  }
  const show = (s: Step) => { setStep(s); window.scrollTo(0, 0) }
  const go = (s: Step) => {
    history.pushState(null, '', `#${s}`)
    show(s)
  }
  useEffect(() => {
    const read = () => {
      const want = (location.hash.slice(1) || 'welcome') as Step
      const s = allowed(ORDER.includes(want) || want === 'result' || want === 'qr' ? want : 'welcome')
      if (s !== want) history.replaceState(null, '', `#${s}`)
      show(s)
    }
    read()
    addEventListener('popstate', read)
    return () => removeEventListener('popstate', read)
  }, [])
  useEffect(() => liveMosaics(), [step])
  useEffect(() => { if (step !== 'location') picking.current = false }, [step])
  useEffect(() => { if (step !== 'welcome') document.querySelector<HTMLElement>('h1')?.focus() }, [step, outcome?.sent?.state])

  // Background sending: when the network returns, when the page is opened again, and every 30 seconds while something waits.
  const flush = async () => {
    if (!pending()) return
    const done = await sync()
    const o = state.current.outcome
    const r = o && done.get(o.id)
    if (o && r) {
      keep({ ...o, sent: r, receipt: r.state === 'sent' ? r.receipt : o.receipt })
      if (r.state === 'sent') remember(o)
    }
    if ([...done.values()].some((r) => r.state === 'waiting' && r.why === 'sign-in')) setSignedOut(true)
    if (AGENT && [...done.values()].some((r) => r.state === 'sent')) loadAgent()
  }
  useEffect(() => {
    flush()
    if (AGENT) loadAgent().then((r) => setSignedOut(r === 'signed-out'))
    const t = setInterval(flush, 30_000)
    addEventListener('online', flush)
    return () => { clearInterval(t); removeEventListener('online', flush) }
  }, [])

  const remember = (o: Outcome) => {
    if (!AGENT) local.set('rdx.shared', { at: Date.now(), area: areaById(o.areaId)!.slug })
  }

  const business = () => typeById(state.current.draft.type!)!.kind === 'business'
  /** Optional answers that apply to this type of place. */
  const extrasOf = (d: Draft) => {
    const skip = new Set<string>(business() ? ['units', 'age', 'gated'] : ['size', 'floor', 'mainRoad'])
    return Object.fromEntries(OPTION_KEYS.filter((k) => d[k] && !skip.has(k)).map((k) => [k, d[k]]))
  }

  /** After the last required screen: the answer is queued and sent, with no further tap needed. */
  const save = async () => {
    if (state.current.outcome) return go('optional') // already saved, e.g. a double tap
    const d = state.current.draft
    const payload: Submission & { website?: string } = {
      ...extrasOf(d),
      id: uuid(), receipt: newReceipt(), consent: true, use: d.use!, type: d.type!, areaId: d.areaId!, micro: d.micro ?? null, cell: d.cell ?? null,
      locationMethod: d.locationMethod!, areaVersion: d.areaVersion ?? AREA_VERSION, amount: d.amount!, period: d.period, years: d.years,
      startYear: d.startYear, startMonth: d.startMonth!, tenancy: d.tenancy, previousAnnual: d.tenancy === 'renewal' ? previousAnnual(d) : undefined,
      floorArea: business() ? d.floorArea : undefined, duration: Math.round((Date.now() - d.startedAt) / 1000),
      device: AGENT ? undefined : deviceToken(), campaign, website: honeypot.current || undefined,
    }
    const item: Queued = { payload, agent: AGENT }
    const o: Outcome = { areaId: d.areaId!, type: d.type!, receipt: payload.receipt, id: payload.id, sent: null, extras: true }
    enqueue(item) // on the phone first, then the network
    if (!AGENT) letIn()
    keep(o)
    go('optional')
    const sent = await submit(item)
    // The agent may already have moved on to the next person.
    const now = state.current.outcome as Outcome | null // changed while waiting
    if (now?.id !== o.id) return
    keep({ ...now, sent, receipt: sent.state === 'sent' ? sent.receipt : now.receipt })
    if (sent.state === 'sent') { remember(o); if (AGENT) loadAgent() }
  }

  /** Each optional screen updates the saved answer as soon as it's answered. */
  const sendExtras = () => {
    const o = state.current.outcome
    if (!o) return
    const d = state.current.draft
    const extras: Extras = { ...extrasOf(d), receipt: o.receipt, floorArea: business() ? d.floorArea : undefined }
    enqueue({ kind: 'extras', id: o.id, extras })
    flush()
  }

  const finish = () => {
    const o = state.current.outcome
    if (!o) return
    if (Object.keys(extrasOf(state.current.draft)).length || state.current.draft.floorArea) sendExtras()
    keep({ ...o, extras: false })
    session.remove('rdx.draft')
    go('result')
  }
  const restart = () => {
    keep(null)
    const fresh = blank()
    state.current.draft = fresh
    setDraft(fresh)
    session.remove('rdx.draft')
    go('welcome')
  }

  if (AGENT && (!agent || signedOut)) return <><header class="top"><Logo /></header><AgentSignIn waiting={queue().length} done={() => { setSignedOut(false); flush() }} /></>
  // Skipped in development so you can keep testing the form from one browser.
  if (!AGENT && !outcome && !again && !import.meta.env.DEV && lastShared()) return <Duplicate again={() => { setAgain(true); show('welcome') }} />

  const after = (s: Step) => () => go(ORDER[ORDER.indexOf(s) + 1])
  const props = { d: draft, patch, next: EXTRA.includes(step) ? () => { sendExtras(); after(step)() } : after(step) }
  return (
    <>
      {AGENT && <AgentBar />}
      <Header step={step} back={outcome?.extras && step === 'optional' ? undefined : () => history.back()} />
      {step === 'welcome' && (
        <Welcome d={draft} patch={patch} showQr={() => go('qr')} start={(hp) => {
          honeypot.current = hp
          patch({ startedAt: Date.now() })
          ping('start', campaign)
          go('use')
        }} />
      )}
      {step === 'use' && <UseStep {...props} next={() => go(fromAreaPage(state.current.draft) ? 'type' : 'location')} />}
      {step === 'location' && <LocationStep {...props} picking={picking.current} />}
      {step === 'type' && (
        <TypeStep {...props} area={fromAreaPage(draft) ? presetArea : undefined}
          changeArea={() => { picking.current = true; go('location') }} />
      )}
      {step === 'rent' && <RentStep {...props} />}
      {step === 'when' && <WhenStep {...props} next={save} />}
      {step === 'optional' && <OptionalStep next={after('optional')} skip={finish} />}
      {step === 'power' && <PowerStep {...props} skip={finish} />}
      {step === 'street' && <StreetStep {...props} skip={finish} />}
      {step === 'building' && <BuildingStep {...props} next={finish} />}
      {step === 'result' && outcome && (
        <ResultStep o={outcome} restart={restart} showQr={() => go('qr')} retry={() => { const before = outcome; keep({ ...outcome, sent: null }); flush().then(() => { if (!state.current.outcome?.sent) keep(before) }) }} />
      )}
      {step === 'qr' && <QrScreen back={() => history.back()} />}
    </>
  )
}

const root = document.getElementById('app')!
root.textContent = '' // Preact 11 appends; drop the server's loading shell first
render(<App />, root)
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', async () => {
  try {
    await navigator.serviceWorker.register('/sw.js')
    const reg = await navigator.serviceWorker.ready
    const loaded = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && /^\/(assets|geo)\//.test(u.pathname))
    reg.active?.postMessage([AGENT ? '/agent' : '/share', ...loaded.map((u) => u.pathname)])
  } catch { /* some in-app browsers block service workers; the queue still works */ }
})
