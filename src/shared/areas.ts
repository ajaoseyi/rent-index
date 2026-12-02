// The Lagos area framework: 9 zones, 56 index areas, named micro-areas underneath.
// Source: docs/areas.json (names, zones, use, tier) and docs/lagos-areas.md (LGAs, micro-areas).
// Kept in one compact table because it ships in the form's first load.

export type Tier = 'affordable' | 'lowermid' | 'middle' | 'uppermid' | 'upper' | 'prime'
export type AreaUse = 'Home' | 'Mixed' | 'Business'

export const AREA_VERSION = 'lagos-v0'

export interface Zone { id: string; name: string; colour: string; darkText: boolean }
export const ZONES: Zone[] = [
  { id: 'island-prime', name: 'Island prime', colour: 'lagoon', darkText: false },
  { id: 'lagos-island-core', name: 'Lagos Island core', colour: 'hibiscus', darkText: true },
  { id: 'lekki-inner', name: 'Lekki inner', colour: 'sky', darkText: true },
  { id: 'lekki-outer', name: 'Lekki outer & Ibeju-Epe', colour: 'palm', darkText: true },
  { id: 'mainland-central', name: 'Mainland central', colour: 'danfo', darkText: true },
  { id: 'ikeja-north', name: 'Ikeja & north', colour: 'laterite', darkText: true },
  { id: 'oshodi-alimosho', name: 'Oshodi-Isolo & Alimosho', colour: 'lilac', darkText: true },
  { id: 'western-corridor', name: 'Western corridor', colour: 'okra', darkText: true },
  { id: 'ikorodu', name: 'Ikorodu', colour: 'adire', darkText: false },
]

export const TIERS: Record<Tier, { label: string; low: number; high: number }> = {
  affordable: { label: 'Affordable', low: 400_000, high: 900_000 },
  lowermid: { label: 'Lower-mid', low: 900_000, high: 1_500_000 },
  middle: { label: 'Middle', low: 1_500_000, high: 2_500_000 },
  uppermid: { label: 'Upper-mid', low: 2_500_000, high: 5_000_000 },
  upper: { label: 'Upper', low: 5_000_000, high: 10_000_000 },
  prime: { label: 'Prime', low: 10_000_000, high: 30_000_000 },
}
export const TIER_ORDER = Object.keys(TIERS) as Tier[]

export interface Area {
  id: number
  slug: string
  /** What people say: "Yaba". Used in sentences. */
  short: string
  /** Full index-area name: "Yaba, Akoka & Sabo". */
  name: string
  zone: Zone
  lga: string
  use: AreaUse
  tier: Tier | null
  micro: string[]
}

const T: Record<string, Tier | null> = { A: 'affordable', L: 'lowermid', M: 'middle', U: 'uppermid', P: 'upper', X: 'prime', '-': null }
const U: Record<string, AreaUse> = { H: 'Home', M: 'Mixed', B: 'Business' }

// id|slug|short|name|zone#|LGA|use|tier|micro-areas (aliases after "=")
const ROWS = `1|ikoyi|Ikoyi|Ikoyi|0|Eti-Osa|H|X|Old Ikoyi,Parkview,Osborne
2|banana-island|Banana Island|Banana Island|0|Eti-Osa|H|X|
3|victoria-island|Victoria Island|Victoria Island & Oniru|0|Eti-Osa|M|X|Victoria Island=VI,Oniru
4|eko-atlantic|Eko Atlantic|Eko Atlantic|0|Eti-Osa|M|X|
5|lagos-island|Lagos Island|Lagos Island|1|Lagos Island|H|L|Isale Eko,Adeniji Adele,Sandgrouse
6|obalende|Obalende|Obalende & Dolphin Estate|1|Eti-Osa|H|M|Obalende,Dolphin Estate
7|balogun|Balogun|Balogun & Idumota markets|1|Lagos Island|B|-|Balogun,Idumota
8|lekki-phase-1|Lekki Phase 1|Lekki Phase 1|2|Eti-Osa|M|P|Lekki Phase 1=Lekki 1
9|ikate|Ikate|Ikate & Elegushi|2|Eti-Osa|H|P|Ikate=Elegushi=Ikate-Elegushi
10|agungi|Agungi|Agungi & Osapa London|2|Eti-Osa|H|P|Agungi,Osapa London=Osapa,Igbo Efon,Idado,Ologolo
11|jakande|Jakande|Jakande & Ilasan|2|Eti-Osa|H|U|Jakande,Ilasan,Chisco,Elf
12|chevron|Chevron|Chevron & Ikota|2|Eti-Osa|H|P|Chevron,Ikota,Orchid Road=Orchid
13|vgc|VGC|Victoria Garden City|2|Eti-Osa|H|P|Victoria Garden City=VGC
14|ajah|Ajah|Ajah & Badore|3|Eti-Osa|M|U|Ajah,Addo Road=Ado Road,Badore
15|abraham-adesanya|Abraham Adesanya|Abraham Adesanya|3|Eti-Osa|H|U|Abraham Adesanya,Ogombo,Thomas Estate
16|sangotedo|Sangotedo|Sangotedo|3|Eti-Osa / Ibeju-Lekki|H|U|Sangotedo,Abijo
17|awoyaya|Awoyaya|Awoyaya & Lakowe|3|Ibeju-Lekki|H|M|Awoyaya,Lakowe,Bogije
18|ibeju-lekki|Ibeju-Lekki|Ibeju-Lekki|3|Ibeju-Lekki|M|L|Eleko,Akodo,Free Zone=Lekki Free Zone,Port area
19|epe|Epe|Epe town|3|Epe|H|A|
20|yaba|Yaba|Yaba, Akoka & Sabo|4|Lagos Mainland|H|U|Yaba,Akoka,Sabo
21|ebute-metta|Ebute Metta|Ebute Metta & Oyingbo|4|Lagos Mainland|M|M|Ebute Metta,Oyingbo,Iddo
22|surulere|Surulere|Surulere core|4|Surulere|M|M|Adeniran Ogunsanya,Bode Thomas,Ojuelegba
23|aguda|Aguda|Aguda, Itire & Ijesha|4|Surulere|H|L|Aguda,Itire,Ijesha=Ijeshatedo
24|mushin|Mushin|Mushin & Idi-Araba|4|Mushin|H|L|Mushin,Idi-Araba,Papa Ajao
25|ladipo|Ladipo|Ladipo market|4|Mushin|B|-|
26|shomolu|Shomolu|Shomolu & Bariga|4|Shomolu|H|M|Shomolu=Somolu,Bariga,Pedro
27|gbagada|Gbagada|Gbagada|4|Kosofe|H|U|Gbagada Phase 1,Gbagada Phase 2,Ifako (Gbagada)
28|ilupeju|Ilupeju|Ilupeju & Maryland|4|Mushin / Kosofe|M|U|Ilupeju,Anthony,Maryland,Palmgrove
29|ijora|Ijora|Ijora & Badia|4|Apapa|H|A|Ijora,Badia
30|ikeja-gra|Ikeja GRA|Ikeja GRA|5|Ikeja|H|P|
31|ikeja|Ikeja|Ikeja central|5|Ikeja|M|U|Allen=Allen Avenue,Opebi,Alausa,Oregun
32|computer-village|Computer Village|Computer Village|5|Ikeja|B|-|
33|ogba|Ogba|Ogba & Agidingbi|5|Ikeja|H|M|Ogba,Agidingbi
34|omole|Omole|Omole Phase 1 & 2|5|Ikeja / Kosofe|H|U|Omole Phase 1,Omole Phase 2
35|magodo|Magodo|Magodo GRA|5|Kosofe|H|P|Magodo Phase 1,Magodo Phase 2
36|ojodu|Ojodu|Ojodu & Berger|5|Ikeja / Kosofe|H|M|Ojodu,Berger,Isheri
37|isheri-north|Isheri North|Isheri North & Mile 12|5|Kosofe|H|L|Isheri North,Mile 12,Owode-Onirin,Agiliti
38|ketu|Ketu|Ketu & Ojota|5|Kosofe|H|M|Ketu,Ojota,Alapere,Ogudu
39|agege|Agege|Agege|5|Agege / Ifako-Ijaiye|H|L|Agege,Orile Agege,Ifako,Iju
40|oshodi|Oshodi|Oshodi & Mafoluku|6|Oshodi-Isolo|M|L|Oshodi,Mafoluku,Ilasamaja
41|isolo|Isolo|Isolo, Okota & Ejigbo|6|Oshodi-Isolo|H|M|Isolo,Okota,Ejigbo
42|egbeda|Egbeda|Egbeda & Idimu|6|Alimosho|H|L|Egbeda,Idimu,Akowonjo
43|ikotun|Ikotun|Ikotun & Igando|6|Alimosho|H|L|Ikotun,Igando
44|ipaja|Ipaja|Ipaja & Ayobo|6|Alimosho|H|A|Ipaja,Ayobo
45|abule-egba|Abule Egba|Abule Egba|6|Alimosho|H|L|Abule Egba,Iyana Ipaja,Agbado-Oke Odo
46|apapa|Apapa|Apapa & Apapa GRA|7|Apapa|M|M|Apapa,Apapa GRA
47|ajegunle|Ajegunle|Ajegunle & Olodi|7|Ajeromi-Ifelodun|H|A|Ajegunle,Olodi
48|festac|Festac|Festac Town|7|Amuwo-Odofin|H|M|Festac Town=Festac
49|amuwo-odofin|Amuwo Odofin|Amuwo Odofin|7|Amuwo-Odofin|H|M|Amuwo Odofin,Mile 2,Satellite Town,Abule Ado
50|alaba|Alaba|Alaba International|7|Ojo|B|-|
51|trade-fair|Trade Fair|Trade Fair Complex|7|Amuwo-Odofin|B|-|
52|ojo|Ojo|Ojo & LASU|7|Ojo|H|A|Ojo,LASU,Iba
53|ijanikin|Ijanikin|Ijanikin|7|Ojo|H|A|Ijanikin,Okokomaiko=Okoko,Agbara axis
54|badagry|Badagry|Badagry town|7|Badagry|H|A|
55|ikorodu-town|Ikorodu town|Ikorodu town|8|Ikorodu|M|A|Ebute,Igbogbo,Ijede
56|ikorodu-outer|Ikorodu outer|Ikorodu outer|8|Ikorodu|H|A|Agric,Ishawo,Odogunyan,Imota`

const ALIASES = new Map<string, string[]>()

export const AREAS: Area[] = ROWS.split('\n').map((row) => {
  const [id, slug, short, name, z, lga, use, tier, micro] = row.trim().split('|')
  const names = micro
    ? micro.split(',').map((m) => {
        const [main, ...alt] = m.split('=')
        if (alt.length) ALIASES.set(`${id}:${main}`, alt)
        return main
      })
    : []
  return { id: +id, slug, short, name, zone: ZONES[+z], lga, use: U[use], tier: T[tier], micro: names }
})

const byId = new Map(AREAS.map((a) => [a.id, a]))
const bySlug = new Map(AREAS.map((a) => [a.slug, a]))
export const areaById = (id: number) => byId.get(id)
export const areaBySlug = (slug: string) => bySlug.get(slug)
export const zoneById = (id: string) => ZONES.find((z) => z.id === id)
export const aliasesOf = (a: Area, micro: string) => ALIASES.get(`${a.id}:${micro}`) ?? []

/** Business-only market districts are never offered for homes (PRD area framework, rule 6). */
export const areasFor = (use: 'home' | 'business' | 'both') =>
  use === 'business' ? AREAS : AREAS.filter((a) => a.use !== 'Business')

export interface AreaMatch { area: Area; micro: string | null; sub: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Type-ahead across area names, micro-areas and aliases. */
export function searchAreas(query: string, pool: Area[] = AREAS, limit = 6): AreaMatch[] {
  const q = norm(query)
  if (!q) return []
  const rank = (s: string) => {
    const n = norm(s)
    return n === q ? 0 : n.startsWith(q) ? 1 : ` ${n}`.includes(` ${q}`) ? 2 : q.length > 2 && n.includes(q) ? 4 : Infinity
  }
  const hits: (AreaMatch & { score: number })[] = []
  for (const area of pool) {
    let score = Math.min(rank(area.name), rank(area.short))
    let sub = area.micro.length ? area.micro.slice(0, 3).join(', ') : area.lga
    let micro: string | null = null
    let microRank = Infinity
    for (const m of area.micro) {
      const alt = aliasesOf(area, m)
      const r = Math.min(rank(m), ...alt.map(rank))
      if (r === Infinity) continue
      if (alt.length) sub = `Also: ${[m, ...alt].join(', ')}`
      // Only record the micro-area when the person clearly named it.
      if (r < microRank && (r === 0 || q.length >= 3)) { micro = m; microRank = r }
      score = Math.min(score, r + 0.5)
    }
    if (score < Infinity) hits.push({ area, micro, sub, score })
  }
  return hits
    .sort((a, b) => a.score - b.score || a.area.name.localeCompare(b.area.name))
    .slice(0, limit)
    .map(({ area, micro, sub }) => ({ area, micro, sub }))
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = row
  }
  return prev[b.length]
}

/** Closest names when nothing matches: "No area called X. Did you mean…" */
export function suggestAreas(query: string, pool: Area[] = AREAS, limit = 3): Area[] {
  const q = norm(query)
  return pool
    .map((area) => ({
      area,
      d: Math.min(
        ...[area.short, ...area.micro, ...area.micro.flatMap((m) => aliasesOf(area, m))].map((n) => distance(q, norm(n).slice(0, q.length + 1))),
      ),
    }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.area)
}
