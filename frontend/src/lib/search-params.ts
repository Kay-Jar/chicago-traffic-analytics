/**
 * Lenient parsers for URL search params. Invalid values become undefined, so
 * a hand-edited URL never crashes a page; the form simply falls back to its
 * demo default and the query does not run until submitted.
 */

function optNumber(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined
}

function optInteger(value: unknown): number | undefined {
  const n = optNumber(value)
  return n !== undefined && Number.isInteger(n) ? n : undefined
}

function optDate(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : undefined
}

function optString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export type NearbySearch = {
  latitude?: number
  longitude?: number
  radiusMiles?: number
}

export type TrendsSearch = {
  segmentID?: number
  startDate?: string
  endDate?: string
}

export type BusySearch = NearbySearch & { startDate?: string; endDate?: string }

export type VolumeChangesSearch = {
  start1?: string
  end1?: string
  start2?: string
  end2?: string
  limit?: number
}

export type DirectionalSearch = {
  roadName?: string
  startDate?: string
  endDate?: string
}

export type WeatherSearch = {
  latitude?: number
  longitude?: number
  radiusMeters?: number
  limit?: number
}

type Raw = Record<string, unknown>

export const parseNearbySearch = (s: Raw): NearbySearch => ({
  latitude: optNumber(s.latitude),
  longitude: optNumber(s.longitude),
  radiusMiles: optNumber(s.radiusMiles),
})

export const parseTrendsSearch = (s: Raw): TrendsSearch => ({
  segmentID: optInteger(s.segmentID),
  startDate: optDate(s.startDate),
  endDate: optDate(s.endDate),
})

export const parseBusySearch = (s: Raw): BusySearch => ({
  ...parseNearbySearch(s),
  startDate: optDate(s.startDate),
  endDate: optDate(s.endDate),
})

export const parseVolumeChangesSearch = (s: Raw): VolumeChangesSearch => ({
  start1: optDate(s.start1),
  end1: optDate(s.end1),
  start2: optDate(s.start2),
  end2: optDate(s.end2),
  limit: optInteger(s.limit),
})

export const parseDirectionalSearch = (s: Raw): DirectionalSearch => ({
  roadName: optString(s.roadName),
  startDate: optDate(s.startDate),
  endDate: optDate(s.endDate),
})

export const parseWeatherSearch = (s: Raw): WeatherSearch => ({
  latitude: optNumber(s.latitude),
  longitude: optNumber(s.longitude),
  radiusMeters: optNumber(s.radiusMeters),
  limit: optInteger(s.limit),
})
