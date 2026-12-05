import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { pointToLatLon, toNumber } from '@/lib/api/ejson'
import { nearbyQuery } from '@/lib/api/endpoints'
import { type NearbyResponse, type NearbySegment } from '@/lib/api/types'
import { DEFAULTS } from '@/lib/defaults'
import {
  formatDate,
  formatDateTime,
  formatInteger,
  formatMph,
  formatVolume,
  minutesAgo,
} from '@/lib/format'
import { DataTableColumnHeader } from '@/components/data-table'
import {
  AssociationCell,
  Disclaimer,
  SectionCard,
  SegmentActions,
  SegmentLabel,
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
  PresetLocationSelect,
  QueryForm,
} from '@/components/traffic/form-fields'
import { PageShell } from '@/components/traffic/page-shell'
import { QueryStatus } from '@/components/traffic/query-status'
import {
  type FieldErrors,
  hasErrors,
  parseNumber,
  validateChicagoPoint,
  axisProps,
  gridProps,
  sortableNumber,
} from '@/components/traffic/utils'

const route = getRouteApi('/_app/nearby')

type FormKey = 'latitude' | 'longitude' | 'radiusMiles'

export function NearbyTraffic() {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const [form, setForm] = useState({
    latitude: String(search.latitude ?? DEFAULTS.nearby.latitude),
    longitude: String(search.longitude ?? DEFAULTS.nearby.longitude),
    radiusMiles: String(search.radiusMiles ?? DEFAULTS.nearby.radiusMiles),
  })
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  const params =
    search.latitude !== undefined &&
    search.longitude !== undefined &&
    search.radiusMiles !== undefined
      ? {
          latitude: search.latitude,
          longitude: search.longitude,
          radiusMiles: search.radiusMiles,
        }
      : null

  const query = useQuery({
    ...nearbyQuery(params ?? DEFAULTS.nearby),
    enabled: params !== null,
  })

  const submit = () => {
    const next: FieldErrors<FormKey> = validateChicagoPoint(
      form.latitude,
      form.longitude,
      true
    )
    const radius = parseNumber(form.radiusMiles)
    if (radius === null || radius <= 0 || radius > 50)
      next.radiusMiles = 'Radius must be greater than 0 and at most 50 miles.'
    setErrors(next)
    if (hasErrors(next)) return
    navigate({
      search: {
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        radiusMiles: radius!,
      },
    })
  }

  return (
    <PageShell
      eyebrow='Q1 · Live + historical'
      title='Nearby traffic conditions'
      description='Every historical count segment within a radius, with its latest reported average daily volume and — where a recent TomTom observation could be associated — the live speed.'
    >
      <QueryForm onSubmit={submit} busy={query.isFetching}>
        <PresetLocationSelect
          onSelect={(lat, lon) =>
            setForm((f) => ({
              ...f,
              latitude: String(lat),
              longitude: String(lon),
            }))
          }
        />
        <Field
          id='nearby-lat'
          label='Latitude'
          inputMode='decimal'
          value={form.latitude}
          error={errors.latitude}
          onChange={(e) => setForm({ ...form, latitude: e.target.value })}
        />
        <Field
          id='nearby-lon'
          label='Longitude'
          inputMode='decimal'
          value={form.longitude}
          error={errors.longitude}
          onChange={(e) => setForm({ ...form, longitude: e.target.value })}
        />
        <Field
          id='nearby-radius'
          label='Radius (miles)'
          inputMode='decimal'
          value={form.radiusMiles}
          error={errors.radiusMiles}
          hint='Up to 50. Larger radii return many segments.'
          onChange={(e) => setForm({ ...form, radiusMiles: e.target.value })}
        />
      </QueryForm>

      <QueryStatus
        query={query}
        idle={params === null}
        isEmpty={(data) => data.results.length === 0}
        emptyMessage='No historical count segments were found within this radius. Try a larger radius or a different location.'
      >
        {(data) => <NearbyResults data={data} />}
      </QueryStatus>
    </PageShell>
  )
}

function NearbyResults({ data }: { data: NearbyResponse }) {
  const withLive = data.results.filter(
    (r) => toNumber(r.currentSpeedMph) !== null
  ).length

  return (
    <>
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <StatTile
          label='Segments in radius'
          value={formatInteger(data.nearbySegmentCount)}
          hint={`${data.radiusMiles} mi around ${data.latitude}, ${data.longitude}`}
        />
        <StatTile
          label='With live association'
          value={formatInteger(data.segmentsWithTrafficAssociation)}
          hint={`${formatInteger(withLive)} report a current speed`}
        />
        <StatTile
          label='Live observations used'
          value={formatInteger(data.trafficObservationsConsidered)}
          hint={`${formatInteger(data.unresolvedTrafficObservations)} could not be matched to a segment`}
        />
        <StatTile
          label='As of'
          value={formatDateTime(data.asOf)}
          hint={`Live speeds no older than ${data.trafficMaxAgeMinutes} min`}
        />
      </div>

      <Disclaimer>
        Historical volume is the source&apos;s reported average vehicles/day for
        the latest available date — not a live count. Live speeds (mph) are
        associated with segments approximately, by road geometry; segments
        without a recent observation show no speed rather than zero.
      </Disclaimer>

      <SectionCard
        title='Segment locations'
        description='Segment midpoints relative to the search center. Blue points have a live speed association.'
      >
        <LocationPlot data={data} />
      </SectionCard>

      <SectionCard title='Segments'>
        <NearbyTable rows={data.results} />
      </SectionCard>
    </>
  )
}

function LocationPlot({ data }: { data: NearbyResponse }) {
  const points = useMemo(() => {
    const live: PlotPoint[] = []
    const historical: PlotPoint[] = []
    for (const row of data.results) {
      const p = pointToLatLon(row.coordinates)
      if (!p) continue
      const point = { x: p.longitude, y: p.latitude, row }
      if (row.association) live.push(point)
      else historical.push(point)
    }
    return { live, historical }
  }, [data])

  if (points.live.length + points.historical.length === 0) {
    return (
      <p className='text-sm text-muted-foreground'>
        No segment coordinates were returned.
      </p>
    )
  }

  return (
    <div className='flex flex-col gap-3'>
      <LegendKey
        items={[
          { label: 'Live speed associated', color: 'var(--viz-series)' },
          { label: 'Historical only', color: 'var(--viz-axis)' },
        ]}
      />
      <ChartFrame label='Scatter plot of nearby segment locations'>
        <ResponsiveContainer width='100%' height='100%'>
          <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
            <CartesianGrid {...gridProps} />
            <XAxis
              type='number'
              dataKey='x'
              name='Longitude'
              domain={['auto', 'auto']}
              tickFormatter={(v: number) => v.toFixed(3)}
              {...axisProps}
            />
            <YAxis
              type='number'
              dataKey='y'
              name='Latitude'
              domain={['auto', 'auto']}
              tickFormatter={(v: number) => v.toFixed(3)}
              width={64}
              {...axisProps}
            />
            <ZAxis range={[64, 64]} />
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as PlotPoint | undefined
                if (!active || !point) return null
                const r = point.row
                return (
                  <ChartTooltipBox
                    title={`${r.roadname ?? 'Unknown road'} ${r.direction ?? ''} · #${r.segmentID}`}
                    rows={[
                      {
                        label: 'vehicles/day (historical)',
                        value: formatVolume(r.vehicleCount),
                      },
                      {
                        label: 'current speed',
                        value: formatMph(r.currentSpeedMph),
                      },
                    ]}
                  />
                )
              }}
            />
            <Scatter
              name='Historical only'
              data={points.historical}
              fill='var(--viz-axis)'
              fillOpacity={0.6}
            />
            <Scatter
              name='Live speed associated'
              data={points.live}
              fill='var(--viz-series)'
              stroke='var(--card)'
              strokeWidth={2}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </ChartFrame>
    </div>
  )
}

type PlotPoint = { x: number; y: number; row: NearbySegment }

const columns: ColumnDef<NearbySegment, unknown>[] = [
  {
    accessorKey: 'segmentID',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Segment' />
    ),
    cell: ({ row }) => (
      <span className='tabular-nums'>{row.original.segmentID}</span>
    ),
  },
  {
    id: 'road',
    accessorFn: (r) => r.roadname ?? undefined,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Road' />
    ),
    cell: ({ row }) => <SegmentLabel {...row.original} />,
  },
  {
    id: 'volume',
    accessorFn: (r) => sortableNumber(r.vehicleCount),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Vehicles/day' />
    ),
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <div className='flex flex-col items-end tabular-nums'>
        <Val>{formatVolume(row.original.vehicleCount)}</Val>
        <span className='text-xs text-muted-foreground'>
          <TimeVal
            value={row.original.historicalTimestamp}
            format={formatDate}
          />
        </span>
      </div>
    ),
  },
  {
    id: 'currentSpeed',
    accessorFn: (r) => sortableNumber(r.currentSpeedMph),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Current speed' />
    ),
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatMph(row.original.currentSpeedMph)}</Val>
      </span>
    ),
  },
  {
    id: 'freeFlow',
    accessorFn: (r) => sortableNumber(r.freeFlowSpeedMph),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Free-flow speed' />
    ),
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatMph(row.original.freeFlowSpeedMph)}</Val>
      </span>
    ),
  },
  {
    id: 'observed',
    header: 'Live observed',
    cell: ({ row }) => {
      const age = minutesAgo(row.original.trafficTimestamp)
      return (
        <div className='flex flex-col text-xs'>
          <TimeVal
            value={row.original.trafficTimestamp}
            format={formatDateTime}
          />
          {age !== null && (
            <span className='text-muted-foreground'>{age} min ago</span>
          )}
        </div>
      )
    },
  },
  {
    id: 'association',
    header: 'Association',
    cell: ({ row }) => (
      <AssociationCell
        association={row.original.association}
        matchMethod={row.original.matchMethod}
      />
    ),
  },
  {
    id: 'actions',
    header: () => <span className='sr-only'>Actions</span>,
    cell: ({ row }) => (
      <SegmentActions
        segmentID={row.original.segmentID}
        roadname={row.original.roadname}
      />
    ),
  },
]

function NearbyTable({ rows }: { rows: NearbySegment[] }) {
  return (
    <TrafficTable
      data={rows}
      columns={columns}
      caption='Nearby traffic segments'
      getRowId={(r) => String(r.segmentID)}
    />
  )
}
