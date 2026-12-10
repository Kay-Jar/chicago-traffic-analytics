import { describe, expect, it } from 'vitest'
import { type NearbyResponse, type TrafficObservation } from '@/lib/api/types'
import {
  approximateSegmentLine,
  busyFeatures,
  changeFeatures,
  hasSegmentExtents,
  latestObservations,
  withSegmentExtents,
  nearbyFeatures,
  probeFeatures,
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
  it('keeps valid older observations (no age cutoff) but omits future and malformed timestamps', () => {
    // The 90-minute cutoff was removed on purpose: stored observations of any
    // age stay eligible; only timestamps after asOf or unparseable ones drop.
    const rows = [
      { $date: '2026-12-05T01:00:00Z' }, // 2 h before asOf: kept
      { $date: '2026-12-05T03:01:00Z' }, // after asOf: dropped
      'invalid', // malformed: dropped
    ].map((query_timestamp) => ({ ...observation, query_timestamp }))
    const features = observationFeatures(rows, 'weather', asOf)
    expect(features).toHaveLength(1)
    expect(
      features[0].ref.kind === 'observation' &&
        features[0].ref.row.query_timestamp
    ).toEqual({ $date: '2026-12-05T01:00:00Z' })
  })
  it('keeps observations recorded days earlier at other locations', () => {
    const old = {
      ...observation,
      _id: 'days-old',
      coordinates: {
        type: 'Point' as const,
        coordinates: [-87.6, 41.9] as [number, number],
      },
      query_timestamp: { $date: '2026-11-28T12:00:00Z' },
    }
    const ids = observationFeatures([observation, old], 'nearby', asOf).map(
      (f) => f.id
    )
    expect(ids).toContain('tomtom-days-old')
    expect(ids).toContain('tomtom-unmatched')
  })
  it('omits every observation when asOf itself is malformed', () => {
    expect(observationFeatures([observation], 'nearby', 'not a date')).toEqual(
      []
    )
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

describe('observation table/map ordering and probe points', () => {
  const at = (id: string, time: string, lon: number): TrafficObservation => ({
    ...observation,
    _id: id,
    coordinates: { type: 'Point', coordinates: [lon, 41.96] },
    query_timestamp: { $date: time },
  })
  it('lists the latest observation per location, newest first', () => {
    const rows = [
      at('a-old', '2026-12-05T01:00:00Z', -87.7),
      at('a-new', '2026-12-05T02:00:00Z', -87.7),
      at('b', '2026-12-05T02:30:00Z', -87.6),
    ]
    expect(latestObservations(rows, asOf).map((r) => r._id)).toEqual([
      'b',
      'a-new',
    ])
  })
  it('adds probe points only for observations that also have a road line', () => {
    const noLine = { ...at('c', '2026-12-05T02:40:00Z', -87.5) }
    noLine.roadGeometry = null
    const probes = probeFeatures(
      [at('d', '2026-12-05T02:45:00Z', -87.4), noLine],
      asOf
    )
    expect(probes.map((p) => p.id)).toEqual(['probe-d'])
    expect(probes[0].geometry.type).toBe('Point')
    expect(probes[0].category).toBe('probe')
  })
})

describe('historical segment geometry', () => {
  const start = {
    type: 'Point' as const,
    coordinates: [-87.63, 41.89] as [number, number],
  }
  const end = {
    type: 'Point' as const,
    coordinates: [-87.62, 41.89] as [number, number],
  }
  const mid = {
    type: 'Point' as const,
    coordinates: [-87.625, 41.89] as [number, number],
  }

  it('joins start and end only when both are valid and distinct', () => {
    expect(
      approximateSegmentLine({ startCoordinates: start, endCoordinates: end })
    ).toEqual({
      type: 'LineString',
      coordinates: [start.coordinates, end.coordinates],
    })
    expect(approximateSegmentLine({ startCoordinates: start })).toBeNull()
    expect(
      approximateSegmentLine({ startCoordinates: start, endCoordinates: start })
    ).toBeNull()
  })

  it('adds dashed extents for historical rows but never for TomTom observations', () => {
    const features = busyFeatures(
      [
        {
          segmentID: 1,
          roadname: 'A',
          averageVolume: 10,
          coordinates: mid,
          startCoordinates: start,
          endCoordinates: end,
        },
        { segmentID: 2, roadname: 'B', averageVolume: 9 }, // no coordinates: not plotted
      ],
      { startDate: '2026-10-01', endDate: '2026-10-15' }
    )
    expect(features.map((f) => f.id)).toEqual(['busy-1'])
    expect(features[0].ref.kind === 'busy' && features[0].ref.rank).toBe(1)
    const withLines = withSegmentExtents([
      ...features,
      ...observationFeatures([observation], 'nearby', asOf),
    ])
    const extents = withLines.filter((f) => f.approximate)
    expect(extents.map((f) => f.targetId)).toEqual(['busy-1'])
    expect(hasSegmentExtents(features)).toBe(true)
  })

  it('colours volume changes by direction of change', () => {
    const row = {
      segmentID: 5,
      roadname: 'C',
      direction: 'NB',
      fromSegment: null,
      toSegment: null,
      average1: 1,
      average2: 2,
      records1: 3,
      records2: 4,
      coordinates: mid,
    }
    const features = changeFeatures({
      period1: { start: null, endExclusive: null },
      period2: { start: null, endExclusive: null },
      metric: '',
      comparableSegments: 2,
      largestIncreases: [{ ...row, percentageChange: 100 }],
      largestDecreases: [
        { ...row, segmentID: 6, percentageChange: -50, coordinates: null },
      ],
    })
    expect(features.map((f) => [f.id, f.category])).toEqual([
      ['change-5', 'increase'],
    ])
  })
})
