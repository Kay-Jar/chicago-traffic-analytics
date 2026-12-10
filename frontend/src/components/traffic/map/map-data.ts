import { parseEJsonDate, toNumber } from '@/lib/api/ejson'
import {
  type BusySegment,
  type HistoricalGeometry,
  type TrafficObservation,
  type VolumeChange,
  type VolumeChangesResponse,
  type NearbyResponse,
  type NearbySegment,
  type WeatherConditionSegment,
  type WeatherConditionsResponse,
} from '@/lib/api/types'
import { type DateRange } from '@/lib/links'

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
  slow: `Slow (${SLOWDOWN_THRESHOLDS.slow}% to < ${SLOWDOWN_THRESHOLDS.heavy}%)`,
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

/**
 * 'probe': a stored TomTom observation's requested coordinate, drawn only when
 * the user enables observation points. 'segment': a historical segment
 * midpoint carried into Q2 from another query.
 */
export type MarkerCategory =
  | LiveClass
  | SlowdownClass
  | 'probe'
  | 'segment'
  | 'busy'
  | 'increase'
  | 'decrease'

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
    probe: {
      fill: theme === 'dark' ? '#9887ef' : '#6a4ce2',
      stroke: surface,
      radius: 3.5,
      hollow: false,
    },
    segment: { fill: blue, stroke: surface, radius: 9, hollow: false },
    busy: { fill: blue, stroke: surface, radius: 8, hollow: false },
    // Same diverging pair as the Q4 chart: red = more traffic, blue = less.
    increase: {
      fill: theme === 'dark' ? '#eb6263' : '#ec4647',
      stroke: surface,
      radius: 8,
      hollow: false,
    },
    decrease: { fill: blue, stroke: surface, radius: 8, hollow: false },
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
  | { kind: 'probe'; row: TrafficObservation }
  | {
      kind: 'segment'
      segmentID: number
      roadname: string | null
      direction: string | null
      /** Start/end points when the API returned them (for the extent line). */
      geometry?: HistoricalGeometry
      /** Where the location came from, for the popup wording. */
      source: 'api' | 'link'
    }
  | { kind: 'nearby'; row: NearbySegment }
  | { kind: 'weather'; row: WeatherConditionSegment }
  | { kind: 'busy'; row: BusySegment; rank: number; range: DateRange }
  | { kind: 'change'; row: VolumeChange; range?: DateRange }

export type MapResultFeature = {
  id: string
  category: MarkerCategory
  /** Only geometry actually returned by the API: Point or LineString. */
  geometry: PointGeometry | LineGeometry
  ref: MapFeatureRef
  /**
   * True for a straight line joining a historical segment's reported start
   * and end points. Drawn dashed: it is NOT the road's actual path.
   */
  approximate?: boolean
  /** For an extent line: the id of the midpoint feature it belongs to. */
  targetId?: string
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

/**
 * Latest stored observation per location (newest first). This is the single
 * set used by the map, the observation table and the probe points, so table
 * pagination or collapsing never changes what the map draws.
 */
export function latestObservations(
  rows: TrafficObservation[] | undefined,
  asOf: unknown
): TrafficObservation[] {
  const now = parseEJsonDate(asOf)?.getTime()
  if (now === undefined) return []
  const latest = new Map<string, { row: TrafficObservation; time: number }>()
  for (const row of rows ?? []) {
    const time = parseEJsonDate(row.query_timestamp)?.getTime()
    if (typeof row._id !== 'string' || time === undefined || time > now)
      continue
    const key = JSON.stringify(row.coordinates?.coordinates ?? row._id)
    const previous = latest.get(key)
    if (!previous || time > previous.time) latest.set(key, { row, time })
  }
  return [...latest.values()]
    .sort((a, b) => b.time - a.time)
    .map((entry) => entry.row)
}

/** Never invent a historical segment ID for a TomTom observation. */
export function observationFeatures(
  rows: TrafficObservation[] | undefined,
  mode: 'nearby' | 'weather',
  asOf: unknown
): MapResultFeature[] {
  const features: MapResultFeature[] = []
  for (const row of latestObservations(rows, asOf)) {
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

/**
 * Stored observation coordinates, drawn separately from road lines. Only
 * observations that also returned road geometry get a probe point: the
 * others are already drawn at that same coordinate.
 */
export function probeFeatures(
  rows: TrafficObservation[] | undefined,
  asOf: unknown
): MapResultFeature[] {
  const features: MapResultFeature[] = []
  for (const row of latestObservations(rows, asOf)) {
    if (!validGeometry(row.roadGeometry)) continue
    const point = validGeometry(row.coordinates)
    if (!point || point.type !== 'Point') continue
    features.push({
      id: `probe-${row._id}`,
      category: 'probe',
      geometry: point,
      ref: { kind: 'probe', row },
    })
  }
  return features
}

/** A historical segment midpoint passed to Q2 by a link (never derived). */
export function segmentPointFeature(point: {
  segmentID: number
  latitude: number
  longitude: number
  roadname?: string | null
  direction?: string | null
  geometry?: HistoricalGeometry
  source?: 'api' | 'link'
}): MapResultFeature | null {
  // Called with backend geometry or a midpoint carried by a Trends link.
  const geometry = validGeometry({
    type: 'Point',
    coordinates: [point.longitude, point.latitude],
  })
  if (!geometry) return null
  return {
    id: `segment-${point.segmentID}`,
    category: 'segment',
    geometry,
    ref: {
      kind: 'segment',
      segmentID: point.segmentID,
      roadname: point.roadname ?? null,
      direction: point.direction ?? null,
      geometry: point.geometry,
      source: point.source ?? 'link',
    },
  }
}

// ---- historical segment extents --------------------------------------------

/**
 * Approximate straight segment between the reported start and end points,
 * or null when either is missing/invalid or both are the same point.
 */
export function approximateSegmentLine(
  geometry: HistoricalGeometry
): LineGeometry | null {
  const start = validGeometry(geometry.startCoordinates)
  const end = validGeometry(geometry.endCoordinates)
  if (!start || !end || start.type !== 'Point' || end.type !== 'Point')
    return null
  const [a, b] = [start.coordinates, end.coordinates]
  if (a[0] === b[0] && a[1] === b[1]) return null
  return { type: 'LineString', coordinates: [a, b] }
}

function rowGeometry(ref: MapFeatureRef): HistoricalGeometry | null {
  switch (ref.kind) {
    case 'nearby':
    case 'weather':
    case 'busy':
    case 'change':
      return ref.row
    case 'segment':
      return ref.geometry ?? null
    default:
      return null
  }
}

/**
 * Adds a dashed approximate extent line under each historical midpoint
 * feature whose row carries start/end points. Midpoints stay the click
 * target; TomTom features are never changed.
 */
export function withSegmentExtents(
  features: MapResultFeature[]
): MapResultFeature[] {
  const extents: MapResultFeature[] = []
  for (const feature of features) {
    if (feature.approximate || feature.geometry.type !== 'Point') continue
    const geometry = rowGeometry(feature.ref)
    const line = geometry ? approximateSegmentLine(geometry) : null
    if (!line) continue
    extents.push({
      ...feature,
      id: `${feature.id}-extent`,
      geometry: line,
      approximate: true,
      targetId: feature.id,
    })
  }
  return [...extents, ...features]
}

/** Whether any feature in a set has an approximate extent available. */
export function hasSegmentExtents(features: MapResultFeature[]): boolean {
  return features.some((f) => {
    const geometry = rowGeometry(f.ref)
    return geometry !== null && approximateSegmentLine(geometry) !== null
  })
}

/** Q3: ranked segments, only those whose response row has a midpoint. */
export function busyFeatures(
  rows: BusySegment[],
  range: DateRange
): MapResultFeature[] {
  const out: MapResultFeature[] = []
  rows.forEach((row, index) => {
    const geometry = validGeometry(row.coordinates)
    if (!geometry || geometry.type !== 'Point') return
    out.push({
      id: `busy-${row.segmentID}`,
      category: 'busy',
      geometry,
      ref: { kind: 'busy', row, rank: index + 1, range },
    })
  })
  return out
}

/** Q4: increases and decreases, only rows whose response has a midpoint. */
export function changeFeatures(
  data: VolumeChangesResponse,
  range?: DateRange
): MapResultFeature[] {
  const out: MapResultFeature[] = []
  const add = (row: VolumeChange, category: 'increase' | 'decrease') => {
    const geometry = validGeometry(row.coordinates)
    if (!geometry || geometry.type !== 'Point') return
    out.push({
      id: `change-${row.segmentID}`,
      category,
      geometry,
      ref: { kind: 'change', row, range },
    })
  }
  data.largestIncreases.forEach((row) => add(row, 'increase'))
  data.largestDecreases.forEach((row) => add(row, 'decrease'))
  return out
}

/** Bounds of all feature coordinates, or null when there are none. */
export function featureBounds(
  features: MapResultFeature[]
): [[number, number], [number, number]] | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const f of features) {
    const points =
      f.geometry.type === 'Point'
        ? [f.geometry.coordinates]
        : f.geometry.coordinates
    for (const [x, y] of points) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  return Number.isFinite(minX)
    ? [
        [minX, minY],
        [maxX, maxY],
      ]
    : null
}

let webglSupport: boolean | undefined
/** Feature-detects WebGL once, so cards can hide map-only controls. */
export function isWebGLAvailable(): boolean {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement('canvas')
      webglSupport = Boolean(
        canvas.getContext('webgl2') ?? canvas.getContext('webgl')
      )
    } catch {
      webglSupport = false
    }
  }
  return webglSupport
}
