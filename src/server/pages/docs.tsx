import { AREAS, ZONES, areaBySlug } from '../../shared/areas.ts'
import { MIN_ANSWERS, MONTHS, OPTIONS, PROPERTY_TYPES, RELIABLE_ANSWERS, typeById, type OptionKey } from '../../shared/options.ts'
import type { ResultPayload } from '../../shared/submission.ts'
import { naira } from '../../shared/money.ts'
import { config } from '../config.ts'
import { Site, html } from './layout.tsx'
import type { ComponentChildren } from 'preact'

const CSS = 'src/client/public.ts'
const doc = (title: string, path: string, body: ComponentChildren, noindex = false) =>
  html({ title: `${title} | Rentdex`, path, noindex }, CSS, <Site><main class="wrap doc" id="main"><h1>{title}</h1>{body}</main></Site>)
const Email = () => <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>

export const privacyPage = () => doc('Privacy notice', '/privacy', (
  <>
    <p>Short version: we collect what you pay and roughly where, never who you are.</p>
    <h2>What we collect</h2>
    <ul>
      <li>Home or business, type of place, your rent, how often you pay it and when it started.</li>
      <li>Your area. If you use your phone’s location, your phone turns it into a tile of about 1 km² and an area name, then discards the exact spot. Only the tile and the area are sent.</li>
      <li>Optional answers about power, road, flooding, water and the building.</li>
      <li>A random token your phone makes up, so we can spot repeat answers. We store a scrambled copy and drop it after 30 days.</li>
      <li>How long the form took, and which link you came from, such as “WhatsApp”.</li>
      <li>If a field agent helped you, that agent’s ID.</li>
    </ul>
    <h2>What we never collect</h2>
    <p>Your name, phone number, email, street, house number, landlord’s name, photos or exact location. The form has no boxes to type them in.</p>
    <h2>Why</h2>
    <p>To publish what rent really costs in Lagos. We rely on your consent, which you give by ticking the box before you start.</p>
    <h2>Who sees it</h2>
    <p>Our team sees single answers to check for fraud. The public only sees figures built from at least {MIN_ANSWERS} answers. Businesses that license data get totals, or at the finest the 1 km² tile, and their contract bans trying to identify anyone. We are not the tax office, the government or your landlord, and we don’t sell lists of people. We don’t have any.</p>
    <h2>How long we keep it</h2>
    <p>As long as the index needs it, or until you ask us to delete it. Internet addresses are held in memory for up to an hour to stop abuse and are never saved to our database. Any server logs that include them are deleted within 7 days.</p>
    <h2>Cookies and tracking</h2>
    <p>No ads, no tracking, no analytics companies. Your phone’s own storage keeps your unfinished or unsent answer, the random token, and the date you last shared.{config.turnstileSecret && ' When you send an answer, Cloudflare Turnstile checks that you are a person and not a bot.'}</p>
    <h2>Your rights</h2>
    <p>Under the Nigeria Data Protection Act 2023 you can ask to see, correct or delete your data, withdraw consent, or complain to the Nigeria Data Protection Commission. Because we don’t know who you are, your <a href="/data-requests">receipt code</a> is how we find your answer.</p>
    <h2>Contact</h2>
    <p><Email /></p>
  </>
))

export const methodPage = () => doc('How we make these numbers', '/method', (
  <>
    <p class="muted">Method version {config.methodVersion}. Changes are announced here before they are applied.</p>
    <h2>What goes in</h2>
    <p>Answers from tenants, online and door to door. Every rent is turned into a yearly figure: monthly × 12, a 2-year payment ÷ 2. Rents are dated by when the tenancy started or was last renewed, not when the form was filled in.</p>
    <h2>What we check</h2>
    <ul>
      <li>Amounts outside a believable range for the type and area.</li>
      <li>Repeat answers, identical answers from the same place, and sudden bursts from one area or link.</li>
      <li>Rents more than 3 times, or under a third of, the area median for that type.</li>
      <li>Forms finished too fast to be real.</li>
    </ul>
    <p>Anything flagged waits for a person to review it and doesn’t count until approved.</p>
    <h2>What comes out</h2>
    <ul>
      <li><b>Median</b>: half pay less, half pay more. <b>Middle half</b>: from the 25th to the 75th percentile. Figures are rounded.</li>
      <li>Headline figures use rents that started in the last {config.windowMonths} months. Quarterly figures use rents that started in that quarter.</li>
      <li>Homes and business spaces are always separate. Places used for both are counted under the type the tenant picked.</li>
      <li>If online and door-to-door medians for the same area and type differ by more than 25%, door-to-door answers count three times as much until we know why.</li>
      <li>“Below listed rents” compares our median with the listing median for the same area and type, with its source and date.</li>
    </ul>
    <h2>When we publish</h2>
    <p>Never with fewer than {MIN_ANSWERS} valid answers. From {RELIABLE_ANSWERS} answers a figure is labelled reliable. Areas with too few answers show their zone’s figure, clearly labelled. The public pages change only at each update, so a figure can’t be traced to one new answer.</p>
    <h2>What to be careful about</h2>
    <p>People choose to answer, so some groups are over-represented. Zone and Lagos figures reflect where answers came from. “What moves rent here” compares groups directly and doesn’t yet adjust for other differences. Area boundaries are provisional during the pilot.</p>
  </>
))

export const businessPage = () => doc('Data for business', '/business', (
  <>
    <p>Rentdex licenses detailed data on rents actually paid in Lagos, by area and property type, for lenders, valuers, developers, rent-finance companies and researchers.</p>
    <ul>
      <li>Medians, ranges and sample sizes by area, type and quarter, as a file export.</li>
      <li>The gap between asking and paid rents.</li>
      <li>Power, road and flooding signals.</li>
    </ul>
    <p>Nothing finer than a tile of about 1 km² is ever shared, and contracts ban re-identification. We’re looking for pilot partners: <Email /></p>
  </>
))
export const contactPage = () => doc('Contact', '/contact', <p>Questions, corrections, press or complaints: <Email /></p>)
export const notFoundPage = () => doc('We can’t find that page', '/404', <p><a href="/">See rents across Lagos</a> or <a href="/share">share yours</a>.</p>, true)

export const dataRequestPage = (state?: 'deleted' | 'missing' | 'limited') => doc('Data requests', '/data-requests', (
  <>
    {state === 'deleted' && <p role="status" class="note note-calm"><span><b>Deleted.</b> Your answer is gone from our database and won’t be in any future figure.</span></p>}
    {state === 'missing' && <p role="alert" class="note note-warn"><span>We can’t find an answer with that code. Check it and try again. If it’s still on your phone waiting to send, it hasn’t reached us yet.</span></p>}
    {state === 'limited' && <p role="alert" class="note note-warn"><span>Too many tries. Please wait an hour.</span></p>}
    <p>Enter the receipt code you got after sharing your rent. We delete that answer straight away, and it can’t be undone.</p>
    <form method="post" action="/data-requests">
      <label>Receipt code<input name="receipt" required maxLength={12} autocomplete="off" autocapitalize="characters" placeholder="K7QP-42MN" /></label>
      <button class="btn">Delete my answer</button>
    </form>
    <p>Lost your code? We have no name or number to look you up by, so we can’t tell which answer is yours. For anything else: <Email /></p>
  </>
))

// ── Form without JavaScript (Opera Mini, very old phones) ───────────────────
const LABELS: [OptionKey, string][] = [['band', 'Electricity band'], ['hours', 'Hours of light on a typical day'], ['road', 'Access road'], ['flooding', 'Flooding']]
export function basicForm(v: Record<string, string>, error?: string) {
  const year = new Date().getFullYear()
  const opts = (list: readonly (readonly [string | number, string | number])[], name: string, blank = 'Choose') => (
    <select name={name} required={blank === 'Choose'}>
      <option value="">{blank}</option>
      {list.map(([id, text]) => <option key={id} value={id} selected={v[name] === String(id)}>{text}</option>)}
    </select>
  )
  const preset = areaBySlug(v.area ?? '')
  return doc('How much rent do you really pay?', '/share/basic', (
    <>
      <p>2 minutes. No name. No phone number. No address.</p>
      {error && <p role="alert" class="note note-warn"><span>{error}</span></p>}
      <form method="post" action="/share/basic">
        <input type="hidden" name="t0" value={v.t0 ?? String(Date.now())} />
        <input type="hidden" name="c" value={v.c ?? ''} />
        <label>Home or business?{opts([['home', 'Home'], ['business', 'Business'], ['both', 'Both']], 'use')}</label>
        <label>Your area
          <select name="areaId" required>
            <option value="">Choose</option>
            {ZONES.map((z) => <optgroup key={z.id} label={z.name}>{AREAS.filter((a) => a.zone === z).map((a) => <option key={a.id} value={a.id} selected={v.areaId ? v.areaId === String(a.id) : preset === a}>{a.name}</option>)}</optgroup>)}
          </select>
        </label>
        <label>Type of place
          <select name="type" required>
            <option value="">Choose</option>
            {(['home', 'business'] as const).map((k) => <optgroup key={k} label={k === 'home' ? 'Home' : 'Business'}>{PROPERTY_TYPES.filter((t) => t.kind === k).map((t) => <option key={t.id} value={t.id} selected={v.type === t.id}>{t.label}</option>)}</optgroup>)}
          </select>
        </label>
        <label>Rent in naira<input name="amount" inputMode="numeric" required maxLength={15} value={v.amount ?? ''} placeholder="1800000" /></label>
        <label>Paid{opts([['month', 'Per month'], ['year', 'Per year'], ['2', 'For 2 years'], ['3', 'For 3 years'], ['4', 'For 4 years'], ['5', 'For 5 years']], 'per')}</label>
        <label>Month this rent started{opts(MONTHS.map((m, i) => [i + 1, m] as const), 'startMonth')}</label>
        <label>Year this rent started{opts(Array.from({ length: 40 }, (_, i) => [year - i, year - i] as const), 'startYear')}</label>
        {LABELS.map(([k, label]) => <label key={k}><span>{label} <span class="muted" style={{ fontWeight: 400 }}>(optional)</span></span>{opts(OPTIONS[k], k, 'Skip')}</label>)}
        <label class="row"><input type="checkbox" name="consent" value="1" required /><span>I agree to share my rent anonymously. <a href="/privacy">Read the plain-language notice</a></span></label>
        <div style={{ position: 'absolute', left: '-9999px' }} aria-hidden="true"><input name="website" tabIndex={-1} autocomplete="off" /></div>
        <button class="btn">See my result</button>
      </form>
    </>
  ), true)
}

export function basicResult(r: ResultPayload, receipt: string, areaId: number, type: string) {
  const area = AREAS.find((a) => a.id === areaId)!
  const t = typeById(type)!
  const c = r.comparison
  const less = c && c.payLessThan >= c.payMoreThan
  return doc(
    c ? `You pay ${less ? 'less' : 'more'} than ${less ? c.payLessThan : c.payMoreThan}% of people like you in ${area.short}` : r.n <= 1 ? `You’re the first from ${area.short}. Thank you.` : `You’re one of the first ${r.n} from ${area.short}`,
    '/share/basic', (
      <>
        {c ? <p>Median for a {t.one}: <b>{naira(c.median)}</b> a year. {r.n} answers, {c.span}.</p> : <p>We show a comparison once {MIN_ANSWERS} people like you have shared.</p>}
        {!c && r.zone && <p>The typical {t.one} across {area.zone.name} is <b>{naira(r.zone.median)}</b> a year. {r.zone.n} answers, {r.zone.span}.</p>}
        <p>Receipt code: <b style={{ fontSize: '22px' }}>{receipt}</b><br />Write it down. Use it to <a href="/data-requests">ask us to delete your answer</a> at any time.</p>
        <a class="btn" href={`/lagos/${area.slug}/${t.id}`}>See rents in {area.short}</a>
      </>
    ), true)
}
