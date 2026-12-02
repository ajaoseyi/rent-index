// Every answer the form can produce. There are no free-text answers, by design.
export type Use = 'home' | 'business' | 'both'
export type Kind = 'home' | 'business'

export interface PropertyType {
  id: string
  kind: Kind
  /** On cards: "Mini flat (1-bed)" */
  label: string
  /** In sentences: "a mini flat" */
  one: string
  many: string
  glyph: string
  /** Multiple of the area's typical 2-bed rent; only used for the plausibility check. */
  scale: number
}
const p = (id: string, kind: Kind, label: string, one: string, many: string, scale: number, glyph = id): PropertyType => ({
  id, kind, label, one, many, scale, glyph,
})

export const PROPERTY_TYPES: PropertyType[] = [
  p('single-room', 'home', 'Single room', 'single room', 'single rooms', 0.15),
  p('room-and-parlour', 'home', 'Room and parlour', 'room and parlour', 'rooms and parlours', 0.25),
  p('self-contain', 'home', 'Self-contain', 'self-contain', 'self-contains', 0.35),
  p('mini-flat', 'home', 'Mini flat (1-bed)', 'mini flat', 'mini flats', 0.6, 'mini-flat-1-bed'),
  p('2-bed-flat', 'home', '2-bed flat', '2-bed flat', '2-bed flats', 1),
  p('3-bed-flat', 'home', '3-bed flat', '3-bed flat', '3-bed flats', 1.5),
  p('4-bed-flat', 'home', '4+ bed flat', '4+ bed flat', '4+ bed flats', 2.2),
  p('terrace', 'home', 'Terrace / semi-detached', 'terrace', 'terraces', 2, 'terrace-semi-detached'),
  p('bungalow', 'home', 'Bungalow', 'bungalow', 'bungalows', 1.6),
  p('duplex', 'home', 'Duplex', 'duplex', 'duplexes', 2.5),
  p('other-home', 'home', 'Other', 'home of another type', 'homes of other types', 1),
  p('shop', 'business', 'Shop', 'shop', 'shops', 0.6),
  p('kiosk', 'business', 'Kiosk / container', 'kiosk', 'kiosks', 0.15, 'kiosk-container'),
  p('office-space', 'business', 'Office space', 'office space', 'office spaces', 1.2),
  p('plaza-unit', 'business', 'Plaza unit', 'plaza unit', 'plaza units', 0.8),
  p('warehouse', 'business', 'Warehouse', 'warehouse', 'warehouses', 4),
  p('workshop', 'business', 'Workshop', 'workshop', 'workshops', 0.8),
  p('event-hall', 'business', 'Event / hall', 'event hall', 'event halls', 4),
  p('co-working-desk', 'business', 'Co-working desk', 'co-working desk', 'co-working desks', 0.3),
  p('other-business', 'business', 'Other', 'business space of another type', 'business spaces of other types', 1),
]
export const typeById = (id: string) => PROPERTY_TYPES.find((t) => t.id === id)
export const DEFAULT_TYPE: Record<Kind, string> = { home: 'mini-flat', business: 'shop' }

type Opts = readonly (readonly [string, string])[]
export const OPTIONS = {
  band: [['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D'], ['E', 'E'], ['unknown', 'Don’t know'], ['none', 'No public supply']],
  hours: [['0-4', '0–4'], ['5-8', '5–8'], ['9-12', '9–12'], ['13-16', '13–16'], ['17-20', '17–20'], ['21-24', '21–24']],
  meter: [['yes', 'Yes'], ['no', 'No, estimated bill'], ['shared', 'Shared meter'], ['unknown', 'Don’t know']],
  road: [
    ['tarred-good', 'Tarred, good condition'], ['tarred-bad', 'Tarred, bad (potholes)'], ['untarred-ok', 'Untarred, motorable all year'],
    ['untarred-hard', 'Untarred, hard in rainy season'], ['footpath', 'Footpath only'],
  ],
  flooding: [
    ['never', 'Never'], ['heavy-rain', 'Street floods in heavy rain'], ['every-season', 'Street floods every rainy season'],
    ['enters', 'Water enters the property'],
  ],
  water: [['mains', 'Public mains'], ['borehole', 'Borehole'], ['well', 'Well'], ['buy', 'Buy water']],
  units: [['1', '1'], ['2-4', '2–4'], ['5-10', '5–10'], ['10+', '10+']],
  age: [['new', 'New, under 5 years'], ['older', 'Older']],
  gated: [['yes', 'Yes'], ['no', 'No']],
  size: [['<10', 'Under 10 m²'], ['10-30', '10–30'], ['30-100', '30–100'], ['100+', '100+']],
  floor: [['ground', 'Ground floor'], ['upper', 'Upper floor']],
  mainRoad: [['yes', 'Yes'], ['no', 'No']],
} as const satisfies Record<string, Opts>
export type OptionKey = keyof typeof OPTIONS
export const OPTION_KEYS = Object.keys(OPTIONS) as OptionKey[]

export const sizeBandFor = (m2: number) => (m2 < 10 ? '<10' : m2 <= 30 ? '10-30' : m2 <= 100 ? '30-100' : '100+')

/** Nothing is published below this. Change it only with a new method version. */
export const MIN_ANSWERS = 10
export const RELIABLE_ANSWERS = 30
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
