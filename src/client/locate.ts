// The only file that ever touches coordinates. They stay inside findArea() and are never returned,
// stored or sent: what comes out is an H3 cell of about 0.7 km² and an area id.
import { areaById, type Area } from '../shared/areas.ts'

export type Found =
  | { ok: true; area: Area; cell: string; version: string }
  | { ok: false; why: 'denied' | 'inaccurate' | 'not-found' }

interface Boundaries {
  version: string
  features: { properties: { id: number; hub: boolean }; geometry: { type: 'Polygon'; coordinates: [number, number][][] } }[]
}

/** Ray casting, outer ring minus holes. */
export function inside(lng: number, lat: number, rings: [number, number][][]) {
  let hit = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j]
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit
    }
  }
  return hit
}

/** Market districts sit on top of the areas around them, and only count for business spaces. */
export function areaAt(lng: number, lat: number, geo: Boundaries, business: boolean): Area | undefined {
  const hits = geo.features.filter((f) => inside(lng, lat, f.geometry.coordinates))
  const pick = (business && hits.find((f) => f.properties.hub)) || hits.find((f) => !f.properties.hub)
  return pick && areaById(pick.properties.id)
}

export const loadLookup = () => Promise.all([import('h3-js'), fetch('/geo/lagos-v0.json').then((r) => {
  if (!r.ok) throw new Error('boundaries')
  return r.json() as Promise<Boundaries>
})])

export async function findArea(business: boolean): Promise<Found> {
  if (!('geolocation' in navigator)) return { ok: false, why: 'denied' }
  let pos: GeolocationPosition
  try {
    // One reading. No watching, no cached position.
    pos = await new Promise((ok, fail) =>
      navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }))
  } catch (e) {
    return { ok: false, why: (e as GeolocationPositionError).code === 1 ? 'denied' : 'inaccurate' }
  }
  if (pos.coords.accuracy > 1000) return { ok: false, why: 'inaccurate' }
  try {
    const [{ latLngToCell }, geo] = await loadLookup()
    const { latitude, longitude } = pos.coords
    const area = areaAt(longitude, latitude, geo, business)
    return area ? { ok: true, area, cell: latLngToCell(latitude, longitude, 8), version: geo.version } : { ok: false, why: 'not-found' }
  } catch {
    return { ok: false, why: 'not-found' }
  }
}
