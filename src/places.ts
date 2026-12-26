import map from './map-dots.json' with { type: 'json' }

const names = new Intl.DisplayNames(['es'], { type: 'region' })
export const countryName = (code: string) => names.of(code) ?? code
/** Bandera emoji: las dos letras del código como indicadores regionales. */
export const flag = (code: string) => String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)))
export const COUNTRIES = Object.keys(map.dots)
  .filter(Boolean)
  .map((code) => ({ code, name: countryName(code) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'es'))

// Ciudades de referencia: se prefieren cuando un país tiene varias zonas con la misma hora.
const MAIN_ZONES = [
  'Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Phoenix', 'America/Chicago',
  'America/New_York', 'America/Toronto', 'America/Vancouver', 'America/Mexico_City', 'America/Bogota', 'America/Lima',
  'America/Santiago', 'America/Argentina/Buenos_Aires', 'America/Montevideo', 'America/Sao_Paulo', 'Atlantic/Azores',
  'Europe/London', 'Europe/Lisbon', 'Europe/Madrid', 'Europe/Paris', 'Europe/Berlin', 'Europe/Athens', 'Europe/Moscow',
  'Africa/Lagos', 'Africa/Johannesburg', 'Africa/Nairobi', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka',
  'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Perth', 'Australia/Adelaide',
  'Australia/Sydney', 'Pacific/Auckland',
]
const ALIASES: Record<string, string> = { 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'Asia/Calcutta': 'Asia/Kolkata' }

export function offsetMinutes(zone: string, at = new Date()) {
  const text = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
    .formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? ''
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(text)
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0
}

const span = (minutes: number) => {
  const h = Math.floor(Math.abs(minutes) / 60)
  const m = Math.abs(minutes) % 60
  return m ? `${h}:${String(m).padStart(2, '0')}` : String(h)
}
export const utcLabel = (zone: string, at = new Date()) => {
  const o = offsetMinutes(zone, at)
  return `UTC${o === 0 ? '' : o < 0 ? '−' : '+'}${o === 0 ? '' : span(o)}`
}
export const zoneCity = (zone: string) => zone.split('/').pop()!.replaceAll('_', ' ')
export const localTime = (zone: string, at = new Date()) =>
  new Intl.DateTimeFormat('es', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
export function differenceLabel(zone: string, at = new Date()) {
  const mine = Intl.DateTimeFormat().resolvedOptions().timeZone
  const diff = offsetMinutes(zone, at) - offsetMinutes(mine, at)
  if (!diff) return 'misma hora que vos'
  return `${span(diff)} h ${diff > 0 ? 'más' : 'menos'} que vos`
}

/** Zonas de un país, sin repetir las que tienen la misma hora todo el año. */
export function zonesFor(country?: string | null, current?: string | null) {
  let zones = MAIN_ZONES
  if (country) {
    const locale = new Intl.Locale(`und-${country}`) as Intl.Locale & { getTimeZones?(): string[]; timeZones?: string[] }
    const found = (locale.getTimeZones?.() ?? locale.timeZones ?? []).map((z) => ALIASES[z] ?? z)
    if (found.length) {
      const year = new Date().getFullYear()
      const unique = new Map<string, string>()
      const ranked = found.toSorted((a, b) => Number(MAIN_ZONES.includes(b)) - Number(MAIN_ZONES.includes(a)))
      for (const z of ranked) {
        const key = [0, 6].map((m) => offsetMinutes(z, new Date(Date.UTC(year, m, 15)))).join()
        if (!unique.has(key)) unique.set(key, z)
      }
      zones = [...unique.values()]
    }
  }
  if (current && !zones.includes(current)) zones = [...zones, current]
  return zones.toSorted((a, b) => offsetMinutes(a) - offsetMinutes(b))
}
