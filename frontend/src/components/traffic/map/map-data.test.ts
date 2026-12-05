import { describe, expect, it } from 'vitest'
import { type NearbyResponse, type TrafficObservation } from '@/lib/api/types'
import {
  nearbyFeatures,
  observationFeatures,
  observationSlowdown,
} from './map-data'

const asOf = '2026-12-05T03:00:00Z'
const observation: TrafficObservation = {
  _id: 'unmatched',
  coordinates: { type: 'Point', coordinates: [-87.7, 41.96] },
  roadGeometry: {
    type: 'LineString',
    coordinates: [
      [-87.708, 41.961],
      [-87.698, 41.961],
    ],
  },
  query_timestamp: { $date: '2026-12-05T02:50:00Z' },
  currentSpeed: 0,
  freeFlowSpeed: 20,
}

describe('standalone TomTom coverage', () => {
  it('draws the actual road path without any historical match', () => {
    const response = {
      asOf,
      results: [],
      trafficObservations: [observation],
    } as unknown as NearbyResponse
    const features = nearbyFeatures(response)
    expect(features).toHaveLength(1)
    expect(features[0].geometry).toEqual(observation.roadGeometry)
    expect(features[0].ref.kind).toBe('observation')
  })
  it('preserves zero speed as a heavy slowdown', () => {
    expect(observationSlowdown(observation)).toBe(100)
    expect(
      observationFeatures([observation], 'weather', asOf)[0].category
    ).toBe('heavy')
  })
  it('does not convert missing speeds into free flow or zero mph', () => {
    const missing = { ...observation, currentSpeed: null }
    expect(observationSlowdown(missing)).toBeNull()
    expect(observationFeatures([missing], 'weather', asOf)[0].category).toBe(
      'unknown'
    )
  })
  it('falls back to the explicitly identified requested probe point', () => {
    expect(
      observationFeatures(
        [{ ...observation, roadGeometry: null }],
        'nearby',
        asOf
      )[0].geometry
    ).toEqual(observation.coordinates)
  })
  it('omits expired, future, and malformed-date observations', () => {
    const rows = [
      '2026-12-05T01:00:00Z',
      '2026-12-05T03:01:00Z',
      'invalid',
    ].map((query_timestamp) => ({ ...observation, query_timestamp }))
    expect(observationFeatures(rows, 'weather', asOf)).toEqual([])
  })
  it('keeps only the freshest observation at each probe location', () => {
    const newer = { ...observation, _id: 'newer', query_timestamp: asOf }
    expect(
      observationFeatures([newer, observation], 'nearby', asOf).map((f) => f.id)
    ).toEqual(['tomtom-newer'])
  })
  it('rejects unusable road and point geometry', () => {
    const bad = {
      ...observation,
      coordinates: null,
      roadGeometry: {
        type: 'LineString' as const,
        coordinates: [
          [999, 41],
          [-87, 41],
        ] as [number, number][],
      },
    }
    expect(observationFeatures([bad], 'weather', asOf)).toEqual([])
  })
  it('supports older API responses without inventing live coverage', () => {
    expect(observationFeatures(undefined, 'nearby', asOf)).toEqual([])
  })
})
