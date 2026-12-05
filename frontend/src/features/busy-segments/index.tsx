import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toNumber } from '@/lib/api/ejson'
import { busySegmentsQuery } from '@/lib/api/endpoints'
import { type BusySegment } from '@/lib/api/types'
import { DEFAULTS } from '@/lib/defaults'
import { formatExclusiveRange, formatVolume } from '@/lib/format'
import {
  Disclaimer,
  SectionCard,
  SegmentActions,
  SegmentLabel,
  Val,
} from '@/components/traffic/cells'
import { ChartFrame, ChartTooltipBox } from '@/components/traffic/chart-parts'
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
  validateDateRange,
  axisProps,
  gridProps,
} from '@/components/traffic/utils'

const route = getRouteApi('/_app/busy-segments')

type FormKey =
  | 'latitude'
  | 'longitude'
  | 'radiusMiles'
  | 'startDate'
  | 'endDate'

type RankedSegment = BusySegment & { rank: number }

export function BusySegments() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const d = DEFAULTS.busy

  const [form, setForm] = useState({
    latitude: String(search.latitude ?? d.latitude),
    longitude: String(search.longitude ?? d.longitude),
    radiusMiles: String(search.radiusMiles ?? d.radiusMiles),
    startDate: search.startDate ?? d.startDate,
    endDate: search.endDate ?? d.endDate,
  })
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  const params =
    search.latitude !== undefined &&
    search.longitude !== undefined &&
    search.radiusMiles !== undefined &&
    search.startDate &&
    search.endDate
      ? {
          latitude: search.latitude,
          longitude: search.longitude,
          radiusMiles: search.radiusMiles,
          startDate: search.startDate,
          endDate: search.endDate,
        }
      : null

  const query = useQuery({
    ...busySegmentsQuery(params ?? d),
    enabled: params !== null,
  })

  const submit = () => {
    const next: FieldErrors<FormKey> = {
      ...validateChicagoPoint(form.latitude, form.longitude, true),
    }
    const range = validateDateRange(form.startDate, form.endDate)
    next.startDate = range.start
    next.endDate = range.end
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
        startDate: form.startDate,
        endDate: form.endDate,
      },
    })
  }

  return (
    <PageShell
      eyebrow='Q3 · Historical'
      title='Busiest road segments'
      description='The ten segments with the highest average reported daily volume within a radius and date range.'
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
          id='busy-lat'
          label='Latitude'
          inputMode='decimal'
          value={form.latitude}
          error={errors.latitude}
          onChange={(e) => setForm({ ...form, latitude: e.target.value })}
        />
        <Field
          id='busy-lon'
          label='Longitude'
          inputMode='decimal'
          value={form.longitude}
          error={errors.longitude}
          onChange={(e) => setForm({ ...form, longitude: e.target.value })}
        />
        <Field
          id='busy-radius'
          label='Radius (miles)'
          inputMode='decimal'
          value={form.radiusMiles}
          error={errors.radiusMiles}
          hint='Up to 50.'
          onChange={(e) => setForm({ ...form, radiusMiles: e.target.value })}
        />
        <Field
          id='busy-start'
          label='Start date'
          type='date'
          value={form.startDate}
          error={errors.startDate}
          onChange={(e) => setForm({ ...form, startDate: e.target.value })}
        />
        <Field
          id='busy-end'
          label='End date (exclusive)'
          type='date'
          value={form.endDate}
          error={errors.endDate}
          hint='This day is not included.'
          onChange={(e) => setForm({ ...form, endDate: e.target.value })}
        />
      </QueryForm>

      <QueryStatus
        query={query}
        idle={params === null}
        isEmpty={(data) => data.length === 0}
        emptyMessage='No segments with reported volume were found for this area and date range. Make sure the range overlaps Sep 23 – Oct 28, 2026.'
      >
        {(data) => (
          <BusyResults
            rows={data.map((s, i) => ({ ...s, rank: i + 1 }))}
            period={
              params
                ? formatExclusiveRange(
                    `${params.startDate}T00:00:00Z`,
                    `${params.endDate}T00:00:00Z`
                  )
                : ''
            }
          />
        )}
      </QueryStatus>
    </PageShell>
  )
}

function BusyResults({
  rows,
  period,
}: {
  rows: RankedSegment[]
  period: string
}) {
  const chartRows = rows.map((r) => ({
    ...r,
    label: `#${r.rank} ${r.roadname ?? 'Unknown'} (${r.segmentID})`,
    value: toNumber(r.averageVolume),
  }))

  return (
    <>
      <Disclaimer>
        Average of the source&apos;s reported daily volumes (vehicles/day) over{' '}
        {period}. Ranked by the backend; segments without numeric volume are
        excluded rather than counted as zero.
      </Disclaimer>

      <SectionCard
        title='Average daily volume by segment'
        description='Vehicles/day, highest first.'
      >
        <ChartFrame
          label='Bar chart of the busiest segments by average daily volume'
          height={Math.max(220, chartRows.length * 40)}
        >
          <ResponsiveContainer width='100%' height='100%'>
            <BarChart
              data={chartRows}
              layout='vertical'
              margin={{ top: 4, right: 64, bottom: 4, left: 8 }}
              barCategoryGap={4}
            >
              <CartesianGrid horizontal={false} {...gridProps} />
              <XAxis
                type='number'
                tickFormatter={(v: number) => formatVolume(v)}
                {...axisProps}
              />
              <YAxis
                type='category'
                dataKey='label'
                width={190}
                {...axisProps}
              />
              <Tooltip
                cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as
                    | (typeof chartRows)[number]
                    | undefined
                  if (!active || !row) return null
                  return (
                    <ChartTooltipBox
                      title={`${row.roadname ?? 'Unknown road'} · segment ${row.segmentID}`}
                      rows={[
                        {
                          label: 'average vehicles/day',
                          value: formatVolume(row.averageVolume),
                          color: 'var(--viz-series)',
                        },
                      ]}
                    />
                  )
                }}
              />
              <Bar
                dataKey='value'
                fill='var(--viz-series)'
                radius={[0, 4, 4, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey='value'
                  position='right'
                  className='fill-foreground text-xs'
                  formatter={(v: unknown) => formatVolume(v)}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
      </SectionCard>

      <SectionCard title='Ranking'>
        <TrafficTable
          data={rows}
          columns={columns}
          caption='Busiest segments ranking'
          getRowId={(r) => String(r.segmentID)}
        />
      </SectionCard>
    </>
  )
}

const columns: ColumnDef<RankedSegment, unknown>[] = [
  {
    accessorKey: 'rank',
    header: 'Rank',
    cell: ({ row }) => `#${row.original.rank}`,
  },
  {
    accessorKey: 'segmentID',
    header: 'Segment',
    cell: ({ row }) => (
      <span className='tabular-nums'>{row.original.segmentID}</span>
    ),
  },
  {
    id: 'road',
    header: 'Road',
    cell: ({ row }) => <SegmentLabel roadname={row.original.roadname} />,
  },
  {
    id: 'avg',
    header: 'Average vehicles/day',
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatVolume(row.original.averageVolume)}</Val>
      </span>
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
