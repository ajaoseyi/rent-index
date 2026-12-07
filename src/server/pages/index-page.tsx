// One template for all three scopes: an area, a zone, or all of Lagos.
import { AREAS, TIERS, TIER_ORDER, ZONES, zoneById, type Area } from '../../shared/areas.ts'
import { commas, naira } from '../../shared/money.ts'
import { MIN_ANSWERS, PROPERTY_TYPES, RELIABLE_ANSWERS, type PropertyType } from '../../shared/options.ts'
import { Glyph, Icon, Mosaic, TierBadge, TileCount, ZoneChip, ZoneDot, zoneStyle } from '../../ui/kit.tsx'
import { LAND_DOTS, PLACES, TILES, WATER_DOTS, ZONE_LABELS } from '../map.gen.ts'
import { asking, cell, drivers, latestRelease, nearest, quarterChange, renewalRise, trend, type Asking, type Cell, type Figure, type Quarter, type Scope } from '../stats.ts'
import { Site, html } from './layout.tsx'

const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`
const longDate = (t: number | string) => new Date(t).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' })
const short = (n: number) => (n >= 1e6 ? `₦${+(n / 1e6).toFixed(n < 1e7 ? 2 : 1)}m` : `₦${commas(n / 1000)}k`)
const article = (t: PropertyType) => (/^[aeo]/.test(t.one) ? 'an' : 'a')

export const scopePath = (s: Scope, type: string) =>
  s.kind === 'area' ? `/lagos/${s.area.slug}/${type}` : s.kind === 'zone' ? `/lagos/zone/${s.zone}/${type}` : `/lagos/${type}`
const scopeName = (s: Scope) => (s.kind === 'area' ? s.area.short : s.kind === 'zone' ? zoneById(s.zone)!.name : 'Lagos')

/** Shared linear scale with a little air on both sides. */
const scaler = (values: number[]) => {
  const lo = Math.min(...values), hi = Math.max(...values)
  const pad = (hi - lo || hi) * 0.15
  return (v: number) => +(((v - lo + pad) / (hi - lo + pad * 2)) * 100).toFixed(2)
}

function PaidAsking({ f, ask }: { f: Figure; ask?: Asking }) {
  const x = scaler([f.q1, f.q3, f.median, ...(ask ? [ask.median, ask.q1 ?? ask.median, ask.q3 ?? ask.median] : [])])
  const bar = (label: string, cls: string, q1: number, m: number, q3: number) => (
    <div class={`bar ${cls}`}>
      <span>{label}</span>
      <div class="track"><i style={{ left: `${x(q1)}%`, width: `${x(q3) - x(q1)}%` }} /><b style={{ left: `${x(m)}%` }} /></div>
    </div>
  )
  return (
    <div class="bars" role="img" aria-label={`Paid: median ${naira(f.median)}.${ask ? ` Asking: median ${naira(ask.median)}.` : ''}`}>
      {bar('Paid', 'paid', f.q1, f.median, f.q3)}
      {ask && bar('Asking', 'asking', ask.q1 ?? ask.median, ask.median, ask.q3 ?? ask.median)}
      <span class="muted">{ask ? 'Bars show the middle half of answers; ticks are medians.' : 'The bar shows the middle half of answers; the tick is the median.'}</span>
    </div>
  )
}

function AnswerCard({ scope, type, c, q, ask, share }: { scope: Scope; type: PropertyType; c: Cell; q: Quarter[]; ask?: Asking; share: string }) {
  const name = scope.kind === 'area' ? scope.area.name : scopeName(scope)
  const zone = scope.kind === 'area' ? scope.area.zone : scope.kind === 'zone' ? zoneById(scope.zone) : undefined
  const f = c.figure
  if (!f) {
    const z = scope.kind === 'area' ? cell({ kind: 'zone', zone: scope.area.zone.id }, type.id).figure : null
    const ready = c.live >= MIN_ANSWERS
    return (
      <section class="answer" aria-label="Answer" id="main">
        <div class="meta">{zone && <ZoneChip zone={zone} />}{type.label} · {name}</div>
        <h2>{ready ? 'First figure on its way' : 'Not enough answers yet'}</h2>
        <TileCount n={Math.min(c.live, MIN_ANSWERS)} type={type.id} you={!ready && c.live > 0} />
        {ready ? <p><b>{c.live} answers</b> are in for {name}. The figure comes with our next update.</p> : (
          <p><b>{c.live} of {MIN_ANSWERS}</b> answers for {name}. {z ? `Until we reach ${MIN_ANSWERS}, here’s the zone figure.` : `We publish nothing until we reach ${MIN_ANSWERS}.`}</p>
        )}
        {z && zone && (
          <div class="zone-figure">
            <strong>ZONE FIGURE · {zone.name}</strong>
            <span class="mid num">{naira(z.median)}</span>
            <span class="muted" style={{ fontSize: '14px' }}>{type.label} · {z.n} answers across the zone · {z.span}</span>
          </div>
        )}
        {!ready && <a class="btn" href={share}>Be one of the 10</a>}
      </section>
    )
  }
  const change = quarterChange(q)
  const gap = ask && Math.round(((f.median - ask.median) / ask.median) * 100)
  return (
    <section class="answer" aria-label="Answer" id="main">
      <div class="meta">{zone ? <ZoneChip zone={zone} /> : <b style={{ color: 'var(--color-ink)', letterSpacing: '.06em', fontSize: '13px' }}>ALL OF LAGOS</b>}{type.label} · per year</div>
      <div class="figure-row">
        <div><span class="muted" style={{ fontSize: '14px' }}>Typical rent people actually pay</span><div class="big">{naira(f.median)}</div></div>
        <PaidAsking f={f} ask={ask} />
      </div>
      <ul class="pills num">
        <li>Middle half: {naira(f.q1)} – {naira(f.q3)}</li>
        <li>{f.n} answers · {f.span}</li>
        <li class={f.reliable ? '' : 'thin'}>{f.reliable ? `Reliable: ${RELIABLE_ANSWERS}+ answers` : `Early figure: under ${RELIABLE_ANSWERS} answers`}</li>
        {change !== null && <li>{change ? pct(change) : 'No change'} in {q[q.length - 1].label} on the quarter before</li>}
        {gap !== undefined && <li class="hot">{gap === 0 ? 'Same as listed rents' : `${Math.abs(gap)}% ${gap < 0 ? 'below' : 'above'} listed rents`}</li>}
      </ul>
      {ask && <p class="muted" style={{ fontSize: '13px' }}>Listed rents: {ask.source}, {ask.as_of}.</p>}
    </section>
  )
}

interface RangeRow { key: string; label: string; href: string; art: preact.JSX.Element; c: Cell; on?: boolean }
function Ranges({ rows }: { rows: RangeRow[] }) {
  const known = rows.flatMap((r) => (r.c.figure ? [r.c.figure.q1, r.c.figure.q3, r.c.figure.median] : []))
  const x = known.length ? scaler(known) : () => 0
  return (
    <div class="panel">
      <ul class="ranges">
        {rows.map(({ key, label, href, art, c, on }) => (
          <li key={key}>
            <a href={href} class={`${on ? 'on ' : ''}${c.figure ? '' : 'few'}`} aria-current={on ? 'true' : undefined}>
              {art}<span class="label">{label}</span>
              {c.figure ? (
                <>
                  <span class="val num">{naira(c.figure.median)}<small>{c.figure.n} answers</small></span>
                  <span class="line" aria-hidden="true"><i style={{ left: `${x(c.figure.q1)}%`, width: `${x(c.figure.q3) - x(c.figure.q1)}%` }} /><b style={{ left: `${x(c.figure.median)}%` }} /></span>
                  <span class="sr">Middle half {naira(c.figure.q1)} to {naira(c.figure.q3)}, {c.figure.span}</span>
                </>
              ) : <span class="why">{c.live >= MIN_ANSWERS ? 'First figure in the next update' : `Not enough answers yet · ${c.live} of ${MIN_ANSWERS}`}</span>}
            </a>
          </li>
        ))}
      </ul>
      {known.length > 0 && <div class="ends"><span>Cheaper</span><span>Dearer</span></div>}
    </div>
  )
}

function Trend({ q, label }: { q: Quarter[]; label: string }) {
  const W = 560, H = 240, L = 64, R = 36, T = 20, B = 34
  const lo = Math.min(...q.map((v) => v.q1)), hi = Math.max(...q.map((v) => v.q3))
  const pad = (hi - lo || hi) * 0.1
  const y = (v: number) => +(T + ((hi + pad - v) / (hi - lo + pad * 2)) * (H - T - B)).toFixed(1)
  // Position by calendar quarter, so a missing quarter leaves a gap rather than hiding.
  const first = q[0].index, range = q[q.length - 1].index - first
  const x = (v: Quarter) => +(L + 14 + ((v.index - first) / range) * (W - L - R - 14)).toFixed(1)
  const line = (k: 'median' | 'q1' | 'q3', list = q) => list.map((v) => `${x(v)} ${y(v[k])}`).join('L')
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${q.map((v) => `${v.label}, ${naira(v.median)} from ${v.n} answers`).join('; ')}`}>
      {[hi, (hi + lo) / 2, lo].map((v) => (
        <g key={v}><path d={`M${L} ${y(v)}H${W - R}`} stroke="var(--color-line)" /><text x={L - 8} y={y(v) + 4} text-anchor="end">{short(v)}</text></g>
      ))}
      <path d={`M${line('q3')}L${line('q1', [...q].reverse())}Z`} fill="var(--color-danfo)" opacity="0.25" />
      <path d={`M${line('median')}`} fill="none" stroke="var(--color-ink)" stroke-width="2.5" />
      {q.map((v, i) => (
        <g key={v.index}>
          <circle cx={x(v)} cy={y(v.median)} r="5.5" fill={i === q.length - 1 ? 'var(--color-danfo)' : 'var(--color-ink)'} stroke="var(--color-white)" stroke-width="2"><title>{`${v.label}: ${naira(v.median)} (${v.n} answers)`}</title></circle>
          <text x={x(v)} y={H - 10} text-anchor="middle">{q.length > 5 ? v.label.replace(' 20', ' ’') : v.label}</text>
        </g>
      ))}
    </svg>
  )
}

export function TileMap({ current, type }: { current?: Area; type?: string }) {
  const href = (a: Area) => `/lagos/${a.slug}${type && (a.use !== 'Business' || PROPERTY_TYPES.find((t) => t.id === type)?.kind === 'business') ? `/${type}` : ''}`
  const at = current && TILES[current.id]
  const w = current ? current.short.length * 8 + 28 : 0
  const left = at && at[0] + 80 + w > 1080
  return (
    <svg viewBox="-10 -10 1108 460" role="group" aria-label="Map of Lagos: 56 index areas as tiles, shaded by starting price tier. The same areas are in the list view.">
      <g fill="none" stroke-linecap="round" stroke-dasharray="0 9" aria-hidden="true">
        <path d={LAND_DOTS} stroke="var(--color-dots)" stroke-width="4" />
        <path d={WATER_DOTS} stroke="var(--color-dots-water)" stroke-width="4.4" />
      </g>
      {PLACES.map(([x, y, t, water]) => <text key={t} x={x} y={y} text-anchor="middle" fill={water ? 'var(--zone-lagoon)' : 'var(--color-text-muted)'} font-style={water ? 'italic' : undefined}>{t}</text>)}
      {ZONE_LABELS.map(([x, y, width, t]) => {
        const z = ZONES.find((v) => v.name === t)!
        return (
          <g key={t}>
            <rect x={x} y={y} width={width} height="26" rx="13" fill={`var(--zone-${z.colour})`} stroke="var(--color-white)" stroke-width="2" />
            <text x={x + width / 2} y={y + 17.5} text-anchor="middle" fill={z.darkText ? 'var(--color-ink)' : 'var(--color-paper)'} style={{ fontWeight: 700 }}>{t}</text>
          </g>
        )
      })}
      {AREAS.map((a) => {
        const [x, y] = TILES[a.id]
        const label = `${a.name} · ${a.zone.name} · ${a.tier ? TIERS[a.tier].label : 'business-only market'}`
        return (
          <a key={a.id} href={href(a)} aria-label={label}>
            <title>{label}</title>
            {a.tier ? <rect x={x} y={y} width="20" height="20" rx="4" fill={`var(--tier-${a.tier})`} stroke="var(--color-white)" stroke-width="1.5" /> : (
              <><rect x={x} y={y} width="20" height="20" rx="4" fill="var(--color-white)" stroke="var(--color-ink)" stroke-width="1.5" stroke-dasharray="3 2" /><rect x={x + 6} y={y + 6} width="8" height="8" fill="var(--color-ink)" /></>
            )}
          </a>
        )
      })}
      {at && (
        <g aria-hidden="true" pointer-events="none">
          <rect x={at[0] - 5} y={at[1] - 5} width="30" height="30" rx="7" fill="none" stroke="var(--color-ink)" stroke-width="3" />
          <path d={left ? `M${at[0] - 5} ${at[1] + 10}h-40` : `M${at[0] + 25} ${at[1] + 10}h55`} stroke="var(--color-ink)" stroke-width="1.5" />
          <rect x={left ? at[0] - 45 - w : at[0] + 80} y={at[1] - 4} width={w} height="28" rx="14" fill="var(--color-ink)" />
          <text x={(left ? at[0] - 45 - w : at[0] + 80) + w / 2} y={at[1] + 14.5} text-anchor="middle" fill="var(--color-paper)" style={{ fontWeight: 700 }}>{current.short}</text>
        </g>
      )}
    </svg>
  )
}

function ZoneSection({ id, type }: { id: string; type: PropertyType }) {
  const zone = zoneById(id)!
  const areas = AREAS.filter((a) => a.zone.id === id).sort((a, b) => TIER_ORDER.indexOf(b.tier!) - TIER_ORDER.indexOf(a.tier!))
  return (
    <section>
      <h3><ZoneDot zone={zone} /><a href={`/lagos/zone/${id}/${type.id}`}>{zone.name}</a><small>{areas.length} areas</small></h3>
      <ul>{areas.map((a) => <li key={a.id}><a href={`/lagos/${a.slug}${a.use === 'Business' && type.kind === 'home' ? '' : `/${type.id}`}`}><span>{a.name}</span><TierBadge area={a} /></a></li>)}</ul>
    </section>
  )
}

function Explore({ scope, type }: { scope: Scope; type: PropertyType }) {
  const here = scope.kind === 'area' ? scope.area.zone.id : scope.kind === 'zone' ? scope.zone : ZONES[0].id
  const order = [here, ...ZONES.map((z) => z.id).filter((z) => z !== here)]
  return (
    <section class="sec" id="explore">
      <header><h2>Explore Lagos</h2><p>56 index areas in 9 zones, by starting price tier.</p></header>
      <div class="map-panel">
        <div class="map-hold" data-map={`/map?type=${type.id}${scope.kind === 'area' ? `&area=${scope.area.slug}` : ''}`} />
        <div class="legend">
          <b>Tile colour · starting price tier</b>
          {TIER_ORDER.map((t) => <span key={t}><i style={{ background: `var(--tier-${t})` }} />{TIERS[t].label}</span>)}
          <span><i class="biz" />Business-only market</span>
        </div>
        <p class="muted" style={{ fontSize: '13px' }}>
          Central Lagos is enlarged so every area fits; Badagry, Epe and Ibeju-Lekki are drawn closer than they are. Starting tiers come from 2025–26 rent reports and will be replaced by Rentdex medians after the pilot.{' '}
          <a href="#list" data-list>See the list view</a>
        </p>
      </div>
      <div class="panel zone-list" id="list" tabIndex={-1}>
        {order.slice(0, 3).map((z) => <ZoneSection key={z} id={z} type={type} />)}
        <details><summary>Show all 9 zones</summary>{order.slice(3).map((z) => <ZoneSection key={z} id={z} type={type} />)}</details>
      </div>
    </section>
  )
}

export function indexPage(scope: Scope, type: PropertyType) {
  const name = scopeName(scope)
  const area = scope.kind === 'area' ? scope.area : undefined
  const zone = area?.zone ?? (scope.kind === 'zone' ? zoneById(scope.zone) : undefined)
  const c = cell(scope, type.id)
  const q = trend(scope, type.id)
  const moves = drivers(scope, type.id)
  const renew = renewalRise(scope, type.id)
  const ask = area && asking(area.id, type.id)
  const rel = latestRelease()
  const share = `/share?c=site${area ? `&area=${area.slug}` : ''}`
  const bizOnly = area?.use === 'Business'
  const types = PROPERTY_TYPES.filter((t) => t.kind === type.kind)

  const typeRows = (): RangeRow[] => types.map((t) => ({
    key: t.id, label: t.label, href: scopePath(scope, t.id), art: <Glyph id={t.id} size={26} thin={!cell(scope, t.id).figure} />, c: cell(scope, t.id), on: t === type,
  }))
  const byMedian = (rows: RangeRow[]) => rows.sort((a, b) => (b.c.figure?.median ?? -1) - (a.c.figure?.median ?? -1))
  const zoneRows = () => byMedian(ZONES.map((z) => ({ key: z.id, label: z.name, href: `/lagos/zone/${z.id}/${type.id}`, art: <ZoneDot zone={z} />, c: cell({ kind: 'zone', zone: z.id }, type.id) })))
  const areaRows = (id: string) => byMedian(AREAS.filter((a) => a.zone.id === id && (a.use !== 'Business' || type.kind === 'business'))
    .map((a) => ({ key: a.slug, label: a.name, href: `/lagos/${a.slug}/${type.id}`, art: <ZoneDot zone={a.zone} />, c: cell({ kind: 'area', area: a }, type.id) })))
  const near = area && nearest(area, AREAS.filter((a) => a.use !== 'Business' || type.kind === 'business'))
    .map((a) => ({ a, f: cell({ kind: 'area', area: a }, type.id).figure }))
    .sort((x, y) => (x.f?.median ?? Infinity) - (y.f?.median ?? Infinity) || TIER_ORDER.indexOf(x.a.tier!) - TIER_ORDER.indexOf(y.a.tier!))

  const f = c.figure
  const title = f ? `${naira(f.median)}: typical ${type.one} rent in ${name}` : `${type.label} rent in ${name}`
  return html({
    title: `${title} | Rentdex`,
    description: f ? `What tenants really pay for ${article(type)} ${type.one} in ${name}: median ${naira(f.median)} a year from ${f.n} anonymous answers, ${f.span}.`
      : `What does rent really cost in ${name} for ${article(type)} ${type.one}? Built from what tenants pay, not what landlords ask.`,
    path: scope.kind === 'lagos' && type.id === 'mini-flat' ? '/' : scopePath(scope, type.id),
    image: `/card${scopePath(scope, type.id)}.png`,
  }, 'src/client/public.ts', (
    <Site zone={zone} share={share}>
      <div class={zone ? 'hero' : 'hero band'} style={zone ? zoneStyle(zone) : undefined}>
        {zone ? (
          <Mosaic live cols={30} rows={17} seed={area?.id ?? 3} skip={[zone.colour]} base={zone.darkText ? 'ink' : 'paper'} density={(x, y) => (x < 0.3 ? x * 1.2 : 0.85) * (1 - y * 0.75)} />
        ) : <Mosaic live cols={134} rows={8} seed={3} density={() => 0.75} />}
        <div class="wrap">
          {zone ? (
            <nav aria-label="Breadcrumb"><a href={`/lagos/${type.id}`}>Lagos</a>{area && <> / <a href={`/lagos/zone/${zone.id}/${type.id}`}>{zone.name}</a></>} / <span aria-current="page">{name}</span></nav>
          ) : <span class="eyebrow">Lagos rent index · built from what tenants pay</span>}
          <div class="toggle" role="group" aria-label="Home or business">
            {!bizOnly && <a href={scopePath(scope, type.kind === 'home' ? type.id : 'mini-flat')} aria-current={type.kind === 'home' ? 'true' : undefined}>Home</a>}
            <a href={scopePath(scope, type.kind === 'business' ? type.id : 'shop')} aria-current={type.kind === 'business' ? 'true' : undefined}>Business</a>
          </div>
          <h1>
            What does rent really cost in <a class="pick" href="#explore" data-open="area">{name}<Icon name="down" weight={2.4} /></a> for {article(type)}{' '}
            <a class="pick" href={scope.kind === 'lagos' ? '#dlg-type' : '#types'} data-open="type">{type.one}<Icon name="down" weight={2.4} /></a>?
          </h1>
        </div>
      </div>
      <main class="wrap stack">
        <div class="lead-row">
          <AnswerCard scope={scope} type={type} c={c} q={q} ask={ask} share={share} />
          <section class="contribute on-ink" aria-label="Contribute">
            <Mosaic live cols={16} rows={6} seed={21} skip={['adire']} base="paper" density={(x, y) => x * y * 1.2} />
            <h2>Rent in {name}? Add yours in 2 minutes.</h2>
            <p>Anonymous. No name, no phone number.</p>
            <a class="btn danfo" href={share}>Share your rent<Icon name="arrow" size={18} /></a>
          </section>
        </div>
        {scope.kind !== 'area' && (
          <section class="sec">
            <header>
              <h2>{type.many[0].toUpperCase() + type.many.slice(1)} across {scope.kind === 'zone' ? name : 'Lagos’s 9 zones'}</h2>
              <p>Dot = median, line = middle half. Pick {scope.kind === 'zone' ? 'an area' : 'a zone'} to see more.</p>
            </header>
            <Ranges rows={scope.kind === 'zone' ? areaRows(scope.zone) : zoneRows()} />
          </section>
        )}
        {scope.kind !== 'lagos' && (
          <section class="sec" id="types">
            <header><h2>Every type of {type.kind === 'home' ? 'place' : 'business space'} in {name}</h2><p>Dot = median. Line = middle half of renters. Grey = fewer than {MIN_ANSWERS} answers, not published.</p></header>
            <Ranges rows={typeRows()} />
          </section>
        )}
        {(q.length >= 2 || moves.length > 0 || renew) && (
          <div class="pair">
            {q.length >= 2 && (
              <section class="sec">
                <header><h2>Over time</h2><p>Median rent by the quarter the rent started. The band is the middle half.</p></header>
                <div class="panel"><Trend q={q} label={`Median rent by quarter for ${type.many} in ${name}`} /></div>
              </section>
            )}
            {(moves.length > 0 || renew) && (
              <section class="sec">
                <header><h2>What moves rent here</h2><p>Compared with {type.many} in {name} without it. Other differences are not yet adjusted for.</p></header>
                <ul class="drivers">
                  {moves.map((m) => <li key={m.label}><span>{m.label}<small>{m.n} answers</small></span><b class="num">{pct(m.pct)}</b></li>)}
                  {renew && <li><span>Typical rise at renewal<small>{renew.n} answers</small></span><b class="num">{pct(renew.pct)}</b></li>}
                </ul>
              </section>
            )}
          </div>
        )}
        {near && (
          <section class="sec">
            <header><h2>Nearby areas</h2><p>Cheaper first.</p></header>
            <div class="near">
              {near.map(({ a, f: nf }) => (
                <a key={a.id} href={`/lagos/${a.slug}/${type.id}`}>
                  <span><TierBadge area={a} /><Icon name="next" size={18} /></span>
                  <strong>{a.name}</strong>
                  <span class="muted">{type.label} · {nf ? <><b class="num" style={{ color: 'var(--color-ink)' }}>{naira(nf.median)}</b> · {nf.n} answers</> : 'not enough answers yet'}</span>
                </a>
              ))}
            </div>
          </section>
        )}
        <Explore scope={scope} type={type} />
        <section class="sec">
          <header><h2>How we make these numbers</h2></header>
          <div class="how">
            <div><h3>{MIN_ANSWERS} answers minimum</h3><p>No figure is published for an area and type with fewer than {MIN_ANSWERS} valid answers.</p></div>
            <div><h3>Paid, not asked</h3><p>Every number comes from tenants telling us what they actually pay, checked for fraud and duplicates.</p></div>
            <div><h3>Private by design</h3><p>No names, phones or addresses. Exact locations never leave the phone.</p></div>
            <div><h3>Updated quarterly</h3><p>{rel ? `Last update: ${longDate(rel.at)}. Next: ${longDate(rel.next_date)}.` : 'The first figures come out at the end of the pilot.'}</p></div>
          </div>
          <a href="/method" style={{ fontWeight: 600 }}>Read the full method</a>
        </section>
      </main>
      <dialog id="dlg-area" data-kind={type.kind} data-type={type.id} aria-labelledby="dlg-area-h">
        <div class="dlg"><div><h2 id="dlg-area-h">Choose an area</h2><button type="button" class="close" aria-label="Close" data-close><Icon name="close" size={24} /></button></div><div data-picker /></div>
      </dialog>
      <dialog id="dlg-type" aria-labelledby="dlg-type-h">
        <div class="dlg">
          <div><h2 id="dlg-type-h">What kind of place?</h2><button type="button" class="close" aria-label="Close" data-close><Icon name="close" size={24} /></button></div>
          <ul class="type-links">{types.map((t) => <li key={t.id}><a href={scopePath(scope, t.id)} aria-current={t === type ? 'true' : undefined}><Glyph id={t.id} size={30} />{t.label}</a></li>)}</ul>
        </div>
      </dialog>
    </Site>
  ))
}
