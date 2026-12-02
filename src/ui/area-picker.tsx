import { useMemo, useState } from 'preact/hooks'
import { AREAS, ZONES, searchAreas, suggestAreas, type Area } from '../shared/areas.ts'
import { Icon, ZoneDot } from './kit.tsx'

/** One search box across names and aliases, plus browse by zone. Never a map pin. */
export function AreaPicker({ pool = AREAS, onPick }: { pool?: Area[]; onPick: (area: Area, micro: string | null) => void }) {
  const [q, setQ] = useState('')
  const [zone, setZone] = useState<string | null>(null)
  const query = q.trim()
  const matches = useMemo(() => searchAreas(query, pool), [query, pool])
  const near = useMemo(() => (query && !matches.length ? suggestAreas(query, pool) : []), [query, matches, pool])

  const row = (area: Area, micro: string | null, sub?: string) => {
    const hit = query && area.name.toLowerCase().startsWith(query.toLowerCase()) ? query.length : 0
    return (
      <li key={area.id}>
        <button type="button" onClick={() => onPick(area, micro)}>
          <span>
            {hit ? <b style={{ fontWeight: 800 }}>{area.name.slice(0, hit)}</b> : null}
            {area.name.slice(hit)}
            {sub && <small>{sub}</small>}
          </span>
          <ZoneDot zone={area.zone} />
        </button>
      </li>
    )
  }

  return (
    <div class="picker">
      <label>
        Search your area
        <span class="search">
          <Icon name="search" />
          <input type="text" inputMode="search" autocomplete="off" autocorrect="off" spellcheck={false} maxLength={30} placeholder="e.g. Yaba, Ikate, Omole" value={q}
            onInput={(e) => { setQ(e.currentTarget.value); setZone(null) }} />
        </span>
      </label>
      <p class="sr" role="status">{query ? `${matches.length} areas found` : ''}</p>
      {query && matches.length > 0 && <ul class="picker-list">{matches.map((m) => row(m.area, m.micro, m.sub))}</ul>}
      {near.length > 0 && (
        <>
          <strong>No area called “{query}”. Did you mean:</strong>
          <ul class="picker-list">{near.map((a) => row(a, null))}</ul>
        </>
      )}
      {query ? (
        <button type="button" class="linkish" onClick={() => setQ('')}>
          {matches.length ? 'Can’t find it? Browse by zone' : 'Browse by zone instead'}
        </button>
      ) : (
        <>
          <strong style={{ fontSize: '15px' }}>Or browse by zone</strong>
          <div class="zones">
            {ZONES.map((z) => (
              <button type="button" key={z.id} aria-pressed={zone === z.id} onClick={() => setZone(zone === z.id ? null : z.id)}>
                <ZoneDot zone={z} />
                {z.name}
              </button>
            ))}
          </div>
          {zone && <ul class="picker-list">{pool.filter((a) => a.zone.id === zone).map((a) => row(a, null, a.micro.join(', ')))}</ul>}
        </>
      )}
    </div>
  )
}
