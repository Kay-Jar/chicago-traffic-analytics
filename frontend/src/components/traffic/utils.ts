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
  if (!start.trim()) errors.start = 'Start date is required.'
  else if (!isValidIsoDate(start))
    errors.start = 'Enter a valid start date (YYYY-MM-DD).'
  if (!end.trim()) errors.end = 'End date is required.'
  else if (!isValidIsoDate(end))
    errors.end = 'Enter a valid end date (YYYY-MM-DD).'
  if (!errors.start && !errors.end && start >= end) {
    errors.end =
      'End date must be after the start date (the end date is exclusive).'
  }
  return errors
}

function coordinateError(
  label: 'Latitude' | 'Longitude',
  raw: string,
  limit: number,
  chicago: [number, number] | null
): string | undefined {
  if (!raw.trim()) return `${label} is required.`
  const n = parseNumber(raw)
  if (n === null) return `${label} must be a number.`
  if (n < -limit || n > limit)
    return `${label} must be between -${limit} and ${limit}.`
  if (chicago && (n < chicago[0] || n > chicago[1]))
    return `This query only covers the Chicago area: ${label.toLowerCase()} ${chicago[0]} to ${chicago[1]}.`
  return undefined
}

/**
 * Coordinate checks in order: required, numeric, global range, then (for
 * Q1/Q3, whose API rejects other points) the approximate Chicago bounds.
 */
export function validateChicagoPoint(
  latitude: string,
  longitude: string,
  strictBounds: boolean
): { latitude?: string; longitude?: string } {
  const b = CHICAGO_BOUNDS
  return {
    latitude: coordinateError(
      'Latitude',
      latitude,
      90,
      strictBounds ? [b.minLatitude, b.maxLatitude] : null
    ),
    longitude: coordinateError(
      'Longitude',
      longitude,
      180,
      strictBounds ? [b.minLongitude, b.maxLongitude] : null
    ),
  }
}

/** Whole number within [min, max]; '' is reported as missing. */
export function integerError(
  label: string,
  raw: string,
  min: number,
  max: number
): string | undefined {
  if (!raw.trim()) return `${label} is required.`
  const n = Number(raw)
  if (!Number.isInteger(n)) return `${label} must be a whole number.`
  if (n < min || n > max) return `${label} must be from ${min} to ${max}.`
  return undefined
}

export function hasErrors(errors: Record<string, string | undefined>) {
  return Object.values(errors).some(Boolean)
}
