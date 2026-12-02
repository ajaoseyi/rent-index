# Rentdex brand

**Idea:** many tiny pieces make one picture. Every rent someone shares becomes a single tile. On its own, one tile says little. Thousands of tiles together show what Lagos really pays.

**Tagline:** What Lagos really pays.

Every board is in `reference/`: `Main`, `Logo`, `Glyphs`, `Typeface`, `Color`, `Play` and `Applications` (.html / .png).

## Logo

- The mark is an arch (a doorway: a home) built from **8 tiles** on a 3×3 grid, with a 6% gap between tiles. The top corners are quarter circles.
- One tile, the centre, is **Danfo yellow**: it stands for the person who just shared. On a Danfo background, that tile turns Paper.
- The wordmark is "Rentdex" in Plus Jakarta Sans 700, tracked −0.03em, beside the mark.
- Keep one module of clear space on every side. Never recolour more than the one tile, rotate the mark, or close the doorway.
- Files are in `assets/logo/`:

  | File | Use |
  |---|---|
  | `mark.svg` | Primary mark |
  | `mark-reversed.svg` | On Ink backgrounds |
  | `mark-on-danfo.svg` | On Danfo backgrounds |
  | `mark-mono-ink.svg` | Single colour |
  | `mark-mosaic.svg` | Hero and motion use only |
  | `mark-festival.svg` | One tile per zone colour; campaigns only |
  | `app-icon.svg` | App or PWA icon |
  | `lockup-horizontal.svg` | Mark plus wordmark |

## Colour

Colour works in two layers. The full values are in `tokens.css` and `tokens.json`.

### Meaning colours

These never change.

| Token | Hex | Means |
|---|---|---|
| Ink | #141310 | Text, actions, selected state, dark backgrounds |
| Paper | #F4F0E8 | Page background |
| White | #FFFFFF | Cards |
| **Danfo** | #FFC21A | **You** and **rent actually paid** |
| **Lagoon deep** | #2448D8 | **Asking rents** from listings, and links |

Text on Danfo is always Ink. Never use white text on Danfo.

### Zone colours

These are for play. Each zone owns a colour, and its text colour is the one that passes 4.5:1 on it.

| Zone | Colour | Hex | Text on it |
|---|---|---|---|
| Island prime | Lagoon | #2E5BFF | Paper |
| Lagos Island core | Hibiscus | #FF5FA2 | Ink |
| Lekki inner | Sky | #6EC6F0 | Ink |
| Lekki outer & Ibeju-Epe | Palm | #18A058 | Ink |
| Mainland central | Danfo | #FFC21A | Ink |
| Ikeja & north | Laterite | #F0643A | Ink |
| Oshodi-Isolo & Alimosho | Lilac | #A98BFF | Ink |
| Western corridor | Okra | #B5D93B | Ink |
| Ikorodu | Adire | #2A2785 | Paper |

- **Use zone colours for:** area page header bands, share cards, leaflets, zone chips, map labels, mosaics and progress tiles. "Play loud": mix freely.
- **Don't use zone colours for:** encoding price or ranking anything. In data views, only Danfo, Lagoon deep and the tiers carry meaning.

### Price tiers

The tiers are sequential, light to dark, and always labelled.

| Tier | Hex | Typical 2-bed per year |
|---|---|---|
| Affordable | #F3E7C4 | under ₦900k |
| Lower-mid | #F7D272 | ₦900k–1.5m |
| Middle | #FFC21A | ₦1.5m–2.5m |
| Upper-mid | #D98C0A | ₦2.5m–5m |
| Upper | #8A5410 | ₦5m–10m |
| Prime | #2E1F0C | above ₦10m |

## Type

- **Plus Jakarta Sans** (variable, 400–700) for everything people read. Use `font-variant-numeric: tabular-nums` on every naira figure.
- **Rentdex Modular** is the display glyph alphabet: A–Z, 0–9, ₦, % and punctuation on a 3×5 grid of seven tile modules (square, circle, four quarter-circle fans, bar). Use it at 40px or larger, for headlines only, and always paired with real text for screen readers. The SVGs are in `assets/type/`.

## Submission glyphs

Every answer has a glyph. The SVGs are in `assets/glyphs/home/` and `assets/glyphs/business/`.

- **Shape family** tells you the kind of space: round = home, square = business, half round and half square = both.
- **Form** gets fuller as the place gets bigger. Single room is a dot, a 3-bed flat is three quarters of a circle, and a duplex is two stacked domes.
- **Colour** is the price tier in data views, and the zone colour in brand moments.
- **Outline only** means not enough answers yet (fewer than 10).
- **Danfo** marks the person's own tile in results.

## Voice

Warm, plain, local and short. Speak Lagos (self-contain, room and parlour, mini flat). Show the privacy promise rather than just stating it: "No name. No phone number. Your exact location never leaves your phone." Give before you take: tease the comparison result at the start.
