import { describe, expect, it } from 'vitest'
import { trendsLinkSearch } from '@/lib/links'
import {
  WEATHER_MAX_MILES,
  initialWeatherForm,
  metersToMilesInput,
  validateBusyForm,
  validateNearbyForm,
  validateWeatherForm,
  weatherFormMeters,
  weatherRadiusMeters,
} from './query-forms'

const loop = { latitude: '41.8819', longitude: '-87.6278' }

describe('Q6 radius: miles in the form, meters at the API boundary', () => {
  it('shows the 5,000 m default as miles', () => {
    expect(initialWeatherForm({ radiusMeters: 5000 }).radiusMiles).toBe('3.11')
  })
  it('converts miles to whole meters within the API bounds', () => {
    expect(weatherRadiusMeters('1')).toBe(1609)
    expect(weatherRadiusMeters(String(WEATHER_MAX_MILES))).toBeLessThanOrEqual(
      50000
    )
    expect(weatherRadiusMeters('31.07')).toBeNull()
    expect(weatherRadiusMeters('0')).toBeNull()
    expect(metersToMilesInput(1609.344)).toBe('1')
  })
  it('sends radiusMeters and validates the limit', () => {
    const ok = validateWeatherForm({ ...loop, radiusMiles: '1', limit: '10' })
    expect(ok.params).toEqual({
      latitude: 41.8819,
      longitude: -87.6278,
      radiusMeters: 1609,
      limit: 10,
    })
    const bad = validateWeatherForm({
      ...loop,
      radiusMiles: '40',
      limit: '1.5',
    })
    expect(bad.params).toBeNull()
    expect(bad.errors.radiusMiles).toMatch(/at most/)
    expect(bad.errors.limit).toBe('Max ranked segments must be a whole number.')
  })
})

describe('field-specific validation messages', () => {
  it('reports missing and out-of-range coordinates', () => {
    const missing = validateNearbyForm({
      latitude: '',
      longitude: '',
      radiusMiles: '',
    })
    expect(missing.errors).toMatchObject({
      latitude: 'Latitude is required.',
      longitude: 'Longitude is required.',
      radiusMiles: 'Radius is required.',
    })
    const range = validateWeatherForm({
      latitude: '95',
      longitude: '-200',
      radiusMiles: '1',
      limit: '10',
    })
    expect(range.errors.latitude).toBe('Latitude must be between -90 and 90.')
    expect(range.errors.longitude).toBe(
      'Longitude must be between -180 and 180.'
    )
  })
  it('keeps Q1/Q3 to the Chicago area the API accepts', () => {
    const r = validateNearbyForm({
      latitude: '40.7',
      longitude: '-74',
      radiusMiles: '1',
    })
    expect(r.errors.latitude).toMatch(/Chicago area/)
  })
  it('checks required and ordered dates', () => {
    const r = validateBusyForm({
      ...loop,
      radiusMiles: '5',
      startDate: '',
      endDate: '2026-10-01',
    })
    expect(r.errors.startDate).toBe('Start date is required.')
    const order = validateBusyForm({
      ...loop,
      radiusMiles: '5',
      startDate: '2026-10-10',
      endDate: '2026-10-01',
    })
    expect(order.errors.endDate).toMatch(/after the start date/)
  })
})

describe('Trends links', () => {
  it('carry the midpoint only when the source provides one', () => {
    expect(
      trendsLinkSearch({
        segmentID: -1,
        range: { startDate: '2026-10-01', endDate: '2026-10-10' },
        coordinates: { type: 'Point', coordinates: [-87.63, 41.89] },
        roadname: 'OHIO',
        direction: 'EB',
      })
    ).toEqual({
      segmentID: -1,
      startDate: '2026-10-01',
      endDate: '2026-10-10',
      latitude: 41.89,
      longitude: -87.63,
      roadName: 'OHIO',
      direction: 'EB',
    })
    const noPoint = trendsLinkSearch({ segmentID: 7 })
    expect(noPoint.latitude).toBeUndefined()
    expect(noPoint.startDate).toBe('2026-09-23')
  })
})

describe('Q6 exact radius round trip', () => {
  it('submits exactly 5000 m when the miles text is untouched', () => {
    const form = initialWeatherForm({
      latitude: 41.8819,
      longitude: -87.6278,
      radiusMeters: 5000,
      limit: 10,
    })
    expect(form.radiusMiles).toBe('3.11')
    expect(validateWeatherForm(form).params?.radiusMeters).toBe(5000)
    expect(weatherFormMeters(form)).toBe(5000)
  })
  it('converts again once the user edits the radius', () => {
    const form = initialWeatherForm({ radiusMeters: 5000 })
    const edited = { ...form, radiusMiles: '3.2' }
    expect(validateWeatherForm(edited).params?.radiusMeters).toBe(5150)
    // Typing the same text back restores the exact value.
    expect(weatherFormMeters({ ...edited, radiusMiles: '3.11' })).toBe(5000)
  })
})

describe('Trends links with API geometry', () => {
  it('carries a Q3/Q4 row midpoint once the API provides it', () => {
    const s = trendsLinkSearch({
      segmentID: 9,
      coordinates: { type: 'Point', coordinates: [-87.6, 41.9] },
    })
    expect([s.latitude, s.longitude]).toEqual([41.9, -87.6])
  })
})
