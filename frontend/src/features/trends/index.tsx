import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import { MapPinOff } from 'lucide-react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { pointFromGeoJson, toNumber } from '@/lib/api/ejson'
import { historicalTrendsQuery } from '@/lib/api/endpoints'
import {
  type HistoricalTrendsResponse,
  type MonthlyTrend,
  type HistoricalGeometry,
} from '@/lib/api/types'
import { DATA_END_EXCLUSIVE, DATA_FIRST_DAY, DEFAULTS } from '@/lib/defaults'
import {
  formatDate,
  formatExclusiveRange,
  formatInteger,
  formatVolume,
  monthLabel,
} from '@/lib/format'
import { QUERY_NAMES, queryLabel } from '@/lib/query-names'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Disclaimer,
  SectionCard,
  StatTile,
  TimeVal,
  Val,
} from '@/components/traffic/cells'
import {
  ChartFrame,
  ChartTooltipBox,
  LegendKey,
} from '@/components/traffic/chart-parts'
import { TrafficTable } from '@/components/traffic/data-table'
import {
  Field,
  QueryForm,
  StaleResultsNotice,
} from '@/components/traffic/form-fields'
import {
  segmentPointFeature,
  withSegmentExtents,
} from '@/components/traffic/map/map-data'
import { SegmentPopup } from '@/components/traffic/map/map-popups'
import { QueryMapCard } from '@/components/traffic/map/query-map-card'
import { TrafficMap } from '@/components/traffic/map/traffic-map'
import { PageShell } from '@/components/traffic/page-shell'
import { QueryStatus } from '@/components/traffic/query-status'
import {
  type FieldErrors,
  hasErrors,
  validateDateRange,
  axisProps,
  gridProps,
} from '@/components/traffic/utils'

const route = getRouteApi('/_app/trends')

type FormKey = 'segmentID' | 'startDate' | 'endDate'

export function HistoricalTrends() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const [failed, setFailed] = useState(false)

  // Remount the form when the URL changes (e.g. arriving from Q1/Q3).
  const formKey = `${search.segmentID}|${search.startDate}|${search.endDate}`

  const params =
    search.segmentID !== undefined && search.startDate && search.endDate
      ? {
          segmentID: search.segmentID,
          startDate: search.startDate,
          endDate: search.endDate,
        }
      : null

  const query = useQuery({
    ...historicalTrendsQuery(params ?? { segmentID: 0, ...DEFAULTS.trends }),
    enabled: params !== null,
  })

  // Segment location: prefer the geometry in the trends response (proposed
  // `segment` field); fall back to a midpoint carried by a Trends link.
  // Memoised so the map's features (and an open popup) stay stable.
  const { segmentID, latitude, longitude, roadName, direction } = search
  const apiSegment = params ? query.data?.segment : undefined
  const point = useMemo(() => {
    if (segmentID === undefined) return null
    const fromApi = pointFromGeoJson(apiSegment?.coordinates)
    if (fromApi && apiSegment)
      return {
        segmentID,
        ...fromApi,
        roadname: apiSegment.roadname ?? roadName ?? null,
        direction: apiSegment.direction ?? direction ?? null,
        geometry: apiSegment,
        source: 'api' as const,
      }
    if (latitude !== undefined && longitude !== undefined)
      return {
        segmentID,
        latitude,
        longitude,
        roadname: roadName ?? null,
        direction: direction ?? null,
        source: 'link' as const,
      }
    return null
  }, [segmentID, latitude, longitude, roadName, direction, apiSegment])
  // Distinguishes "API has no geometry field yet" from "segment has none".
  const apiSupportsGeometry = Boolean(
    params && query.data && 'segment' in query.data
  )

  return (
    <PageShell
      eyebrow={`${QUERY_NAMES.q2.id} · Historical`}
      title={QUERY_NAMES.q2.name}
      description='Monthly summary of the reported average daily traffic volume for one segment. Pick a segment from another query with its Trends link, or enter its ID.'
    >
      {point ? (
        <SegmentMap point={point} />
      ) : (
        params &&
        query.data && (
          <NoSegmentLocation apiSupportsGeometry={apiSupportsGeometry} />
        )
      )}

      <TrendsForm
        key={formKey}
        initial={search}
        busy={query.isFetching}
        onInvalid={() => setFailed(true)}
        onSubmit={(values) => {
          setFailed(false)
          // Keep the carried midpoint only while it belongs to this segment.
          const sameSegment = values.segmentID === search.segmentID
          navigate({
            search: {
              ...values,
              ...(sameSegment
                ? {
                    latitude: search.latitude,
                    longitude: search.longitude,
                    roadName: search.roadName,
                    direction: search.direction,
                  }
                : {}),
            },
          })
        }}
      />

      <StaleResultsNotice show={failed && params !== null} />

      <QueryStatus
        query={query}
        idle={params === null}
        idleMessage={
          <>
            Enter a segment ID, or choose <strong>Trends</strong> on a row in{' '}
            <Link to='/nearby' className='underline'>
              {queryLabel('q1')}
            </Link>{' '}
            or{' '}
            <Link to='/busy-segments' className='underline'>
              {queryLabel('q3')}
            </Link>
            .
          </>
        }
        isEmpty={(data) => data.monthlyTrends.length === 0}
        emptyMessage={
          query.data?.message ??
          'No data for this segment and date range. Check the segment ID, and that the range overlaps the available data.'
        }
      >
        {(data) => <TrendsResults data={data} />}
      </QueryStatus>
    </PageShell>
  )
}

/**
 * Segment midpoint, plus a dashed approximate start–end line when the API
 * returns those points. Never a road path: the dataset has none.
 */
function SegmentMap({
  point,
}: {
  point: {
    segmentID: number
    latitude: number
    longitude: number
    roadname: string | null
    direction: string | null
    geometry?: HistoricalGeometry
    source: 'api' | 'link'
  }
}) {
  const features = useMemo(() => {
    const feature = segmentPointFeature(point)
    return feature ? withSegmentExtents([feature]) : []
  }, [point])
  const hasExtent = features.some((f) => f.approximate)
  const label = [
    `Segment ${point.segmentID}`,
    [point.roadname, point.direction].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <QueryMapCard
      title='Segment location'
      legend='segment'
      extents={hasExtent}
      footer={
        <p className='text-xs text-muted-foreground'>
          {point.source === 'api'
            ? 'Location from the historical dataset (trends response).'
            : 'Midpoint passed from the query you came from; this API version does not return segment locations.'}{' '}
          {hasExtent
            ? 'The dashed line joins the reported start and end points; it is an approximation, not the road path.'
            : 'No road line is drawn because only the midpoint is available.'}
        </p>
      }
    >
      <TrafficMap
        label={`Map showing the location of ${label}`}
        selected={null}
        radiusMeters={null}
        features={features}
        renderPopup={(f) => <SegmentPopup feature={f} />}
        focusPoint={point}
        overlayNote={<span className='font-medium'>{label} (midpoint)</span>}
        className='sm:h-[360px] lg:h-[380px]'
      />
    </QueryMapCard>
  )
}

function NoSegmentLocation({
  apiSupportsGeometry,
}: {
  apiSupportsGeometry: boolean
}) {
  return (
    <Alert>
      <MapPinOff />
      <AlertTitle>No segment location to map</AlertTitle>
      <AlertDescription>
        {apiSupportsGeometry
          ? 'The historical dataset has no stored location for this segment in the selected date range.'
          : `This API version's trends response includes no coordinates. Open this segment with its Trends link from ${queryLabel('q1')}, ${queryLabel('q3')} or ${queryLabel('q6')} to see it on a map.`}
      </AlertDescription>
    </Alert>
  )
}

function TrendsForm({
  initial,
  busy,
  onSubmit,
  onInvalid,
}: {
  initial: { segmentID?: number; startDate?: string; endDate?: string }
  busy: boolean
  onInvalid: () => void
  onSubmit: (v: {
    segmentID: number
    startDate: string
    endDate: string
  }) => void
}) {
  const [form, setForm] = useState({
    segmentID: initial.segmentID !== undefined ? String(initial.segmentID) : '',
    startDate: initial.startDate ?? DEFAULTS.trends.startDate,
    endDate: initial.endDate ?? DEFAULTS.trends.endDate,
  })
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  const submit = () => {
    const next: FieldErrors<FormKey> = {}
    const range = validateDateRange(form.startDate, form.endDate)
    next.startDate = range.start
    next.endDate = range.end
    // Segment IDs in the source dataset may be negative.
    if (!form.segmentID.trim()) next.segmentID = 'Segment ID is required.'
    else if (!/^-?\d+$/.test(form.segmentID.trim()))
      next.segmentID = 'Segment ID must be a whole number (it may be negative).'
    setErrors(next)
    if (hasErrors(next)) {
      onInvalid()
      return
    }
    onSubmit({
      segmentID: Number(form.segmentID.trim()),
      startDate: form.startDate,
      endDate: form.endDate,
    })
  }

  return (
    <QueryForm onSubmit={submit} busy={busy}>
      <Field
        id='trends-segment'
        label='Segment ID'
        inputMode='numeric'
        placeholder='e.g. -44182'
        value={form.segmentID}
        error={errors.segmentID}
        onChange={(e) => setForm({ ...form, segmentID: e.target.value })}
      />
      <Field
        id='trends-start'
        label='Start date'
        type='date'
        value={form.startDate}
        error={errors.startDate}
        hint={`Data available from ${DATA_FIRST_DAY}`}
        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
      />
      <Field
        id='trends-end'
        label='End date (exclusive)'
        type='date'
        value={form.endDate}
        error={errors.endDate}
        hint={`Not included. ${DATA_END_EXCLUSIVE} covers through Oct 28.`}
        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
      />
    </QueryForm>
  )
}

type ChartRow = {
  label: string
  average: number | null
  range: [number, number] | null
  trend: MonthlyTrend
}

function TrendsResults({ data }: { data: HistoricalTrendsResponse }) {
  const rows: ChartRow[] = data.monthlyTrends.map((t) => {
    const min = toNumber(t.minimumVolume)
    const max = toNumber(t.maximumVolume)
    return {
      label: monthLabel(t.year, t.month),
      average: toNumber(t.averageVolume),
      range: min !== null && max !== null ? [min, max] : null,
      trend: t,
    }
  })
  const totalRecords = data.monthlyTrends.reduce<number | null>((sum, t) => {
    const n = toNumber(t.recordCount)
    return n === null || sum === null ? null : sum + n
  }, 0)

  return (
    <>
      <div className='grid gap-4 sm:grid-cols-3'>
        <StatTile label='Segment' value={String(data.segmentID)} />
        <StatTile
          label='Period'
          value={formatExclusiveRange(
            data.period.start,
            data.period.endExclusive
          )}
          hint='End date is exclusive; the last day shown is included.'
        />
        <StatTile
          label='Records'
          value={formatInteger(totalRecords)}
          hint={`${data.monthlyTrends.length} month(s) with data`}
        />
      </div>

      {data.disclaimer && (
        <Disclaimer>
          Values summarize the source&apos;s reported rolling 30-day average
          daily traffic (vehicles/day), not raw daily counts. Months may contain
          only partial data, and missing dates are not treated as zero.
        </Disclaimer>
      )}

      <SectionCard
        title='Monthly average volume'
        description={`${data.metric} (vehicles/day). The band shows each month's minimum–maximum reported value.`}
      >
        <div className='flex flex-col gap-3'>
          <LegendKey
            items={[
              {
                label: 'Monthly average',
                color: 'var(--viz-series)',
                shape: 'line',
              },
              { label: 'Min–max range', color: 'var(--viz-band)' },
            ]}
          />
          <ChartFrame label='Monthly average daily volume with min–max range'>
            <ResponsiveContainer width='100%' height='100%'>
              <ComposedChart
                data={rows}
                margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
              >
                <CartesianGrid vertical={false} {...gridProps} />
                <XAxis dataKey='label' {...axisProps} />
                <YAxis
                  width={64}
                  tickFormatter={(v: number) => formatVolume(v)}
                  {...axisProps}
                />
                <Tooltip
                  cursor={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    const row = payload?.[0]?.payload as ChartRow | undefined
                    if (!active || !row) return null
                    return (
                      <ChartTooltipBox
                        title={row.label}
                        rows={[
                          {
                            label: 'average vehicles/day',
                            value: formatVolume(row.trend.averageVolume),
                            color: 'var(--viz-series)',
                          },
                          {
                            label: 'minimum',
                            value: formatVolume(row.trend.minimumVolume),
                            color: 'var(--viz-band)',
                          },
                          {
                            label: 'maximum',
                            value: formatVolume(row.trend.maximumVolume),
                            color: 'var(--viz-band)',
                          },
                          {
                            label: 'observed days',
                            value: formatInteger(row.trend.observedDays),
                          },
                        ]}
                      />
                    )
                  }}
                />
                <Area
                  dataKey='range'
                  stroke='none'
                  fill='var(--viz-band)'
                  fillOpacity={0.7}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                <Line
                  dataKey='average'
                  stroke='var(--viz-series)'
                  strokeWidth={2}
                  dot={{
                    r: 4,
                    strokeWidth: 2,
                    stroke: 'var(--card)',
                    fill: 'var(--viz-series)',
                  }}
                  activeDot={{ r: 6 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartFrame>
        </div>
      </SectionCard>

      <SectionCard title='Monthly detail'>
        <TrafficTable
          data={data.monthlyTrends}
          columns={columns}
          caption='Monthly traffic volume summary'
          getRowId={(t) => `${t.year}-${t.month}`}
        />
      </SectionCard>
    </>
  )
}

const numCell = (value: unknown, format: (v: unknown) => string) => (
  <span className='tabular-nums'>
    <Val>{format(value)}</Val>
  </span>
)

const columns: ColumnDef<MonthlyTrend, unknown>[] = [
  {
    id: 'month',
    header: 'Month',
    cell: ({ row }) => monthLabel(row.original.year, row.original.month),
  },
  {
    id: 'avg',
    header: 'Average vehicles/day',
    meta: { className: 'text-end' },
    cell: ({ row }) => numCell(row.original.averageVolume, formatVolume),
  },
  {
    id: 'min',
    header: 'Minimum',
    meta: { className: 'text-end' },
    cell: ({ row }) => numCell(row.original.minimumVolume, formatVolume),
  },
  {
    id: 'max',
    header: 'Maximum',
    meta: { className: 'text-end' },
    cell: ({ row }) => numCell(row.original.maximumVolume, formatVolume),
  },
  {
    id: 'days',
    header: 'Observed days',
    meta: { className: 'text-end' },
    cell: ({ row }) => numCell(row.original.observedDays, formatInteger),
  },
  {
    id: 'records',
    header: 'Records',
    meta: { className: 'text-end' },
    cell: ({ row }) => numCell(row.original.recordCount, formatInteger),
  },
  {
    id: 'span',
    header: 'First – last record',
    cell: ({ row }) => (
      <span className='text-xs'>
        <TimeVal value={row.original.firstRecordDate} format={formatDate} /> –{' '}
        <TimeVal value={row.original.lastRecordDate} format={formatDate} />
      </span>
    ),
  },
]
