import {
  type NearbyResponse,
  type WeatherConditionsResponse,
} from '@/lib/api/types'
import { formatDateTime, formatMph, formatPercent } from '@/lib/format'
import { observationFeatures, observationSlowdown } from './map-data'

/** Accessible alternative for raw TomTom lines, even when no historical row matched. */
export function ObservationList({
  data,
}: {
  data: NearbyResponse | WeatherConditionsResponse | undefined
}) {
  if (!data) return null
  if (!Array.isArray(data.trafficObservations))
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        This API version does not expose standalone TomTom observations yet. The
        map can currently show historical associations only.
      </p>
    )
  const features = observationFeatures(
    data.trafficObservations,
    'nearby',
    data.asOf
  )
  return (
    <section aria-label='Standalone TomTom observations' className='space-y-3'>
      <h2 className='text-lg font-semibold'>
        TomTom observations ({features.length})
      </h2>
      <p className='text-sm text-muted-foreground'>
        These observations are independent of historical matches. Road lines are
        drawn only from returned TomTom geometry.
      </p>
      {features.length === 0 ? (
        <p>
          No recent TomTom observations with usable locations were returned.
        </p>
      ) : (
        <div className='overflow-x-auto rounded-md border'>
          <table className='w-full text-left text-sm'>
            <caption className='sr-only'>
              Standalone TomTom observations
            </caption>
            <thead>
              <tr>
                {[
                  'Observation',
                  'Current speed',
                  'Free-flow speed',
                  'Slowdown',
                  'Fetched',
                  'Geometry',
                ].map((label) => (
                  <th key={label} className='p-3'>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {features.map((feature) => {
                if (feature.ref.kind !== 'observation') return null
                const row = feature.ref.row
                return (
                  <tr key={feature.id} className='border-t'>
                    <td className='max-w-56 p-3 break-all'>{row._id}</td>
                    <td className='p-3'>{formatMph(row.currentSpeed)}</td>
                    <td className='p-3'>{formatMph(row.freeFlowSpeed)}</td>
                    <td className='p-3'>
                      {formatPercent(observationSlowdown(row))}
                    </td>
                    <td className='p-3'>
                      {formatDateTime(row.query_timestamp)}
                    </td>
                    <td className='p-3'>
                      {feature.geometry.type === 'LineString'
                        ? 'TomTom road path'
                        : 'Requested probe point'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
