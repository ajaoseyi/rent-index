<!-- Converted from the PRD PDF (2 Dec 2026). Tables were extracted automatically; check the PDF in docs/source/ if anything looks off. -->

# Rent Index — Design Brief 

Dec 2, 2026 · Samad 

### Summary 

We need two designs: a 3-minute anonymous rent form for mobile, and a public page where anyone can look up what rent actually costs in their part of Lagos. Both serve one product, a rent index built from what tenants really pay, not what landlords advertise. 

#### **Who uses them** 

|Surface|Main users|What they came to do|
|---|---|---|
|Rent form|Renters arriving from WhatsApp,<br>Instagram, X or a QR leaflet; field<br>agents doing door-to-door entry|Share their rent quickly and safely,<br>then see how it compares|
|Public index<br>page|Renters house-hunting or renewing,<br>journalists, landlords, lenders and<br>valuers|Find the typical rent for an area and<br>property type, and how it is<br>changing|

#### **Constraints that shape the design** 

- **Phone first.** Most users are on low-to-mid Android phones, often inside the WhatsApp or Instagram in-app browser, on slow or expensive data. Target under 200 KB for the first load. 

- **Anonymous.** No names, phone numbers, emails, exact addresses or free-text boxes anywhere. The design has to make that visible, not just true. 

- **Location.** Asked once through the browser after our own explanation; exact coordinates never leave the phone. A manual area picker is always available. 

- **Granular areas.** Lagos is split into 56 index areas in 9 zones, with named micro-areas underneath (Ikate, Omole Phase 1). People pick the names they use day to day. 

- **Thin data is normal.** Many area and property type combinations will have too few answers to publish. Empty and "not enough data yet" states are core screens, not edge cases. 

### Design principles 

1. **One question per screen on the form.** Big tap targets, one decision at a time, a progress bar always visible. It feels like a chat, not a government form. 
2. **Show the privacy, don't just state it.** A short promise at the start ("No name. No phone number. Your exact location never leaves your phone."), repeated at the location step. 

3. **Give before you take.** The "compare your rent" result is the reward, so tease it at the start: "See how your rent compares in 2 minutes." 

4. **Speak Lagos.** Local property words (self-contain, room and parlour, mini flat), naira with commas, area names as people say them. English first; Pidgin and Yoruba in Phase 2. 

5. **Public page: answer first, detail second.** The typical rent for my area and my type of place comes above the fold; charts and methods come after. 

6. **Always show how sure we are.** Every number carries its sample size and date range, and thin numbers are visibly marked. 

### Rent form: layout 

I recommend a one-question-per-screen form, like a chat, with a progress bar and the main button at the bottom. Below are the 4 screens that matter most; the numbers match the screen table further down. 

> _[Figure in the original PDF, see docs/source/PRD-and-design-brief.pdf]_

rent form wireframe · 4 of 11 screens 

The welcome screen sells the privacy promise, the location screen repeats it, and the result screen pays the user back for their 2 minutes. 
### Rent form: screen by screen 

The form has 6 required screens, an optional block of up to 3 screens the user can skip in one tap, and a result screen. Each screen has a single primary button pinned to the bottom, within thumb reach. 

|#|Screen|What's on it|Notes for design|
|---|---|---|---|
|1|Welcome|Headline ("How much rent do<br>you really pay?"), the 2-minute<br>promise, the privacy promise in<br>three short lines, consent tick<br>box, Start button|Consent must be ticked to start;<br>link to the full notice in plain<br>language|
|2|Home or<br>business|Three large cards: Home ·<br>Business · Both|Choice changes the property<br>types on screen 4|
|3|Location|Our explanation card, then two<br>buttons: Use my location<br>(primary) · Choose my area. Then<br>a confirmation: "Looks like you're<br>in Yaba. Right?"|Picker = one search box with<br>type-ahead across area names<br>and aliases ("Ikate", "Elegushi"),<br>plus browse by zone. Never<br>show a map pin or coordinates|
|4|Property<br>type|Grid of cards with simple line<br>icons. Home: single room, room<br>and parlour, self-contain, mini<br>flat, 2-bed, 3-bed, 4+ bed,<br>terrace, bungalow, duplex.<br>Business: shop, kiosk, office,<br>plaza unit, warehouse, workshop,<br>hall, co-working desk|2 columns on phone; "Other" last|
|5|Rent|Numeric keypad input with live<br>commas (₦1,800,000), the<br>amount read back in words,<br>period chips: per month · per<br>year · for 2 years · other|Gentle "Is this right?" warning<br>on unusual values; no hard red<br>errors unless impossible|
|6|When it<br>started|Month and year of the new<br>tenancy or last renewal; New or<br>Renewal toggle; if renewal,<br>optional previous rent|Default to the current year|
|7|Optional<br>intro|"Make your answer count more<br>(optional, about 1 minute)" with<br>Continue and Skip to results|Skip must be as visible as<br>Continue|
|#|Screen|What's on it|Notes for design|
|---|---|---|---|
|8|Power|Electricity band chips A · B · C · D<br>· E · Don't know · No public<br>supply; hours of light per day (6<br>ranges); prepaid meter yes / no /<br>shared|A small "What's my band?" tip<br>pointing to the electricity bill|
|9|Street|Access road (5 options),<br>flooding (4 options)|Small illustrations help people<br>pick quickly|
|10|Building|Water source, units in the<br>compound, building age, gated<br>or not; business only: size, floor,<br>faces main road|Keep to one screen; all chips, no<br>typing except size|
|11|Result|Their rent placed on a range bar<br>for their area and type ("You pay<br>less than 60% of renters like you<br>in Yaba"), area median, sample<br>size, Share on WhatsApp, receipt<br>code with a copy button|Variant when data is thin: "You're<br>one of the first 6 from Yaba.<br>Share to unlock your<br>comparison."|

**Field-agent mode.** The same screens, plus a slim top bar with the agent's name, today's count against target, and an offline or synced indicator. After the result, a "Next respondent" button returns to screen 1. 

### Public index page: layout 

I recommend a lookup-led page: pick an area and a type of place, get the answer straight away, then scroll for detail. The "Share your rent" prompt sits next to the answer, so readers become contributors. 
> _[Figure in the original PDF, see docs/source/PRD-and-design-brief.pdf]_

public area page wireframe · desktop 

A reader gets the typical rent from the top block alone. The by-type, trend and driver sections fill in as data grows, and the map comes last because it is the heaviest part of the page. 
### Public index page: sections 

The page is built around one lookup, "area + type of place", and every area gets its own shareable URL (for example `/lagos/yaba/mini-flat` ). The landing page is the same template showing Lagos as a whole. 

|Order|Section|Content|Component|
|---|---|---|---|
|1|Header|Logo · Explore areas · Method ·<br>Data for business ·**Share your**<br>**rent**(primary button, always<br>visible)|Sticky on scroll; collapses to a<br>menu on phone|
|2|Lookup|"What does rent really cost in<br>[area] for a [type]?" Area<br>search (same picker as the<br>form), property type selector,<br>Home / Business toggle|Sentence-style controls, not a<br>filter panel|
|3|Answer card|Median annual rent (large),<br>typical range (middle half of<br>renters), sample size, date<br>range, change since last<br>quarter, gap to asking rents<br>("18% below listed rents")|Thin data shows a "Not<br>enough answers yet" state<br>instead of a number|
|4|Contribute|"Rent in Yaba? Add yours in 2<br>minutes. Anonymous."|Opens the form with the area<br>already filled in|
|5|By property<br>type|Each type in this area as a dot<br>(median) with a range line<br>(middle half)|Horizontal range chart; types<br>with too few answers greyed<br>out|
|6|Over time|Median rent by quarter for the<br>selected area and type|Line chart; appears only with<br>2+ quarters of data|
|7|What moves<br>rent here|Premiums for Band A power, a<br>good road, no flooding, a gated<br>estate|Short list with ±% values; only<br>where samples allow|
|8|Nearby areas|Neighbouring and similar areas<br>with their medians, cheaper<br>ones first|Cards linking to those area<br>pages|
|Order|Section|Content|Component|
|---|---|---|---|
|9|Explore Lagos|Map of the 56 index areas<br>shaded by price tier; on phone,<br>a list grouped by zone and<br>sorted by rent|Simplified SVG polygons,<br>loaded only when scrolled<br>into view|
|10|Method and<br>trust|How the numbers are made,<br>the 10-answer minimum, last<br>update date, privacy promise|Plain-language summary, link<br>to the full method|
|11|Footer|Privacy notice, data requests,<br>contact, licensing for<br>businesses|—|

On phone the order stays the same, so the answer and the contribute prompt are both on the first screen. 

### States, edge cases and accessibility 

Every screen below needs a designed state, not just the happy path. 

#### **Form** 

- Location: permission denied, location too inaccurate, area not found, and "that's not my area" after detection. All lead to the picker without an error tone. 

- Rent: unusual amount warning, impossible amount block, wrong period (₦150,000 marked per year for a 3-bed). 

- Connection: offline or failed submit keeps the answer on the phone and retries; fieldagent mode shows a queue count. 

- Duplicate: a gentle "You've already shared your rent this month" with a link to the public page. 

Result: enough data, thin data, and "first from your area". 

#### **Public page** 

- Area with no published figures yet: show the zone figure instead, clearly labelled, plus the contribute prompt. 

- Property type greyed out for thin data; trend chart hidden until there are 2 quarters. Search with no match: suggest the closest names and "browse by zone". 

- Loading on slow data: skeleton cards, never a blank page. 

#### **Accessibility (WCAG 2.2 AA)** 

Tap targets at least 44 × 44 px; body text at least 16 px; contrast at least 4.5:1. 
- Every chart has a text equivalent (the answer card already states the key number). Colour never carries meaning alone: tiers and thin-data flags also use labels. 

- Form works with a screen reader and without location access. 

### Visual direction, deliverables and open questions 

**Direction.** Trustworthy and local, not corporate or government-like. Think a clean data publication with warmth: plenty of white space, one confident accent colour, large figures, simple line icons for property types, and light illustrations on the street and power screens. Use system fonts or a single variable web font to stay under the page weight budget. 

#### **Deliverables** 

- Mobile form: all 11 screens, plus the states listed above 

- Field-agent variant of the form header and queue 

- Public page: mobile and desktop, landing (Lagos) and area page 

- Components: area picker, property type cards, rent input, range bar, answer card, thin-data state 

- Share card image for WhatsApp and social ("Median rent for a mini flat in Yaba") QR leaflet for door-to-door work 

#### **Open questions** 

- Product name, logo and accent colour 

- Should the result screen show exact percentiles or broad bands ("about average", "higher than most")? 

- Map on the public page at launch, or the zone list first and the map in Phase 2? Pidgin and Yoruba: design for longer strings now? 
