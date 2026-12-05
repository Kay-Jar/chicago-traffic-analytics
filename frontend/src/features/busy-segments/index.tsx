import { useMemo, useState } from 'react'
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
import { type BusySegmentsParams, busySegmentsQuery } from '@/lib/api/endpoints'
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
import { QueryForm } from '@/components/traffic/form-fields'
import { QueryMapCard } from '@/components/traffic/map/query-map-card'
import { TrafficMap } from '@/components/traffic/map/traffic-map'
import { PageShell } from '@/components/traffic/page-shell'
import { BusyFields } from '@/components/traffic/query-form-fields'
import {
  type BusyFormValues,
  formLocation,
  initialBusyForm,
  milesToMeters,
  validateBusyForm,
} from '@/components/traffic/query-forms'
import { QueryStatus } from '@/components/traffic/query-status'
import {
  type FieldErrors,
  axisProps,
  gridProps,
} from '@/components/traffic/utils'

const route = getRouteApi('/_app/busy-segments')

type RankedSegment = BusySegment & { rank: number }

export function BusySegments() {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const [form, setForm] = useState<BusyFormValues>(() =>
    initialBusyForm(search)
  )
  const [errors, setErrors] = useState<FieldErrors<keyof BusyFormValues>>({})

  const params: BusySegmentsParams | null =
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
    ...busySegmentsQuery(params ?? DEFAULTS.busy),
    enabled: params !== null,
  })

  const submit = () => {
    const result = validateBusyForm(form)
    setErrors(result.errors)
    if (result.params) navigate({ search: result.params })
  }

  return (
    <PageShell
      eyebrow='Q3 · Historical'
      title='Busiest road segments'
      description='The ten segments with the highest average reported daily volume within a radius and date range.'
    >
      <BusyAreaMap
        form={form}
        onSelectLocation={(loc) =>
          setForm((f) => ({
            ...f,
            latitude: String(loc.latitude),
            longitude: String(loc.longitude),
          }))
        }
        fitKey={params ? JSON.stringify(params) : null}
      />

      <QueryForm onSubmit={submit} busy={query.isFetching}>
        <BusyFields
          idPrefix='busy'
          values={form}
          errors={errors}
          onChange={setForm}
        />
      </QueryForm>

      <QueryStatus
        query={query}
        idle={params === null}
        idleMessage='Click the map or enter coordinates, then run the query.'
        isEmpty={(data) => data.length === 0}
        emptyMessage='No segments with reported volume were found for this area and date range. Make sure the range overlaps Sep 23 – Oct 28, 2026.'
      >
        {(data) => <BusySegmentsResults data={data} params={params!} />}
      </QueryStatus>
    </PageShell>
  )
}

/**
 * Q3 responses contain no coordinates, so the map only shows the search area.
 * Results stay in the ranked chart and table; no positions are invented.
 */
function BusyAreaMap({
  form,
  onSelectLocation,
  fitKey,
  aside,
}: {
  form: BusyFormValues
  onSelectLocation: (loc: { latitude: number; longitude: number }) => void
  fitKey: string | null
  aside?: React.ReactNode
}) {
  const selected = useMemo(() => formLocation(form), [form])
  return (
    <QueryMapCard legend='area' aside={aside}>
      <TrafficMap
        label='Map for choosing the busiest-segments search area. Click to choose a location.'
        selected={selected}
        radiusMeters={milesToMeters(form.radiusMiles)}
        onSelectLocation={onSelectLocation}
        fitKey={fitKey}
        overlayNote='Busiest-segment results include no coordinates, so they are listed below rather than plotted.'
      />
    </QueryMapCard>
  )
}

export function BusySegmentsResults({
  data,
  params,
}: {
  data: BusySegment[]
  params: BusySegmentsParams
}) {
  return (
    <BusyResults
      rows={data.map((s, i) => ({ ...s, rank: i + 1 }))}
      period={formatExclusiveRange(
        `${params.startDate}T00:00:00Z`,
        `${params.endDate}T00:00:00Z`
      )}
    />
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
