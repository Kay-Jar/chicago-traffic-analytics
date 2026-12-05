import { toNumber } from '@/lib/api/ejson'
import { CHICAGO_BOUNDS } from '@/lib/defaults'

export type FieldErrors<K extends string> = Partial<Record<K, string>>

/** Accessor helper: missing numbers become undefined so they sort last. */
export function sortableNumber(value: unknown): number | undefined {
  return toNumber(value) ?? undefined
}

/** Shared axis styling: recessive ticks, no axis lines. */
export const axisProps = {
  stroke: 'var(--viz-axis)',
  fontSize: 12,
  tickLine: false,
  axisLine: false,
} as const

export const gridProps = {
  stroke: 'var(--viz-grid)',
  strokeDasharray: '0',
} as const

// ---- validation helpers -----------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** Parses a finite number from a form string; '' -> null. */
export function parseNumber(value: string): number | null {
  if (value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function validateDateRange(
  start: string,
  end: string
): { start?: string; end?: string } {
  const errors: { start?: string; end?: string } = {}
  if (!isValidIsoDate(start)) errors.start = 'Use a valid YYYY-MM-DD date.'
  if (!isValidIsoDate(end)) errors.end = 'Use a valid YYYY-MM-DD date.'
  if (!errors.start && !errors.end && start >= end) {
    errors.end = 'End (exclusive) must be after the start date.'
  }
  return errors
}

export function validateChicagoPoint(
  latitude: string,
  longitude: string,
  strictBounds: boolean
): { latitude?: string; longitude?: string } {
  const errors: { latitude?: string; longitude?: string } = {}
  const lat = parseNumber(latitude)
  const lon = parseNumber(longitude)
  const b = CHICAGO_BOUNDS
  if (lat === null) errors.latitude = 'Enter a latitude.'
  else if (strictBounds && (lat < b.minLatitude || lat > b.maxLatitude))
    errors.latitude = `Must be within the Chicago area (${b.minLatitude}–${b.maxLatitude}).`
  else if (lat < -90 || lat > 90)
    errors.latitude = 'Must be between -90 and 90.'
  if (lon === null) errors.longitude = 'Enter a longitude.'
  else if (strictBounds && (lon < b.minLongitude || lon > b.maxLongitude))
    errors.longitude = `Must be within the Chicago area (${b.minLongitude}–${b.maxLongitude}).`
  else if (lon < -180 || lon > 180)
    errors.longitude = 'Must be between -180 and 180.'
  return errors
}

export function hasErrors(errors: Record<string, string | undefined>) {
  return Object.values(errors).some(Boolean)
}
