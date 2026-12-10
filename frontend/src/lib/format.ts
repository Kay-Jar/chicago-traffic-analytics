import { parseEJsonDate, toNumber } from './api/ejson'
import { type NwsQuantity } from './api/types'

/** Placeholder for any value the API did not report. Never zero. */
export const MISSING = '—'

const CHICAGO_TZ = 'America/Chicago'

const integerFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})
const oneDecimalFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export function formatInteger(value: unknown): string {
  const n = toNumber(value)
  return n === null ? MISSING : integerFormat.format(n)
}

/** Reported average daily traffic volume. */
export function formatVolume(value: unknown, withUnit = false): string {
  const n = toNumber(value)
  if (n === null) return MISSING
  const text = integerFormat.format(Math.round(n))
  return withUnit ? `${text} vehicles/day` : text
}

export function formatMph(value: unknown): string {
  const n = toNumber(value)
  return n === null ? MISSING : `${oneDecimalFormat.format(n)} mph`
}

export function formatPercent(value: unknown, signed = false): string {
  const n = toNumber(value)
  if (n === null) return MISSING
  const text = `${oneDecimalFormat.format(Math.abs(n))}%`
  if (!signed) return n < 0 ? `-${text}` : text
  if (n > 0) return `+${text}`
  if (n < 0) return `−${text}`
  return text
}

export function formatMeters(value: unknown): string {
  const n = toNumber(value)
  if (n === null) return MISSING
  return n >= 1000
    ? `${oneDecimalFormat.format(n / 1000)} km`
    : `${integerFormat.format(n)} m`
}

/** Distance from meters, miles first with the metric value: "3.11 mi (5 km)". */
export function formatMilesFromMeters(value: unknown): string {
  const n = toNumber(value)
  if (n === null) return MISSING
  const miles = Number((n / 1609.344).toFixed(2))
  return `${miles} mi (${formatMeters(n)})`
}

/** Live timestamps: shown in Chicago local time with zone. */
export function formatDateTime(value: unknown): string {
  const date = parseEJsonDate(value)
  if (!date) return MISSING
  return date.toLocaleString('en-US', {
    timeZone: CHICAGO_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })
}

/** Historical dataset timestamps are calendar dates stored at UTC midnight. */
export function formatDate(value: unknown): string {
  const date = value instanceof Date ? value : parseEJsonDate(value)
  if (!date) return MISSING
  return date.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** ISO timestamp for title attributes, so the raw value is preserved. */
export function isoOrNull(value: unknown): string | undefined {
  const date = parseEJsonDate(value)
  return date ? date.toISOString() : undefined
}

/** "Sep 23, 2026 – Oct 28, 2026" from a start and an exclusive end. */
export function formatExclusiveRange(start: unknown, endExclusive: unknown) {
  const s = start instanceof Date ? start : parseEJsonDate(start)
  const e =
    endExclusive instanceof Date ? endExclusive : parseEJsonDate(endExclusive)
  if (!s || !e) return MISSING
  const lastIncluded = new Date(e.getTime() - 24 * 60 * 60 * 1000)
  return `${formatDate(s)} – ${formatDate(lastIncluded)}`
}

/** Minutes between a timestamp and now, or null. */
export function minutesAgo(value: unknown, now = Date.now()): number | null {
  const date = parseEJsonDate(value)
  if (!date) return null
  return Math.max(0, Math.round((now - date.getTime()) / 60000))
}

/** Compact relative age: "just now", "12 min ago", "3 h ago", "4 d ago". */
export function formatRelative(value: unknown, now = Date.now()): string {
  const minutes = minutesAgo(value, now)
  if (minutes === null) return MISSING
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}

/** Oldest and newest of a set of timestamps; null when none are valid. */
export function timestampRange(
  values: unknown[]
): { oldest: Date; newest: Date } | null {
  let oldest: Date | null = null
  let newest: Date | null = null
  for (const value of values) {
    const date = parseEJsonDate(value)
    if (!date) continue
    if (!oldest || date < oldest) oldest = date
    if (!newest || date > newest) newest = date
  }
  return oldest && newest ? { oldest, newest } : null
}

export function monthLabel(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  })
}

// ---- NWS weather quantities -------------------------------------------------
// The backend passes NWS values through with their unit codes. We convert to
// US customary units to sit alongside mph speeds; null stays null.

function unitOf(q: NwsQuantity): string {
  return (q?.unitCode ?? '').replace(/^wmoUnit:/, '')
}

export function formatTemperature(q: NwsQuantity): string {
  const v = toNumber(q?.value)
  if (v === null) return MISSING
  const unit = unitOf(q)
  if (unit === 'degC') return `${integerFormat.format((v * 9) / 5 + 32)} °F`
  if (unit === 'degF') return `${integerFormat.format(v)} °F`
  return `${oneDecimalFormat.format(v)} ${unit}`.trim()
}

export function formatWind(q: NwsQuantity): string {
  const v = toNumber(q?.value)
  if (v === null) return MISSING
  const unit = unitOf(q)
  if (unit === 'km_h-1') return `${integerFormat.format(v * 0.621371)} mph`
  if (unit === 'm_s-1') return `${integerFormat.format(v * 2.23694)} mph`
  return `${oneDecimalFormat.format(v)} ${unit}`.trim()
}

export function formatVisibility(q: NwsQuantity): string {
  const v = toNumber(q?.value)
  if (v === null) return MISSING
  const unit = unitOf(q)
  if (unit === 'm') return `${oneDecimalFormat.format(v / 1609.344)} mi`
  return `${oneDecimalFormat.format(v)} ${unit}`.trim()
}

export function formatPrecipitation(q: NwsQuantity): string {
  const v = toNumber(q?.value)
  if (v === null) return MISSING
  const unit = unitOf(q)
  if (unit === 'mm') return `${(v / 25.4).toFixed(2)} in`
  if (unit === 'm') return `${(v / 0.0254).toFixed(2)} in`
  return `${oneDecimalFormat.format(v)} ${unit}`.trim()
}

export function formatHumidity(q: NwsQuantity): string {
  const v = toNumber(q?.value)
  if (v === null) return MISSING
  return `${integerFormat.format(v)}%`
}
