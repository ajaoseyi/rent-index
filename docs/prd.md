<!-- Converted from the PRD PDF (2 Dec 2026). Tables were extracted automatically; check the PDF in docs/source/ if anything looks off. -->

# Rent Price Index Platform — PRD 

Dec 2, 2026 · Samad 

### Overview 

We will build a crowdsourced index of the rents Nigerians actually pay for homes and business spaces, starting with a Lagos pilot. Existing sources, such as the Nigeria <u>Property Centre Rent Index, are built from listings, so they track asking rents, not agreed</u> rents. 

**Problem.** Lenders, valuers, developers, rent-finance fintechs and tenants have no public, consistent source of transacted rents. Listing data is inflated by stale and duplicate adverts and ignores negotiated discounts, multi-year upfront payment and add-on fees. 

**Product.** A mobile-first web form, shared on social media and used by field agents door to door, collects anonymous rent submissions. Each submission records the rent paid, the property type, whether it is a home or a business space, and optional quality signals: electricity band, access road condition and flooding. Location is captured through the browser's geolocation after the respondent grants permission, then coarsened before storage. A public site publishes area-level rent figures; detailed data is licensed to paying customers. 

**Hook for respondents.** After submitting, people see how their rent compares with their area's median. 

### Goals, non-goals and success metrics 

The pilot succeeds if it shows a measurable, consistent gap between asking and actual rents in at least five Lagos neighbourhoods, with data good enough that a paying customer will use it. 

#### **Goals** 

- Collect actual rents paid, by area, property type and use (home or business). 

- Capture quality signals that explain price: electricity band, access road, flooding. Stay compliant with the NDPA 2023 and GAID 2025 by collecting as little personal data as possible. 

- Publish a credible, regularly updated rent index and a clear methodology. Validate demand from at least one paying data customer. 

#### **Non-goals (MVP)** 

Sale prices or land values. 
Property listings, matching tenants with landlords, or any marketplace features. Accounts or logins for respondents. 

Coverage outside Lagos. 

#### **Success metrics (pilot)** 

|Metric|Target|
|---|---|
|Valid submissions|1,500 in 12 weeks|
|Neighbourhoods with 30+ valid submissions|5 or more|
|Share of submissions flagged as fraud or junk|Under 15%|
|Form completion rate (started to submitted)|60% or more|
|Median time to complete|Under 3 minutes|
|Geolocation permission granted|50% or more|
|Potential customers interviewed / signing a paid<br>pilot|10 / 1|

Targets are starting assumptions to revisit after week 4. 

### Users and personas 

The platform has three user groups: people who give rent data, field agents who collect it, and organisations that use the results. 

|User|Who|What they need|
|---|---|---|
|Online respondent|Renters reached through<br>WhatsApp, X, Instagram,<br>Facebook and TikTok; mostly<br>young and urban|A form that takes under 3<br>minutes, works on a cheap<br>Android phone on slow data,<br>and feels safe; a reason to finish<br>(see how their rent compares)|
|Door-to-door|Renters in older or lower-income|Trust that the agent is|
|respondent|areas the online form misses|legitimate and not from the tax<br>office or the landlord; the option<br>to fill the form themselves via<br>QR code|
|Business-space|Shop, office, warehouse and kiosk|Business-specific fields: space|
|respondent|tenants|type, floor area, service charge|
|User|Who|What they need|
|---|---|---|
|Field agent|Paid enumerators covering<br>assigned neighbourhoods|Assisted-entry mode, offline<br>capture, a daily quota view, ID<br>and a script|
|Admin / data<br>analyst|Internal team|A review queue for flagged<br>submissions, area coverage<br>dashboards, CSV export|
|Public reader|Tenants, journalists, landlords|Free area-level medians and<br>trends on a public site|
|Data customer|Banks, mortgage lenders, valuers,<br>developers, REITs, rent-finance<br>fintechs, government agencies|Detailed, quality-adjusted data<br>by area and property type, via<br>dashboard, file export or API,<br>with documented methodology|

### Scope 

The MVP is a 12-week Lagos pilot covering both homes and business spaces. Everything after that depends on what the pilot shows. 

|Phase|Scope|
|---|---|
|MVP pilot (weeks 0–12)|Anonymous web form (English), geolocation with<br>consent and a manual area fallback, home and<br>business paths, optional electricity / road / flooding<br>fields, field-agent mode with offline capture, fraud<br>checks, admin review queue, "compare your rent"<br>result screen, internal dashboard, first public<br>report|
|Phase 2|Public site with quarterly area index, Pidgin and<br>Yoruba versions of the form, data-customer<br>dashboard and CSV export, Abuja and Ogun<br>coverage|
|Phase 3|API for customers, quality-adjusted index, Port<br>Harcourt, Ibadan, Enugu, Kano; partnerships for<br>data from property managers and rent-finance<br>fintechs|
### Data collection: the questionnaire 

The form has 6 required questions and up to 10 optional ones. The first question, home or business, decides which property types and fields appear. No question asks for a name, phone number, email, exact address, house number or landlord's name, and there are no free-text boxes, so respondents cannot type identifying details by accident. 

#### **Required** 

|#|Field|Applies<br>to|Options / format|
|---|---|---|---|
|1|Use|All|Home · Business · Both (live and trade in the<br>same space)|
|2|Location|All|Browser geolocation with consent, or pick<br>state → LGA → neighbourhood from a list (see<br>Location capture)|
|3|Property type (home)|Home|Single room · Room and parlour · Self-contain ·<br>Mini flat (1-bed) · 2-bed flat · 3-bed flat · 4+<br>bed flat · Terrace / semi-detached · Bungalow ·<br>Duplex · Other|
|3|Property type<br>(business)|Business|Shop · Kiosk / container · Office space · Plaza<br>unit · Warehouse · Workshop · Event / hall · Co-<br>working desk · Other|
|4|Rent amount|All|Naira, whole numbers; validated against<br>plausible ranges for the property type|
|5|Rent period|All|Per month · Per year · For 2 years · Other<br>number of years|
|6|When this rent started|All|Month and year of the new tenancy or last<br>renewal|

#### **Optional: quality signals** 

|Field|Options|
|---|---|
|Electricity band|Band A · B · C · D · E · Don't know · No public supply|
|Hours of light on a typical day|0–4 · 5–8 · 9–12 · 13–16 · 17–20 · 21–24|
|Prepaid meter|Yes · No (estimated billing) · Shared meter · Don't<br>know|
|Field|Options|
|---|---|
|Access road|Tarred, good condition · Tarred, bad (potholes) ·<br>Untarred, motorable all year · Untarred, hard to<br>pass in rainy season · Footpath only|
|Flooding|Never · Street floods in heavy rain · Street floods<br>every rainy season · Water enters the property|
|**ptional: price context**<br>Field|Options|
|New tenancy or renewal|New · Renewal; if renewal, previous rent amount|
|Water source|Public mains · Borehole · Well · Buy water|
|Building|Number of units in the compound (1, 2–4, 5–10,<br>10+); new build (under 5 years) or older; gated<br>estate or not|
|Business only|Floor area in m² or size band; ground floor or upper<br>floor; facing the main road or not|

#### **Optional: price context** 

**On electricity bands.** NERC classifies supply in five bands, A to E: A promises at least 20 hours a day, B 16, C 12, D 8 and E 4. The form offers all five, plus "Don't know". It also asks for actual hours of supply, because many customers report getting far less than their band promises, and actual supply probably matters more to rent than the band itself. 

### Location capture 

The browser's exact coordinates never leave the respondent's phone. The form turns them into a grid cell of roughly 0.5–1 km² on the device, and only that cell and the neighbourhood name are sent to the server. 

**Why.** Exact coordinates submitted from someone's home pinpoint where they live. Paired with rent and building details, that can identify a person. Coarsening on the device keeps the precise location out of our systems entirely, which is the strongest privacy position available. 

#### **Flow** 

1. Before the browser's permission prompt, show our own short explanation: "We'll use your location once to find your neighbourhood. Your exact location is not sent or stored." Buttons: Use my location · Choose my area instead. 
2. If they tap Use my location, call the browser Geolocation API ( `getCurrentPosition` , one reading only, no tracking). The browser shows its own permission prompt. The site must be served over HTTPS. 

3. On the device, convert the coordinates to a grid cell (for example an H3 cell at resolution 8) and look up the neighbourhood and LGA from a bundled boundary file. Discard the raw coordinates immediately. 

4. Show the result for confirmation: "Looks like you're in Yaba, Lagos Mainland. Is that right?" Yes · Change area. 

5. If permission is denied, accuracy is worse than 1 km, or the lookup fails, fall back to the manual picker: state → LGA → neighbourhood or estate. 

**Field agents.** The agent's phone is at the respondent's door, so the same coarsening applies. Agent-mode submissions also record the agent ID and whether location came from GPS or the picker, for quality checks. 

**What is stored:** grid cell ID, neighbourhood, LGA, state, location method (GPS or manual). **Never stored:** latitude, longitude, street, house number. 

### Area framework: when to group, when to split 

Collect at the finest level, publish at the coarsest level that has enough data. Lagos starts with about 55 index areas in 9 zones, listed in Lagos areas . Because every submission keeps its grid cell and micro-area, area boundaries can be redrawn later without collecting again. 

**Why not LGAs.** Lagos has 20 LGAs and 37 LCDAs, but they cut across rental markets. EtiOsa alone runs from Victoria Island to Ajah, where a 2-bed averaged ₦12.5m and ₦3.2m respectively in 2025. Surulere and Mushin sit side by side, yet 1-bed rents averaged ₦1.5m vs ₦735,000 (Edala, via Guardian). 

#### **Hierarchy** 

|Level|What it is|Lagos count|Used for|
|---|---|---|---|
|Zone|A corridor of similar markets,<br>such as Lekki inner or Alimosho|9|Headline index; fallback<br>when an area is thin|
|Index|A cluster of neighbourhoods|About 55 at|Main published unit|
|area|that behave as one market|launch||
|Micro-|A named estate or locality|Open-ended|Stored on every submission;|
|area|people actually say: Ikate,<br>Omole Phase 1, Ogombo||published only once it meets<br>the threshold|
|Level|What it is|Lagos count|Used for|
|---|---|---|---|
|Grid cell|H3 resolution 8 cell from|Thousands|Location capture and fraud|
||geolocation||checks; never published|

#### **Split two places into separate areas when any of these holds** 

1. **Hard barrier.** A lagoon, creek, canal, expressway or rail line with few crossings separates them. 

2. **Different housing stock.** A planned or gated estate (Magodo, Omole, Festac, VGC, Ikeja GRA) is its own area, apart from the open neighbourhood around it. 

3. **Price gap.** Medians for the same property type differ by more than 25% in existing data. 

4. **Flood regime.** Tidal-lock and riverine flood pockets split from higher ground nearby. Examples: Chisco, Elf and Jakande on the Lekki side, where drains can't empty at high tide, and Isheri North and Mile 12, which flood when the Oyan Dam releases water (Pulse). 

5. **Power.** Different distribution company, or a clear band difference (mostly Band A streets vs mostly Band D/E). 

6. **Business hubs.** Big markets and trading districts (Computer Village, Alaba, Trade Fair, Balogun, Idumota) are business-only areas, never merged with homes nearby. 

**Merge them when all of these hold:** they are adjacent, on the same corridor, with the same kind of housing, and medians are within 15%. Thin areas also merge automatically: an area with fewer than 10 valid submissions in a quarter rolls up into its zone for that quarter. 

#### **Letting the data decide (after the pilot)** 

- Split an area when two parts each have 30+ valid submissions and their medians differ by more than 20% for two quarters in a row. 

- Merge two areas back when the gap stays under 10% for two quarters. 

- Every boundary change gets a version number, and past figures are recalculated on the new boundaries so the series stays comparable. 

**For the form.** The area picker shows the names people use, with aliases: "Ikate", "Elegushi" and "Ikate-Elegushi" all map to one micro-area. Each micro-area belongs to exactly one index area, and each index area to exactly one zone. Boundaries live in a versioned GeoJSON file. 
### Privacy and NDPA compliance 

The NDPR no longer applies. The GAID was issued in March 2025 and took effect on 19 <u>September 2025, and the NDPR and its 2020 Implementation Framework ceased to apply.</u> This product is designed against the **Nigeria Data Protection Act 2023 and the GAID 2025** . 

**Design stance.** Collect so little that each submission cannot reasonably identify anyone. Still treat everything as personal data: device signals, coarse location and building details combined could identify a person in a small compound. 

#### **Requirements** 

- **Data minimisation.** No names, phone numbers, emails, exact addresses, photos or free text. Exact coordinates are discarded on the device (see Location capture). 

- **Consent and notice.** A plain-language notice before the first question: what we collect, why, how long we keep it, who sees it, and how to contact us. A consent tick box is required to start. Withdrawal: each submission gets a random receipt code the respondent can use to ask for deletion. 

- **No tracking.** No advertising pixels or third-party analytics on the form. Only strictly necessary cookies, so no cookie banner is needed. If analytics are added later, use a privacy-first, cookie-free tool or ask for consent. 

- **Network data.** IP addresses are used only in memory for rate limiting and never written to the database. Server logs keep IPs for at most 7 days, then delete them. 

- **Publication threshold.** Never publish a figure for an area and property type with fewer than 10 valid submissions. Raw submissions are never published. 

- **Customer data.** Licensed datasets are aggregated or include only grid cell, never anything finer. The contract bans attempts to re-identify respondents. 

- **Security.** Encryption in transit and at rest, role-based admin access, audit log of admin actions, data hosted in a region chosen with cross-border transfer rules in mind. 

- **Governance.** Appoint a Data Protection Officer (an outsourced DPO is fine at first). Run a Data Privacy Impact Assessment before launch, using the GAID template. Assess whether the company must register with the NDPC as a data controller of major importance, and plan for compliance audit returns as volume grows. 

- **Field agents.** Agents are trained on consent, never photograph homes or people, and never write down addresses. 

This section is a product design brief, not legal advice. Have a Nigerian data protection lawyer or licensed DPCO review it and the DPIA before launch. 
### Data quality and anti-fraud 

Without identities, quality comes from layered checks, plus the door-to-door sample as a trusted benchmark. Each submission gets a quality score, and only submissions above the threshold count toward the index. 

|Layer|Check|Action|
|---|---|---|
|At entry|Rent outside plausible range for type<br>and period (for example a single<br>room at₦50M a year)|Ask "Is this right?" with the figure<br>read back as words; hard-block<br>impossible values|
|At entry|Completed in under 30 seconds|Lower the quality score|
|At entry|Bot protection: invisible challenge<br>(for example Cloudflare Turnstile),<br>honeypot field|Block|
|Duplicates|Repeat submissions from the same<br>device, using a random token kept in<br>local storage, plus in-memory IP rate<br>limits|Allow one per device per 30 days;<br>flag extras|
|Duplicates|Identical answers from the same grid<br>cell within a short window|Flag for review|
|Statistical|Rent more than 3× or less than ⅓ of<br>the cell's median for that type, once<br>10+ submissions exist|Flag for review|
|Statistical|Burst of submissions from one area<br>or one referral link|Hold the batch for review|
|Benchmark|Online median differs from the door-<br>to-door median for the same area<br>and type by more than 25%|Investigate; weight toward door-to-<br>door until resolved|
|Field<br>agents|Agent submissions spot-checked by<br>supervisors (5% revisited); outlier<br>agents audited|Retrain or remove agent; drop their<br>bad data|

**Representativeness.** Online responses skew toward young, connected renters. Door-todoor effort targets the housing types and areas the online form under-covers. The index weights submissions by property type so one over-represented group doesn't dominate. **Incentives.** The main reward is the "compare your rent" result. Airtime rewards go only to the door-to-door sample, where agents can verify the respondent is real. 
### Index methodology and publication rules 

The pilot publishes medians; a quality-adjusted index follows once there is enough data. Homes and business spaces are always reported separately. 

**Normalising rent.** Every submission is converted to an annual rent: monthly × 12, a 2-year payment ÷ 2. A second figure, the effective annual cost, adds one-off fees spread over the tenancy length. Rents are dated by when the tenancy started or renewed, not by when the form was filled. 

#### **MVP outputs** 

- Median annual rent with the interquartile range (25th–75th percentile), by neighbourhood × property type × use. 

- Asking-vs-actual gap: our median compared with the Nigeria Property Centre listing median for the same area and type. 

- Renewal increase: median percentage rise at renewal, where respondents gave a previous rent. 

- Price premiums for quality signals, for example the median rent difference between Band A and Band C, or between flooding and non-flooding streets, once samples allow. 

#### **Phase 2+: the index** 

- Quarterly index, base period = first full quarter of data (index = 100). 

- Hedonic regression on property type, area, electricity, road, flooding, building age and other features, so the index tracks price change, not changes in the mix of submissions. 

Seasonally adjusted once two years of data exist. 

#### **Publication rules** 

- At least 10 valid submissions for any published cell; at least 30 for a figure labelled reliable. 

Each figure shows its sample size and date range. 

- The methodology is public and versioned, and any change is announced before it is applied. 

### Functional requirements and user flows 

A respondent goes from link to result in under 3 minutes, with only two branches: whether they share location, and whether the space is a home or a business. 
> _[Figure in the original PDF, see docs/source/PRD-and-design-brief.pdf]_

respondent flow · 2 decisions 

Exact coordinates are discarded on the phone at the "Area found" step; the home-orbusiness answer decides which property types and fields follow. 

|ID|Requirement|Priority|
|---|---|---|
|F1|Landing screen with one-line purpose, privacy<br>notice and consent tick box|Must|
|F2|Use question (home / business / both) routes to<br>the matching property types and fields|Must|
|F3|Location via geolocation with pre-prompt, on-<br>device coarsening and confirmation; manual picker<br>fallback|Must|
|F4|Required fields, then a skippable optional section<br>with a progress indicator|Must|
|F5|Rent entry with live formatting (₦1,800,000) and<br>plausibility check|Must|
|F6|Result screen: their rent vs the area median for<br>their type, or "we need more answers from your<br>area" plus a share button|Must|
|ID|Requirement|Priority|
|---|---|---|
|F7|Receipt code shown after submission, for deletion<br>requests|Must|
|F8|Referral links with campaign tags (no personal<br>data) to track which channels work|Must|
|F9|Field-agent mode: agent sign-in, assisted entry,<br>offline queue that syncs later, daily quota view|Must|
|F10|QR code leaflets that open the form for self-<br>completion|Must|
|F11|Admin: review queue for flagged submissions,<br>approve / reject, coverage map by neighbourhood,<br>CSV export of clean data|Must|
|F12|Deletion request handling by receipt code|Must|
|F13|Internal dashboard: submissions per day, per area,<br>per channel; quality-flag rates|Should|
|F14|Public results page with area medians, sample<br>sizes and methodology|Should (MVP end)|
|F15|Pidgin and Yoruba versions|Could (Phase 2)|
|F16|Customer dashboard and API|Won't (Phase 2–3)|

### Non-functional requirements 

The form must work well on a low-end Android phone on a slow, expensive mobile connection. 

|Area|Requirement|
|---|---|
|Performance|First load under 200 KB and interactive in under 3<br>seconds on 3G; neighbourhood boundary file<br>loaded only when geolocation is used|
|Compatibility|Chrome for Android, Opera Mini and the<br>WhatsApp, Instagram and Facebook in-app<br>browsers; works without an app install|
|Area|Requirement|
|---|---|
|Offline|Field-agent mode stores submissions on the<br>device and syncs when online; no data lost if the<br>connection drops|
|Accessibility|WCAG 2.2 AA: large tap targets, readable contrast,<br>labels for screen readers|
|Security|HTTPS only; encryption at rest; admin accounts<br>with two-factor sign-in; audit log of admin actions|
|Availability|99.5% uptime during the pilot; graceful message if<br>the backend is down, with the answer kept on the<br>device|
|Retention|Raw submissions kept as long as needed for the<br>index; deletion within 30 days of a valid request;<br>server logs deleted after 7 days|
|Cost|Hosting under an agreed monthly cap; no paid map<br>API calls from respondents' phones|

### Risks, open questions and milestones 

The biggest risks are fake data and finding paying customers, not the technology. 

|Risk|Mitigation|
|---|---|
|Fake or manipulated submissions (agents,<br>landlords, trolls)|Layered checks, door-to-door benchmark,<br>publication thresholds|
|Low response in the areas that matter|Targeted door-to-door work; local<br>influencers and residents' associations|
|Distrust ("is this the tax office?")|Clear privacy messaging, no personal<br>questions, agent ID and leaflets|
|Geolocation refused or inaccurate|Manual picker always available; confirm the<br>detected area|
|No paying customers|Interview 10 potential buyers during the<br>pilot, not after|
|A bigger player copies the idea|Lead on actual-rent data and methodology;<br>build data partnerships early|
|Risk|Mitigation|
|---|---|
|Regulatory change or a complaint to the|DPIA, DPO, minimal data, quick deletion|
|NDPC|process|

#### **Open questions** 

~~Which 5–8 Lagos neighbourhoods make up the pilot?~~ 

- ~~Grid cell size: is H3 resolution 8 (about 0.7 km²) coarse enough in dense areas, or should we use resolution 7?~~ 

Host data in Nigeria or abroad, given cross-border transfer rules? 

- Does the company need to register with the NDPC at pilot scale? 

Field-agent budget: how many agents, paid per submission or per day? 

- ~~Brand name and domain.~~ 

#### **Milestones** 

1. Weeks 0–2: DPIA and legal review, questionnaire finalised, pilot areas chosen, boundary data prepared. 

2. Weeks 2–5: form, location capture, admin queue and field-agent mode built; usability test with 20 renters. 

3. Week 6: soft launch in 2 neighbourhoods; fix issues. 

4. Weeks 7–12: full pilot across all areas, online and door to door; customer interviews in parallel. 

5. Week 13: first public report on actual vs asking rents; go / no-go decision on Phase 2. 

### Sources 

<u>NERC: Electricity tariffs FAQ (service bands A–E)</u> 

- <u>DLA Piper: Data protection in Nigeria</u> 

- <u>IAPP: Operationalizing Nigeria's Data Protection Act through the GAID NDPC: NDP Act GAID 2025</u> 

- <u>Nigeria Property Centre: rent prices</u> 