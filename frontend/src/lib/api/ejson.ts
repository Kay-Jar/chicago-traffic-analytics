/**
 * Helpers for MongoDB Extended JSON as produced by `bson.json_util.dumps`
 * (relaxed mode). Every helper returns `null` for missing or unparseable
 * input — callers must render null as "not available", never as zero.
 */

export type EJsonDate =
  | { $date: string | number | { $numberLong: string } }
  | string
  | null
  | undefined

export type EJsonNumber =
  | number
  | { $numberDouble: string }
  | { $numberInt: string }
  | { $numberLong: string }
  | null
  | undefined

export function parseEJsonDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null
  let raw: unknown = value
  if (typeof value === 'object' && '$date' in value) {
    raw = (value as { $date: unknown }).$date
    if (raw && typeof raw === 'object' && '$numberLong' in raw) {
      raw = Number((raw as { $numberLong: string }).$numberLong)
    }
  }
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'object') {
    for (const key of ['$numberDouble', '$numberInt', '$numberLong']) {
      if (key in value) {
        const parsed = Number((value as Record<string, string>)[key])
        return Number.isFinite(parsed) ? parsed : null
      }
    }
  }
  return null
}
