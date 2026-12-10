import { pointFromGeoJson } from './api/ejson'
import { DEFAULTS } from './defaults'
import { type TrendsSearch } from './search-params'

export type DateRange = { startDate: string; endDate: string }

/**
 * Search params for a Q2 "Trends" link. Carries the segment, the caller's
 * date range when it has one (otherwise the full data span), and the
 * segment midpoint/label when the caller's response actually included them.
 */
export function trendsLinkSearch({
  segmentID,
  range,
  coordinates,
  roadname,
  direction,
}: {
  segmentID: number
  range?: DateRange
  coordinates?: unknown
  roadname?: string | null
  direction?: string | null
}): TrendsSearch {
  const point = pointFromGeoJson(coordinates)
  return {
    segmentID,
    startDate: range?.startDate ?? DEFAULTS.trends.startDate,
    endDate: range?.endDate ?? DEFAULTS.trends.endDate,
    ...(point ?? {}),
    ...(roadname ? { roadName: roadname } : {}),
    ...(direction ? { direction } : {}),
  }
}

/** Search params for a Q5 "Compare directions" link. */
export function directionalLinkSearch(roadName: string, range?: DateRange) {
  return {
    roadName,
    startDate: range?.startDate ?? DEFAULTS.directional.startDate,
    endDate: range?.endDate ?? DEFAULTS.directional.endDate,
  }
}
