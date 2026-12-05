/**
 * Shared, controlled forms for the three location-based queries (Q1, Q3, Q6).
 * Used by their own pages and by the map workspace on the overview page, so
 * validation and units stay identical. Q1/Q3 take a radius in MILES; Q6 takes
 * a radius in METERS, matching the backend contracts.
 */
import {
  type BusySegmentsParams,
  type NearbyParams,
  type WeatherParams,
} from '@/lib/api/endpoints'
import { DEFAULTS } from '@/lib/defaults'
import { METERS_PER_MILE } from './map/map-data'
import {
  type FieldErrors,
  hasErrors,
  parseNumber,
  validateChicagoPoint,
  validateDateRange,
} from './utils'

export type LocationValues = { latitude: string; longitude: string }

export type NearbyFormValues = LocationValues & { radiusMiles: string }
export type BusyFormValues = NearbyFormValues & {
  startDate: string
  endDate: string
}
export type WeatherFormValues = LocationValues & {
  radiusMeters: string
  limit: string
}

type Validation<V, P> = {
  errors: FieldErrors<keyof V & string>
  params: P | null
}

// ---- initial values ---------------------------------------------------------

const str = (v: number | undefined, fallback: number) => String(v ?? fallback)

export function initialNearbyForm(
  s: Partial<NearbyParams> = {}
): NearbyFormValues {
  const d = DEFAULTS.nearby
  return {
    latitude: str(s.latitude, d.latitude),
    longitude: str(s.longitude, d.longitude),
    radiusMiles: str(s.radiusMiles, d.radiusMiles),
  }
}

export function initialBusyForm(
  s: Partial<BusySegmentsParams> = {}
): BusyFormValues {
  const d = DEFAULTS.busy
  return {
    latitude: str(s.latitude, d.latitude),
    longitude: str(s.longitude, d.longitude),
    radiusMiles: str(s.radiusMiles, d.radiusMiles),
    startDate: s.startDate ?? d.startDate,
    endDate: s.endDate ?? d.endDate,
  }
}

export function initialWeatherForm(
  s: Partial<WeatherParams> = {}
): WeatherFormValues {
  const d = DEFAULTS.weather
  return {
    latitude: str(s.latitude, d.latitude),
    longitude: str(s.longitude, d.longitude),
    radiusMeters: str(s.radiusMeters, d.radiusMeters),
    limit: str(s.limit, d.limit),
  }
}

// ---- validation -------------------------------------------------------------

function radiusMilesError(value: string) {
  const r = parseNumber(value)
  return r === null || r <= 0 || r > 50
    ? 'Radius must be greater than 0 and at most 50 miles.'
    : undefined
}

export function validateNearbyForm(
  v: NearbyFormValues
): Validation<NearbyFormValues, NearbyParams> {
  const errors: FieldErrors<keyof NearbyFormValues & string> = {
    ...validateChicagoPoint(v.latitude, v.longitude, true),
    radiusMiles: radiusMilesError(v.radiusMiles),
  }
  if (hasErrors(errors)) return { errors, params: null }
  return {
    errors,
    params: {
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      radiusMiles: Number(v.radiusMiles),
    },
  }
}

export function validateBusyForm(
  v: BusyFormValues
): Validation<BusyFormValues, BusySegmentsParams> {
  const range = validateDateRange(v.startDate, v.endDate)
  const errors: FieldErrors<keyof BusyFormValues & string> = {
    ...validateChicagoPoint(v.latitude, v.longitude, true),
    radiusMiles: radiusMilesError(v.radiusMiles),
    startDate: range.start,
    endDate: range.end,
  }
  if (hasErrors(errors)) return { errors, params: null }
  return {
    errors,
    params: {
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      radiusMiles: Number(v.radiusMiles),
      startDate: v.startDate,
      endDate: v.endDate,
    },
  }
}

export function validateWeatherForm(
  v: WeatherFormValues
): Validation<WeatherFormValues, WeatherParams> {
  const radius = parseNumber(v.radiusMeters)
  const limit = Number(v.limit)
  const errors: FieldErrors<keyof WeatherFormValues & string> = {
    ...validateChicagoPoint(v.latitude, v.longitude, false),
    radiusMeters:
      radius === null || radius < 1 || radius > 50000
        ? 'Radius must be between 1 and 50,000 meters.'
        : undefined,
    limit:
      !Number.isInteger(limit) || limit < 1 || limit > 100
        ? 'Enter a whole number from 1 to 100.'
        : undefined,
  }
  if (hasErrors(errors)) return { errors, params: null }
  return {
    errors,
    params: {
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      radiusMeters: radius!,
      limit,
    },
  }
}

// ---- map helpers ------------------------------------------------------------

/** The form's location as numbers, or null while it is incomplete/invalid. */
export function formLocation(v: LocationValues) {
  const latitude = parseNumber(v.latitude)
  const longitude = parseNumber(v.longitude)
  if (latitude === null || longitude === null) return null
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}

export function milesToMeters(value: string): number | null {
  const r = parseNumber(value)
  return r !== null && r > 0 && r <= 50 ? r * METERS_PER_MILE : null
}

export function metersValue(value: string): number | null {
  const r = parseNumber(value)
  return r !== null && r >= 1 && r <= 50000 ? r : null
}
