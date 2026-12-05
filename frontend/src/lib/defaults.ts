/**
 * Demo defaults. Historical data currently spans 2026-09-23 through
 * 2026-10-28, and every historical range uses an EXCLUSIVE end date, so the
 * full span is startDate=2026-09-23, endDate=2026-10-29.
 */
export const DATA_FIRST_DAY = '2026-09-23'
export const DATA_END_EXCLUSIVE = '2026-10-29'

/** Downtown Chicago (Loop). */
const DEFAULT_LOCATION = { latitude: 41.8819, longitude: -87.6278 }

/** Backend bounds check for Q1/Q3 (approximate Chicago area). */
export const CHICAGO_BOUNDS = {
  minLatitude: 41.6,
  maxLatitude: 42.1,
  minLongitude: -88.0,
  maxLongitude: -87.5,
}

export const PRESET_LOCATIONS = [
  { name: 'The Loop', latitude: 41.8819, longitude: -87.6278 },
  {
    name: 'N Michigan Ave & E Chicago Ave',
    latitude: 41.8967,
    longitude: -87.6241,
  },
  {
    name: 'N Ashland Ave & W Division St',
    latitude: 41.9034,
    longitude: -87.6674,
  },
  {
    name: 'N Western Ave & W Belmont Ave',
    latitude: 41.9395,
    longitude: -87.688,
  },
  {
    name: 'S Columbus Dr & E Roosevelt Rd',
    latitude: 41.8675,
    longitude: -87.6203,
  },
] as const

export const DEFAULTS = {
  nearby: { ...DEFAULT_LOCATION, radiusMiles: 1 },
  trends: { startDate: DATA_FIRST_DAY, endDate: DATA_END_EXCLUSIVE },
  busy: {
    ...DEFAULT_LOCATION,
    radiusMiles: 5,
    startDate: DATA_FIRST_DAY,
    endDate: DATA_END_EXCLUSIVE,
  },
  // Two equal 16-day windows within the available span.
  volumeChanges: {
    start1: DATA_FIRST_DAY,
    end1: '2026-10-09',
    start2: '2026-10-13',
    end2: DATA_END_EXCLUSIVE,
    limit: 10,
  },
  // Road names are stored without suffixes, e.g. WESTERN, ASHLAND, PULASKI.
  directional: {
    roadName: 'WESTERN',
    startDate: DATA_FIRST_DAY,
    endDate: DATA_END_EXCLUSIVE,
  },
  weather: { ...DEFAULT_LOCATION, radiusMeters: 5000, limit: 10 },
} as const
