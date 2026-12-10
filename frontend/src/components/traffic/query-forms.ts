/**
 * Shared, controlled forms for the three location-based queries (Q1, Q3, Q6).
 * Used by their own pages and by the map workspace on the overview page, so
 * validation and units stay identical. Every form takes its radius in MILES;
 * Q6's backend contract uses meters, so it is converted at submission.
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
  integerError,
} from './utils'

export type LocationValues = { latitude: string; longitude: string }

export type NearbyFormValues = LocationValues & { radiusMiles: string }
export type BusyFormValues = NearbyFormValues & {
  startDate: string
  endDate: string
}
/** Q6 radius is entered in miles and sent to the API as radiusMeters. */
export type WeatherFormValues = LocationValues & {
  radiusMiles: string
  limit: string
  /**
   * The meters the form was opened with (URL or default) and their miles
   * text. While the text is unchanged, those exact meters are submitted, so
   * radiusMeters=5000 round-trips as 5000 rather than 3.11 mi -> 5005 m.
   */
  exactMeters?: { miles: string; meters: number }
}

/** Q6 API bounds for radiusMeters. */
const WEATHER_MIN_METERS = 1
const WEATHER_MAX_METERS = 50000
export const WEATHER_MAX_MILES =
  Math.floor((WEATHER_MAX_METERS / METERS_PER_MILE) * 100) / 100

/** Meters (API) -> miles string for the form, 2 decimals, no trailing zeros. */
export function metersToMilesInput(meters: number): string {
  return String(Number((meters / METERS_PER_MILE).toFixed(2)))
}

/** Meters the form will submit: the exact original value if untouched. */
export function weatherFormMeters(
  v: Pick<WeatherFormValues, 'radiusMiles' | 'exactMeters'>
): number | null {
  if (v.exactMeters && v.radiusMiles.trim() === v.exactMeters.miles)
    return v.exactMeters.meters
  return weatherRadiusMeters(v.radiusMiles)
}

/** Form miles -> whole meters for the Q6 API, or null when out of range. */
export function weatherRadiusMeters(milesInput: string): number | null {
  const miles = parseNumber(milesInput)
  if (miles === null || miles <= 0) return null
  const meters = Math.round(miles * METERS_PER_MILE)
  return meters >= WEATHER_MIN_METERS && meters <= WEATHER_MAX_METERS
    ? meters
    : null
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
  const meters = s.radiusMeters ?? d.radiusMeters
  return {
    latitude: str(s.latitude, d.latitude),
    longitude: str(s.longitude, d.longitude),
    radiusMiles: metersToMilesInput(meters),
    limit: str(s.limit, d.limit),
    exactMeters: { miles: metersToMilesInput(meters), meters },
  }
}

// ---- validation -------------------------------------------------------------

function radiusMilesError(value: string, maxMiles = 50) {
  if (!value.trim()) return 'Radius is required.'
  const r = parseNumber(value)
  if (r === null) return 'Radius must be a number of miles.'
  if (r <= 0 || r > maxMiles)
    return `Radius must be greater than 0 and at most ${maxMiles} miles.`
  return undefined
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
  const radiusMeters = weatherFormMeters(v)
  const errors: FieldErrors<keyof WeatherFormValues & string> = {
    ...validateChicagoPoint(v.latitude, v.longitude, false),
    radiusMiles:
      radiusMilesError(v.radiusMiles, WEATHER_MAX_MILES) ??
      (radiusMeters === null
        ? `Radius must convert to 1–50,000 m (at most ${WEATHER_MAX_MILES} miles).`
        : undefined),
    limit: integerError('Max ranked segments', v.limit, 1, 100),
  }
  if (hasErrors(errors) || radiusMeters === null)
    return { errors, params: null }
  return {
    errors,
    params: {
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      radiusMeters,
      limit: Number(v.limit),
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
