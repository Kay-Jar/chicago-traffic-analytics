import { Link } from '@tanstack/react-router'
import { Compass, LineChart } from 'lucide-react'
import { toNumber } from '@/lib/api/ejson'
import { type HistoricalGeometry } from '@/lib/api/types'
import {
  formatDate,
  formatInteger,
  formatDateTime,
  formatMeters,
  formatMph,
  formatPercent,
  formatTemperature,
  formatVolume,
  formatWind,
  formatRelative,
  minutesAgo,
} from '@/lib/format'
import {
  type DateRange,
  directionalLinkSearch,
  trendsLinkSearch,
} from '@/lib/links'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  LIVE_LABELS,
  approximateSegmentLine,
  type MapResultFeature,
  SLOWDOWN_LABELS,
  classifyLive,
  classifySlowdown,
  observationSlowdown,
} from './map-data'

/** Speeds: an unknown value is never shown as 0 mph. */
function Speed({ value, missing }: { value: unknown; missing: string }) {
  return toNumber(value) === null ? (
    <span className='text-muted-foreground italic'>{missing}</span>
  ) : (
    <span className='font-medium tabular-nums'>{formatMph(value)}</span>
  )
}

function Row({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <>
      <dt className='text-muted-foreground'>{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

function Observed({ value }: { value: unknown }) {
  const age = minutesAgo(value)
  const text = formatDateTime(value)
  return (
    <span>
      {text}
      {age !== null && (
        <span className='text-muted-foreground'>
          {' '}
          ({formatRelative(value)})
        </span>
      )}
    </span>
  )
}

function SegmentHeader({
  roadname,
  direction,
  fromSegment,
  toSegment,
  segmentID,
  badge,
}: {
  roadname: string | null
  direction: string | null
  fromSegment: string | null
  toSegment: string | null
  segmentID: number
  badge: string
}) {
  return (
    <div className='mb-2 pe-5'>
      <p className='font-semibold'>
        {roadname ?? 'Unknown road'}
        {direction && (
          <Badge variant='outline' className='ms-1.5 align-middle'>
            {direction}
          </Badge>
        )}
      </p>
      {(fromSegment || toSegment) && (
        <p className='text-xs text-muted-foreground'>
          {fromSegment || '?'} → {toSegment || '?'}
        </p>
      )}
      <p className='mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground'>
        Segment {segmentID}
        <Badge variant='secondary'>{badge}</Badge>
      </p>
    </div>
  )
}

/** Says what the dashed line is whenever start/end points exist. */
function ExtentNote({ geometry }: { geometry: HistoricalGeometry }) {
  if (!approximateSegmentLine(geometry)) return null
  return (
    <p className='mt-2 text-xs text-muted-foreground'>
      Dashed line: approximate historical segment, a straight line between the
      reported start and end points — not the actual road path.
    </p>
  )
}

function SegmentLinks({
  segmentID,
  roadname,
  direction,
  coordinates,
  range,
}: {
  segmentID: number
  roadname: string | null
  direction: string | null
  coordinates: unknown
  range?: DateRange
}) {
  return (
    <div className='mt-3 flex flex-wrap gap-2'>
      <Button asChild size='sm' variant='outline' className='h-7 text-xs'>
        <Link
          to='/trends'
          search={trendsLinkSearch({
            segmentID,
            range,
            coordinates,
            roadname,
            direction,
          })}
        >
          <LineChart className='size-3.5' />
          View historical trends
        </Link>
      </Button>
      {roadname && (
        <Button asChild size='sm' variant='outline' className='h-7 text-xs'>
          <Link
            to='/directional'
            search={directionalLinkSearch(roadname, range)}
          >
            <Compass className='size-3.5' />
            Compare directions
          </Link>
        </Button>
      )}
    </div>
  )
}

export function SegmentPopup({ feature }: { feature: MapResultFeature }) {
  const { ref } = feature
  if (ref.kind === 'segment') {
    return (
      <div className='text-sm text-popover-foreground'>
        <SegmentHeader
          segmentID={ref.segmentID}
          roadname={ref.roadname}
          direction={ref.direction}
          fromSegment={null}
          toSegment={null}
          badge='Segment midpoint'
        />
        <p className='text-xs text-muted-foreground'>
          {ref.source === 'api'
            ? 'Segment midpoint stored in the historical dataset.'
            : 'Midpoint passed from the query you came from.'}{' '}
          The dataset has no road path for this segment.
        </p>
        {ref.geometry && <ExtentNote geometry={ref.geometry} />}
      </div>
    )
  }
  if (ref.kind === 'observation' || ref.kind === 'probe') {
    const row = ref.row
    return (
      <div className='text-sm text-popover-foreground'>
        <p className='font-semibold'>
          {ref.kind === 'probe'
            ? 'TomTom observation point'
            : 'TomTom road observation'}
        </p>
        <p className='my-2 text-xs text-muted-foreground'>
          {ref.kind === 'probe'
            ? 'Stored coordinate this observation was requested for; its road line is drawn separately'
            : row.roadGeometry
              ? 'Returned road geometry'
              : 'Requested probe location; road geometry unavailable'}
          . Historical matching is not required to display this observation.
          This is a stored recording, not live traffic.
        </p>
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
          <Row label='Recorded speed'>
            <Speed value={row.currentSpeed} missing='Not reported' />
          </Row>
          <Row label='Free-flow speed'>
            <Speed value={row.freeFlowSpeed} missing='Not reported' />
          </Row>
          <Row label='Slowdown'>{formatPercent(observationSlowdown(row))}</Row>
          <Row label='Fetched'>
            <Observed value={row.query_timestamp} />
          </Row>
          <Row label='Road closure'>
            {row.roadClosure === true
              ? 'Yes'
              : row.roadClosure === false
                ? 'No'
                : 'Not reported'}
          </Row>
        </dl>
        <p className='mt-2 text-xs break-all text-muted-foreground'>
          Observation: {row._id}
        </p>
      </div>
    )
  }
  if (ref.kind === 'busy' || ref.kind === 'change') {
    const row = ref.row
    return (
      <div className='text-sm text-popover-foreground'>
        <SegmentHeader
          segmentID={row.segmentID}
          roadname={row.roadname}
          direction={row.direction ?? null}
          fromSegment={row.fromSegment ?? null}
          toSegment={row.toSegment ?? null}
          badge={
            ref.kind === 'busy'
              ? `Rank #${ref.rank}`
              : (toNumber(ref.row.percentageChange) ?? 0) >= 0
                ? 'Increase'
                : 'Decrease'
          }
        />
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
          {ref.kind === 'busy' ? (
            <Row label='Average volume'>
              {formatVolume(ref.row.averageVolume, true)}
            </Row>
          ) : (
            <>
              <Row label='Change'>
                <span className='font-medium tabular-nums'>
                  {formatPercent(ref.row.percentageChange, true)}
                </span>
              </Row>
              <Row label='Period 1'>
                {formatVolume(ref.row.average1, true)} (
                {formatInteger(ref.row.records1)} records)
              </Row>
              <Row label='Period 2'>
                {formatVolume(ref.row.average2, true)} (
                {formatInteger(ref.row.records2)} records)
              </Row>
            </>
          )}
        </dl>
        <ExtentNote geometry={row} />
        <SegmentLinks
          segmentID={row.segmentID}
          roadname={row.roadname}
          direction={row.direction ?? null}
          coordinates={row.coordinates}
          range={ref.range}
        />
      </div>
    )
  }
  const row = ref.row
  const assoc = row.association

  return (
    <div className='text-sm text-popover-foreground'>
      <SegmentHeader
        {...row}
        badge={
          ref.kind === 'nearby'
            ? LIVE_LABELS[classifyLive(ref.row)]
            : SLOWDOWN_LABELS[classifySlowdown(ref.row.slowdownPercent)]
        }
      />
      <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
        {ref.kind === 'weather' && (
          <Row label='Slowdown'>
            <span className='font-medium tabular-nums'>
              {formatPercent(ref.row.slowdownPercent)}
            </span>
          </Row>
        )}
        <Row label='Recorded speed'>
          <Speed
            value={row.currentSpeedMph}
            missing={assoc ? 'Not reported' : 'No stored observation'}
          />
        </Row>
        <Row label='Free-flow speed'>
          <Speed
            value={row.freeFlowSpeedMph}
            missing={assoc ? 'Not reported' : 'No stored observation'}
          />
        </Row>
        {assoc && (
          <Row label='Traffic observed'>
            <Observed value={row.trafficTimestamp} />
          </Row>
        )}
        <Row label='Historical count'>
          {formatVolume(row.vehicleCount, true)}
          <span className='text-muted-foreground'>
            {' '}
            · {formatDate(row.historicalTimestamp)}
          </span>
        </Row>
        {ref.kind === 'weather' && (
          <Row label='Weather'>
            {ref.row.weather ? (
              <span>
                {formatTemperature(ref.row.weather.temperature)}, wind{' '}
                {formatWind(ref.row.weather.windSpeed)}
                <span className='text-muted-foreground'>
                  {' '}
                  · {ref.row.weather.stationName ??
                    ref.row.weather.stationID},{' '}
                  {formatMeters(ref.row.weather.distanceMeters)} away
                </span>
              </span>
            ) : (
              <span className='text-muted-foreground italic'>
                No matching weather observation
              </span>
            )}
          </Row>
        )}
      </dl>
      {assoc && (
        <p className='mt-2 text-xs text-muted-foreground'>
          Approximate association ({assoc.relation ?? 'unknown relation'},{' '}
          {formatMeters(assoc.distanceFromRequestMeters)} from the probe point).
          Historical count is a reported average, not a live count.
        </p>
      )}
      <ExtentNote geometry={row} />
      <SegmentLinks
        segmentID={row.segmentID}
        roadname={row.roadname}
        direction={row.direction}
        coordinates={row.coordinates}
      />
    </div>
  )
}
