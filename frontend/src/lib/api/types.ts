/**
 * Response shapes of the six read-only traffic endpoints, as serialized by the
 * Flask backend with `bson.json_util` (dates are `{"$date": ...}`).
 * Numeric fields use EJsonNumber and must be read through `toNumber()`.
 */
import { type EJsonDate, type EJsonNumber } from './ejson'

export type GeoPoint = { type: 'Point'; coordinates: [number, number] }

export type Period = { start: EJsonDate; endExclusive: EJsonDate }

/** Approximate association between a live TomTom observation and a segment. */
export type SegmentAssociation = {
  segmentID: number
  roadname?: string | null
  direction?: string | null
  fromSegment?: string | null
  toSegment?: string | null
  relation?: string | null
  distanceFromRequestMeters?: EJsonNumber
  maxDistanceMeters?: EJsonNumber
}

type SegmentIdentity = {
  segmentID: number
  roadname: string | null
  direction: string | null
  fromSegment: string | null
  toSegment: string | null
}

// Q1 — /api/traffic-nearby
export type NearbySegment = SegmentIdentity & {
  coordinates: GeoPoint | null
  vehicleCount: EJsonNumber
  historicalTimestamp: EJsonDate
  currentSpeedMph: EJsonNumber
  freeFlowSpeedMph: EJsonNumber
  trafficTimestamp: EJsonDate
  trafficObservationID: unknown
  association: SegmentAssociation | null
  matchMethod: string | null
}

export type NearbyResponse = {
  trafficObservations?: TrafficObservation[]
  latitude: number
  longitude: number
  radiusMiles: number
  asOf: EJsonDate
  trafficMaxAgeMinutes: number | null // needed null for new implementation 
  nearbySegmentCount: number
  trafficObservationsConsidered: number
  unresolvedTrafficObservations: number
  segmentsWithTrafficAssociation: number
  results: NearbySegment[]
}

// Q2 — /api/traffic/historical-trends
export type MonthlyTrend = {
  year: number
  month: number
  averageVolume: EJsonNumber
  minimumVolume: EJsonNumber
  maximumVolume: EJsonNumber
  observedDays: EJsonNumber
  recordCount: EJsonNumber
  firstRecordDate: EJsonDate
  lastRecordDate: EJsonDate
}

export type HistoricalTrendsResponse = {
  segmentID: number
  period: Period
  metric: string
  monthlyTrends: MonthlyTrend[]
  message?: string
  disclaimer?: string
}

// Q3 — /api/traffic-busy-segments
export type BusySegment = {
  segmentID: number
  roadname: string | null
  averageVolume: EJsonNumber
}

// Q4 — /api/traffic/volume-changes
export type VolumeChange = SegmentIdentity & {
  average1: EJsonNumber
  average2: EJsonNumber
  records1: EJsonNumber
  records2: EJsonNumber
  percentageChange: EJsonNumber
}

export type VolumeChangesResponse = {
  period1: Period
  period2: Period
  metric: string
  comparableSegments: EJsonNumber
  largestIncreases: VolumeChange[]
  largestDecreases: VolumeChange[]
}

// Q5 — /api/traffic/directional-comparison
export type DirectionalAverage = {
  direction: string
  averageVolume: EJsonNumber
  segmentCount: EJsonNumber
  recordCount: EJsonNumber
}

export type DirectionalComparisonResponse = {
  roadname: string
  period: Period
  metric: string
  directionalAverages: DirectionalAverage[]
  comparison: {
    directions: [string, string]
    percentageDifference: EJsonNumber
    busierDirection: string | null
  } | null
  message?: string
}

// Q6 — /api/traffic/weather-conditions
/** Raw NWS quantitative value, e.g. { value: 12.2, unitCode: "wmoUnit:degC" }. */
export type NwsQuantity = {
  value?: EJsonNumber
  unitCode?: string | null
  qualityControl?: string | null
} | null

export type WeatherObservation = {
  stationID: string
  stationName: string | null
  distanceMeters: EJsonNumber
  observation_timestamp: EJsonDate
  query_timestamp: EJsonDate
  temperature: NwsQuantity
  windSpeed: NwsQuantity
  windGust: NwsQuantity
  visibility: NwsQuantity
  precipitationLast3Hours: NwsQuantity
  relHumidity: NwsQuantity
}

export type WeatherConditionSegment = SegmentIdentity & {
  coordinates: GeoPoint | null
  vehicleCount: EJsonNumber
  historicalTimestamp: EJsonDate
  trafficObservationID: unknown
  trafficTimestamp: EJsonDate
  currentSpeedMph: EJsonNumber
  freeFlowSpeedMph: EJsonNumber
  slowdownPercent: EJsonNumber
  association: SegmentAssociation | null
  matchMethod: string | null
  weather: WeatherObservation | null
}

export type WeatherConditionsResponse = {
  trafficObservations?: TrafficObservation[]
  asOf: EJsonDate
  radiusMeters: number
  trafficMaxAgeMinutes: number | null // needed for new implementaion
  weatherMaxAgeMinutes: number
  weatherRadiusMeters: number
  nearbyHistoricalSegments: number
  trafficObservationsConsidered: number
  unresolvedTrafficObservations: number
  totalComparableSegments: number
  results: WeatherConditionSegment[]
  disclaimer?: string
}

/** Stored TomTom data, independent of Chicago historical segment matching. */
export type TrafficObservation = {
  _id: string
  coordinates: GeoPoint | null
  roadGeometry?: { type: 'LineString'; coordinates: [number, number][] } | null
  query_timestamp: EJsonDate
  currentSpeed: EJsonNumber
  freeFlowSpeed: EJsonNumber
  requestedLocationName?: string | null
  roadClosure?: boolean | null
}

export type CollectionResponse = {
  cached: boolean
  observation: TrafficObservation
}
