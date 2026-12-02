# Rentdex

What Lagos really pays: an anonymous rent form, a field-agent mode that works offline, a public rent index, and an internal dashboard. Product and design docs are in `docs/`; working rules are in `CLAUDE.md`.

## Try it

Needs Node 24.

```
npm install
npm run build
npm run demo        # made-up data in data/demo.sqlite, at http://localhost:3000
```

| Page | Sign-in (demo only) |
|---|---|
| `/` and `/lagos/yaba/mini-flat` | none |
| `/share` (form), `/share/basic` (no JavaScript) | none |
| `/agent` | RDX-0142 / demo-pass |
| `/admin` | demo-admin / demo-pass, plus authenticator key `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP` |

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Build the client once, then run the server with reload. Run `npm run dev:client` beside it to rebuild the client on change |
| `npm test`, `npm run typecheck`, `npm run budget` | Tests, types, and the 200 KB first-load limit |
| `npm run data` | Rebuild boundaries, map and glyphs from `docs/` |
| `npm run cli -- create-admin <name> [analyst]` | First team account. Prints the password and authenticator key once |
| `npm run cli -- backup <file>` | Safe copy of the database while the app runs |

## Put it online

1. Copy `.env.example` to `.env` and fill it in. Back up `APP_SECRET`: without it, existing receipt codes stop working.
2. `npm ci && npm run build && npm start`, kept alive by systemd or similar. Run **one** process from the repo root.
3. Put an HTTPS proxy in front (geolocation needs HTTPS) and set `TRUST_PROXY` to the number of proxies. Set the proxy's access logs to delete after 7 days, or turn them off. The app itself logs no addresses.
4. Keep `data/` on an encrypted disk: SQLite does not encrypt itself. Back it up daily.
5. Create an admin, add agents, print leaflets, and press **Publish now** under Data and releases when the first figures are ready. Nothing is public before that.

## Before real launch

- **Boundaries are approximate.** `public/geo/lagos-v0.json` is nearest-centre cells made from `docs/areas.json`. Replace it with surveyed polygons (same `id` and `hub` properties, new `version`).
- **Legal.** The privacy notice in `src/server/pages/docs.tsx` is a draft. A lawyer or DPCO needs to review it with the DPIA.
- **Bot check** is off until the Turnstile keys are set.
- **Asking rents** are entered by hand under Data and releases. The comparison stays hidden until then.

## Choices made where the docs were silent or disagreed

- **Consent starts unticked.** The mock-up shows it ticked, but pre-ticked boxes are not consent.
- **Receipt codes are 8 characters** (mock-up: 6), because typing one deletes an answer immediately.
- **Public figures only change when an admin publishes.** The respondent's own comparison is live. This matches "updated quarterly" and stops anyone tracing one answer from a moving median.
- **Headline figures cover rents that started in the last 24 months**; unfinished quarters never appear in the trend.
- **"Less than X%" is rounded to 5**, and 45–55% reads "about the same".
- **"Both" places** count under the type the person picked, home or business.
- **Door-to-door answers count three times** when they differ from online ones by more than 25%.
- **One map.** The landing page uses the same located tile map as area pages, not the schematic version.
- **Upper-mid labels use Ink text**; Paper on that colour fails 4.5:1.
- **Not built:** "effective annual cost". It needs one-off fees, and the questionnaire doesn't ask for them.
- **Micro-area** is saved when someone picks an area by a name like "Akoka". Location alone gives the index area and the tile.
