# Rentdex: Lagos rent index

Rentdex is a crowdsourced index of the rents people in Lagos **actually pay** for homes and business spaces, not the rents landlords advertise. It has two surfaces:

1. **The rent form.** A mobile-first, anonymous web form, one question per screen, that takes about 2 minutes. People reach it from WhatsApp, Instagram, X or a QR leaflet. Field agents also use it door to door.
2. **The public index page.** People pick an area and a type of place and see the typical rent paid, with charts and the method underneath.

Full detail: `docs/prd.md`, `docs/design-brief.md`, `docs/lagos-areas.md`. If a table looks garbled, check the original PDF in `docs/source/`.

## Stack

- **Node 24 + TypeScript + Hono**, one process. Public, admin and no-JavaScript pages are rendered on the server with **Preact**; the form and agent mode are a small Preact app built with **Vite**.
- **SQLite** through `node:sqlite` (no native build). Migrations are appended to `src/server/db.ts`, never edited once shipped.
- **Plain CSS** on top of `docs/tokens.css`. No CSS framework.
- Hosting: any one small server or VM, in Nigeria or abroad, behind an HTTPS proxy. One process only, because rate limits live in memory.
- Run `npm run typecheck && npm test && npm run build && npm run budget` before calling anything done. See `README.md`.

Where things live: `src/shared` (areas, options, money, validation: used on both sides), `src/ui` (shared components), `src/client` (form, agent mode, public-page extras), `src/server` (routes, stats, admin, pages). `*.gen.ts` files come from `npm run data`.

Rules the code relies on: only `src/client/locate.ts` touches coordinates; every published number comes from `src/server/stats.ts`; `parseSubmission` refuses unknown fields.

Whatever the stack, these constraints apply:

- First load under **200 KB** on a low-end Android phone, often inside the WhatsApp or Instagram in-app browser, on slow data.
- One variable web font only: **Plus Jakarta Sans** (400–700). No icon fonts. Inline SVG icons.
- Served over HTTPS, because geolocation requires it.
- The form must work offline. Answers queue on the phone and retry.
- No third-party analytics, ad pixels or tracking cookies on the form.

## Non-negotiable product rules

- **Privacy.** Never collect a name, phone number, email, exact address, house number or landlord's name, and never use free-text inputs in the form.
- **Location.** Call `getCurrentPosition` once, convert the result on the device to an H3 cell (resolution 8) plus a neighbourhood, then discard the raw coordinates. Never send or store latitude or longitude. Always offer the manual area picker.
- **Show our own explanation before the browser's permission prompt:** "We'll use your location once to find your neighbourhood. Your exact location is not sent or stored."
- **Publication threshold.** Never show a figure for an area and property type with fewer than **10** valid answers. Show the "Not enough answers yet" state instead, and fall back to the zone figure, clearly labelled.
- **Uncertainty.** Every published number carries its sample size and date range.
- **Receipt code.** Every submission gets a random receipt code the person can use to ask for deletion.

## Design system (see `docs/brand.md`)

- **Tokens.** `docs/tokens.css` (CSS variables) and `docs/tokens.json`. Use these and never hard-code hex values.
- **Colour has two layers:**
  - **Meaning colours never change.** Ink is for actions and selection. **Danfo yellow `#FFC21A` = "you" and rent actually paid.** **Lagoon deep `#2448D8` = asking rents.** The tier ramp shows price. Only these carry meaning in charts.
  - **Zone colours are for play.** Each of the 9 zones owns one colour. Use them for area page headers, share cards, mosaics, zone chips and labels. They never rank or encode price.
- **Submission glyphs.** Each property type has a glyph (`docs/assets/glyphs/`). Round shapes are homes, square shapes are business spaces, half-and-half is both. Use them as the property-type icons and as the "tiles" in charts. Outlined glyphs mean the area isn't published yet (fewer than 10 answers).
- **The mark.** An arch of 8 tiles with one Danfo tile (`docs/assets/logo/`). Don't redraw it; use the SVGs.
- **Rentdex Modular** (`docs/assets/type/`) is a display-only glyph alphabet, for large moments only (40px+). Never use it for body text or labels.

## Accessibility (WCAG 2.2 AA)

- Tap targets at least 44×44 px, body text at least 16 px, text contrast at least 4.5:1. The token pairings are already checked.
- Use real `<button>`, `<a href>`, `<input>` and `<label>` elements. Selected chips use `aria-pressed`.
- Every chart has a text equivalent. Colour never carries meaning alone: tiers and thin-data flags also have labels.
- The form must work with a screen reader and without location access.

## Copy and voice

- Speak Lagos: use local property words (self-contain, room and parlour, mini flat), naira with commas (₦1,800,000), and area names as people say them.
- Keep the tone warm, plain and short. It should feel like a chat, not a government form.
- Warnings are gentle ("Just checking…"). Only impossible values get a hard red error.

## Where the designs are

`docs/reference/` has every screen as an **HTML file** (exact copy, spacing and colours; open it in a browser) plus a **PNG screenshot**. `docs/reference/README.md` maps each file to its screen and state. Match these closely, but build real components; don't paste the mock-up HTML.

Values in brackets such as `₦[median]` and `[n] answers` are placeholders for live data. Chart shapes in the mock-ups are illustrative.

## How to work

- Build one flow at a time: form screens 1–6 first, then the optional block, the result screen and its states, field-agent mode, then the public page.
- Use `docs/areas.json` for the 56 areas and 9 zones. The map coordinates in it are approximate and only for the schematic map. Real boundaries will come from a versioned GeoJSON file (see the PRD).
- Ask before adding a dependency that adds noticeably to the first-load budget.
