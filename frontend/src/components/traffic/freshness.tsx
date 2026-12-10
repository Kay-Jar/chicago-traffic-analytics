import { Clock, Radar } from 'lucide-react'
import { type ObservationRange } from '@/lib/api/types'
import { formatDateTime, formatRelative, timestampRange } from '@/lib/format'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

/**
 * Status of the optional on-demand TomTom sampling step (POST /api/traffic)
 * that runs before Q1/Q6. It concerns only the selected point and says
 * nothing about how old the observations in the results are.
 */
export function SamplingStatus({
  message,
  busy,
}: {
  message: string | null
  busy?: boolean
}) {
  if (!message) return null
  return (
    <Alert role='status' aria-live='polite' aria-busy={busy}>
      <Radar />
      <AlertTitle>On-demand sampling at the selected point</AlertTitle>
      <AlertDescription>
        <p>{message}</p>
        <p className='text-xs'>
          This step only concerns the TomTom observation for your selected
          point. The results below can include older stored observations; check
          the observation time range shown with them.
        </p>
      </AlertDescription>
    </Alert>
  )
}

type RangeSource = {
  /** Proposed backend field; used when present. */
  range?: ObservationRange
  /** Fallback: timestamps to derive the range from. */
  timestamps: unknown[]
}

function resolveRange({ range, timestamps }: RangeSource) {
  if (range) {
    const fromApi = timestampRange([range.oldest, range.newest])
    if (fromApi) return { ...fromApi, count: range.count }
  }
  const derived = timestampRange(timestamps)
  return derived
    ? { ...derived, count: timestamps.filter((v) => v != null).length }
    : null
}

/**
 * Time ranges of the stored observations behind the primary results and,
 * separately, the standalone TomTom observations. Never describes stored
 * data as live.
 */
export function ObservationAge({
  primary,
  standalone,
  noneMessage,
}: {
  primary: RangeSource
  standalone?: RangeSource
  noneMessage: string
}) {
  const primaryRange = resolveRange(primary)
  const standaloneRange = standalone ? resolveRange(standalone) : null
  return (
    <Alert>
      <Clock />
      <AlertTitle>Age of the traffic observations shown</AlertTitle>
      <AlertDescription>
        <dl className='grid gap-1 sm:grid-cols-[auto_1fr] sm:gap-x-3'>
          <dt className='font-medium text-foreground'>Primary results</dt>
          <dd>
            {primaryRange ? (
              <RangeText range={primaryRange} unit='segment' />
            ) : (
              noneMessage
            )}
          </dd>
          {standalone && (
            <>
              <dt className='font-medium text-foreground'>
                Standalone observations
              </dt>
              <dd>
                {standaloneRange ? (
                  <>
                    <RangeText range={standaloneRange} unit='observation' />{' '}
                    Listed separately below; not part of the primary results.
                  </>
                ) : (
                  'None returned for this area.'
                )}
              </dd>
            </>
          )}
        </dl>
        <p className='text-xs'>
          All times are when stored TomTom recordings were made, not live
          traffic conditions.
        </p>
      </AlertDescription>
    </Alert>
  )
}

function RangeText({
  range,
  unit,
}: {
  range: { oldest: Date; newest: Date; count: number }
  unit: string
}) {
  const plural = range.count === 1 ? unit : `${unit}s`
  return range.oldest.getTime() === range.newest.getTime() ? (
    <>
      {range.count} {plural}, recorded <Stamp date={range.newest} />.
    </>
  ) : (
    <>
      {range.count} {plural}, recorded between <Stamp date={range.oldest} /> and{' '}
      <Stamp date={range.newest} />.
    </>
  )
}

function Stamp({ date }: { date: Date }) {
  const iso = date.toISOString()
  return (
    <time dateTime={iso} title={`UTC: ${iso}`} className='font-medium'>
      {formatDateTime(iso)}{' '}
      <span className='font-normal'>({formatRelative(iso)})</span>
    </time>
  )
}
