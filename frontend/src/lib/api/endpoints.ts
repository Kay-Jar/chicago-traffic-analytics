import { queryOptions } from '@tanstack/react-query'
import { apiGet } from './client'
import {
  type BusySegment,
  type DirectionalComparisonResponse,
  type HistoricalTrendsResponse,
  type NearbyResponse,
  type VolumeChangesResponse,
  type WeatherConditionsResponse,
} from './types'

export type NearbyParams = {
  latitude: number
  longitude: number
  radiusMiles: number
}

export type HistoricalTrendsParams = {
  segmentID: number
  startDate: string
  endDate: string
}

export type BusySegmentsParams = NearbyParams & {
  startDate: string
  endDate: string
}

export type VolumeChangesParams = {
  start1: string
  end1: string
  start2: string
  end2: string
  limit: number
}

export type DirectionalParams = {
  roadName: string
  startDate: string
  endDate: string
}

export type WeatherParams = {
  latitude: number
  longitude: number
  radiusMeters: number
  limit: number
}

// Live-data endpoints (Q1, Q6) go stale quickly; historical ones do not.
const LIVE_STALE_MS = 60 * 1000
const HISTORICAL_STALE_MS = 10 * 60 * 1000

export const nearbyQuery = (params: NearbyParams) =>
  queryOptions({
    queryKey: ['traffic-nearby', params],
    queryFn: ({ signal }) =>
      apiGet<NearbyResponse>('/api/traffic-nearby', params, signal),
    staleTime: LIVE_STALE_MS,
  })

export const historicalTrendsQuery = (params: HistoricalTrendsParams) =>
  queryOptions({
    queryKey: ['historical-trends', params],
    queryFn: ({ signal }) =>
      apiGet<HistoricalTrendsResponse>(
        '/api/traffic/historical-trends',
        params,
        signal
      ),
    staleTime: HISTORICAL_STALE_MS,
  })

export const busySegmentsQuery = (params: BusySegmentsParams) =>
  queryOptions({
    queryKey: ['busy-segments', params],
    queryFn: ({ signal }) =>
      apiGet<BusySegment[]>('/api/traffic-busy-segments', params, signal),
    staleTime: HISTORICAL_STALE_MS,
  })

export const volumeChangesQuery = (params: VolumeChangesParams) =>
  queryOptions({
    queryKey: ['volume-changes', params],
    queryFn: ({ signal }) =>
      apiGet<VolumeChangesResponse>(
        '/api/traffic/volume-changes',
        params,
        signal
      ),
    staleTime: HISTORICAL_STALE_MS,
  })

export const directionalQuery = (params: DirectionalParams) =>
  queryOptions({
    queryKey: ['directional-comparison', params],
    queryFn: ({ signal }) =>
      apiGet<DirectionalComparisonResponse>(
        '/api/traffic/directional-comparison',
        params,
        signal
      ),
    staleTime: HISTORICAL_STALE_MS,
  })

export const weatherQuery = (params: WeatherParams) =>
  queryOptions({
    queryKey: ['weather-conditions', params],
    queryFn: ({ signal }) =>
      apiGet<WeatherConditionsResponse>(
        '/api/traffic/weather-conditions',
        params,
        signal
      ),
    staleTime: LIVE_STALE_MS,
  })
