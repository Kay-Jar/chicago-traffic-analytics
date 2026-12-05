import { parseEJsonDate, toNumber } from '@/lib/api/ejson'
import {
  type TrafficObservation,
  type NearbyResponse,
  type NearbySegment,
  type WeatherConditionSegment,
  type WeatherConditionsResponse,
} from '@/lib/api/types'

/** Initial view: downtown Chicago. */
export const CHICAGO_CENTER = { latitude: 41.8781, longitude: -87.6298 }
export const CHICAGO_ZOOM = 10.5

export const METERS_PER_MILE = 1609.344

/**
 * OpenFreeMap: free vector tiles, no API key or registration. The styles
 * carry the provider's required attribution, shown in the attribution box.
 * https://openfreemap.org
 */
export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const

// ---- classification ---------------------------------------------------------

/**
 * Our own slowdown classification for map colouring (not a TomTom category).
 * Slowdown = (1 − current ÷ free-flow) × 100. Negative = faster than free-flow.
 */
const SLOWDOWN_THRESHOLDS = { slow: 10, heavy: 30 } as const

export type SlowdownClass = 'free' | 'slow' | 'heavy' | 'unknown'

export function classifySlowdown(value: unknown): SlowdownClass {
  const n = toNumber(value)
  if (n === null) return 'unknown'
  if (n >= SLOWDOWN_THRESHOLDS.heavy) return 'heavy'
  if (n >= SLOWDOWN_THRESHOLDS.slow) return 'slow'
  return 'free'
}

export const SLOWDOWN_LABELS: Record<SlowdownClass, string> = {
  free: `Free flow (< ${SLOWDOWN_THRESHOLDS.slow}%)`,
  slow: `Slow (${SLOWDOWN_THRESHOLDS.slow}–${SLOWDOWN_THRESHOLDS.heavy}%)`,
  heavy: `Heavy (≥ ${SLOWDOWN_THRESHOLDS.heavy}%)`,
  unknown: 'Speed unknown',
}

/** Q1: does a segment have a stored traffic observation, and a usable speed? */
export type LiveClass = 'live' | 'matched-no-speed' | 'historical'

export function classifyLive(row: NearbySegment): LiveClass {
  if (!row.association) return 'historical'
  return toNumber(row.currentSpeedMph) === null ? 'matched-no-speed' : 'live'
}

export const LIVE_LABELS: Record<LiveClass, string> = {
  live: 'Recorded speed available',
  'matched-no-speed': 'Traffic match, speed unknown',
  historical: 'Historical count only',
}

// ---- marker styling (WebGL paint needs concrete colours) --------------------

export type MarkerCategory = LiveClass | SlowdownClass

type MarkerStyle = {
  fill: string
  stroke: string
  radius: number
  hollow: boolean
}

/** Status steps for slowdown, series blue for recorded traffic data, neutral grey otherwise. */
export function markerStyles(theme: 'light' | 'dark') {
  const surface = theme === 'dark' ? '#0f172a' : '#ffffff'
  const neutral = theme === 'dark' ? '#94a3b8' : '#64748b'
  const blue = theme === 'dark' ? '#338ced' : '#257de0'
  const styles: Record<MarkerCategory, MarkerStyle> = {
    live: { fill: blue, stroke: surface, radius: 7, hollow: false },
    'matched-no-speed': {
      fill: surface,
      stroke: blue,
      radius: 6,
      hollow: true,
    },
    historical: { fill: neutral, stroke: surface, radius: 4.5, hollow: false },
    free: { fill: '#0aac23', stroke: surface, radius: 6, hollow: false },
    slow: { fill: '#fbb315', stroke: surface, radius: 7, hollow: false },
    heavy: { fill: '#dc3c3d', stroke: surface, radius: 8, hollow: false },
    unknown: { fill: surface, stroke: neutral, radius: 6, hollow: true },
  }
  return {
    styles,
    surface,
    selection: theme === 'dark' ? '#f8fafc' : '#0f172a',
  }
}

// ---- GeoJSON ----------------------------------------------------------------

type Position = [number, number]
export type PointGeometry = { type: 'Point'; coordinates: Position }
export type LineGeometry = { type: 'LineString'; coordinates: Position[] }
type PolygonFeature = {
  type: 'Feature'
  properties: Record<string, never>
  geometry: { type: 'Polygon'; coordinates: Position[][] }
}

export type MapFeatureRef =
  | { kind: 'observation'; row: TrafficObservation }
  | { kind: 'nearby'; row: NearbySegment }
  | { kind: 'weather'; row: WeatherConditionSegment }

export type MapResultFeature = {
  id: string
  category: MarkerCategory
  /** Only geometry actually returned by the API: Point or LineString. */
  geometry: PointGeometry | LineGeometry
  ref: MapFeatureRef
}

function validGeometry(value: unknown): PointGeometry | LineGeometry | null {
  if (!value || typeof value !== 'object') return null
  const g = value as { type?: unknown; coordinates?: unknown }
  const isPos = (p: unknown) =>
    Array.isArray(p) &&
    p.length >= 2 &&
    toNumber(p[0]) !== null &&
    toNumber(p[1]) !== null &&
    Math.abs(toNumber(p[0])!) <= 180 &&
    Math.abs(toNumber(p[1])!) <= 90
  if (g.type === 'Point' && isPos(g.coordinates)) {
    const [lon, lat] = g.coordinates as unknown[]
    return { type: 'Point', coordinates: [toNumber(lon)!, toNumber(lat)!] }
  }
  if (
    g.type === 'LineString' &&
    Array.isArray(g.coordinates) &&
    g.coordinates.length >= 2 &&
    g.coordinates.every(isPos)
  ) {
    return {
      type: 'LineString',
      coordinates: (g.coordinates as unknown[][]).map((p) => [
        toNumber(p[0])!,
        toNumber(p[1])!,
      ]),
    }
  }
  return null
}

export function nearbyFeatures(data: NearbyResponse): MapResultFeature[] {
  const out: MapResultFeature[] = []
  for (const row of data.results) {
    const geometry = validGeometry(row.coordinates)
    if (!geometry) continue
    out.push({
      id: `nearby-${row.segmentID}`,
      category: classifyLive(row),
      geometry,
      ref: { kind: 'nearby', row },
    })
  }
  return [
    ...out,
    ...observationFeatures(data.trafficObservations, 'nearby', data.asOf),
  ]
}

export function weatherFeatures(
  data: WeatherConditionsResponse
): MapResultFeature[] {
  const out: MapResultFeature[] = []
  for (const row of data.results) {
    const geometry = validGeometry(row.coordinates)
    if (!geometry) continue
    out.push({
      id: `weather-${row.segmentID}`,
      category: classifySlowdown(row.slowdownPercent),
      geometry,
      ref: { kind: 'weather', row },
    })
  }
  return [
    ...out,
    ...observationFeatures(data.trafficObservations, 'weather', data.asOf),
  ]
}

/** Geodesic circle polygon (for the search-radius overlay). */
export function circlePolygon(
  latitude: number,
  longitude: number,
  radiusMeters: number,
  steps = 96
): PolygonFeature {
  const R = 6371008.8
  const lat1 = (latitude * Math.PI) / 180
  const lon1 = (longitude * Math.PI) / 180
  const d = radiusMeters / R
  const ring: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const brng = (i / steps) * 2 * Math.PI
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(d) +
        Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
    )
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
        Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
      )
    ring.push([(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI])
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  }
}

export function circleBounds(
  latitude: number,
  longitude: number,
  radiusMeters: number
): [[number, number], [number, number]] {
  const dLat = radiusMeters / 111320
  const dLon = radiusMeters / (111320 * Math.cos((latitude * Math.PI) / 180))
  return [
    [longitude - dLon, latitude - dLat],
    [longitude + dLon, latitude + dLat],
  ]
}

export function observationSlowdown(row: TrafficObservation): number | null {
  const speed = toNumber(row.currentSpeed)
  const free = toNumber(row.freeFlowSpeed)
  return speed !== null && speed >= 0 && free !== null && free > 0
    ? (1 - speed / free) * 100
    : null
}

/** Never invent a historical segment ID for a TomTom observation. */
export function observationFeatures(
  rows: TrafficObservation[] | undefined,
  mode: 'nearby' | 'weather',
  asOf: unknown
): MapResultFeature[] {
  const now = parseEJsonDate(asOf)?.getTime()
  if (now === undefined) return []
  const latest = new Map<string, TrafficObservation>()
  for (const row of rows ?? []) {
    const time = parseEJsonDate(row.query_timestamp)?.getTime()
    if (
      typeof row._id !== 'string' ||
      time === undefined ||
      time > now
      //now - time > 90 * 60_000 // old implementation
    )
      continue
    const key = JSON.stringify(row.coordinates?.coordinates ?? row._id)
    const previous = latest.get(key)
    if (!previous || time > parseEJsonDate(previous.query_timestamp)!.getTime())
      latest.set(key, row)
  }
  const features: MapResultFeature[] = []
  for (const row of latest.values()) {
    // The requested coordinate is a probe, not necessarily a point on the returned road.
    const geometry =
      validGeometry(row.roadGeometry) ?? validGeometry(row.coordinates)
    if (!geometry) continue
    const speed = toNumber(row.currentSpeed)
    features.push({
      id: `tomtom-${row._id}`,
      category:
        mode === 'weather'
          ? classifySlowdown(observationSlowdown(row))
          : speed !== null && speed >= 0
            ? 'live'
            : 'unknown',
      geometry,
      ref: { kind: 'observation', row },
    })
  }
  return features
}
