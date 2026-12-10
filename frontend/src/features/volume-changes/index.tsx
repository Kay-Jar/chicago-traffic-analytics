import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import { MapPinOff, TrendingDown, TrendingUp } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { parseEJsonDate, toNumber } from '@/lib/api/ejson'
import { volumeChangesQuery } from '@/lib/api/endpoints'
import { type VolumeChange, type VolumeChangesResponse } from '@/lib/api/types'
import { DEFAULTS } from '@/lib/defaults'
import {
  formatExclusiveRange,
  formatInteger,
  formatPercent,
  formatVolume,
} from '@/lib/format'
import { type DateRange } from '@/lib/links'
import { QUERY_NAMES } from '@/lib/query-names'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Disclaimer,
  LocateCell,
  SectionCard,
  SegmentActions,
  SegmentLabel,
  StatTile,
  Val,
} from '@/components/traffic/cells'
import {
  ChartFrame,
  ChartTooltipBox,
  LegendKey,
} from '@/components/traffic/chart-parts'
import { TrafficTable } from '@/components/traffic/data-table'
import { Field, QueryForm } from '@/components/traffic/form-fields'
import {
  type MapResultFeature,
  changeFeatures,
  withSegmentExtents,
} from '@/components/traffic/map/map-data'
import { SegmentPopup } from '@/components/traffic/map/map-popups'
import {
  MapSelectionContext,
  activeRowFor,
  useMapSelection,
  useSelectionState,
} from '@/components/traffic/map/map-selection'
import { QueryMapCard } from '@/components/traffic/map/query-map-card'
import { TrafficMap } from '@/components/traffic/map/traffic-map'
import { PageShell } from '@/components/traffic/page-shell'
import { EmptyCard, QueryStatus } from '@/components/traffic/query-status'
import {
  type FieldErrors,
  hasErrors,
  validateDateRange,
  axisProps,
  gridProps,
} from '@/components/traffic/utils'

const route = getRouteApi('/_app/volume-changes')

type FormKey = 'start1' | 'end1' | 'start2' | 'end2' | 'limit'

export function VolumeChanges() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const d = DEFAULTS.volumeChanges

  const [form, setForm] = useState({
    start1: search.start1 ?? d.start1,
    end1: search.end1 ?? d.end1,
    start2: search.start2 ?? d.start2,
    end2: search.end2 ?? d.end2,
    limit: String(search.limit ?? d.limit),
  })
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  const params =
    search.start1 && search.end1 && search.start2 && search.end2 && search.limit
      ? {
          start1: search.start1,
          end1: search.end1,
          start2: search.start2,
          end2: search.end2,
          limit: search.limit,
        }
      : null

  const query = useQuery({
    ...volumeChangesQuery(params ?? d),
    enabled: params !== null,
  })

  const submit = () => {
    const r1 = validateDateRange(form.start1, form.end1)
    const r2 = validateDateRange(form.start2, form.end2)
    const next: FieldErrors<FormKey> = {
      start1: r1.start,
      end1: r1.end,
      start2: r2.start,
      end2: r2.end,
    }
    const limit = Number(form.limit)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
      next.limit = 'Enter a whole number from 1 to 100.'
    setErrors(next)
    if (hasErrors(next)) return
    navigate({
      search: {
        start1: form.start1,
        end1: form.end1,
        start2: form.start2,
        end2: form.end2,
        limit,
      },
    })
  }

  const dateField = (
    key: Exclude<FormKey, 'limit'>,
    label: string,
    hint?: string
  ) => (
    <Field
      id={`vc-${key}`}
      label={label}
      type='date'
      value={form[key]}
      error={errors[key]}
      hint={hint}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
    />
  )

  return (
    <PageShell
      eyebrow={`${QUERY_NAMES.q4.id} · Historical`}
      title={QUERY_NAMES.q4.name}
      description='Compare each segment’s average reported daily volume between two periods and list the largest percentage increases and decreases.'
    >
      <QueryForm
        onSubmit={submit}
        busy={query.isFetching}
        footer={
          <Field
            id='vc-limit'
            label='Rows per list'
            inputMode='numeric'
            className='w-24'
            value={form.limit}
            error={errors.limit}
            onChange={(e) => setForm({ ...form, limit: e.target.value })}
          />
        }
      >
        {dateField('start1', 'Period 1 start')}
        {dateField('end1', 'Period 1 end (exclusive)', 'Not included.')}
        {dateField('start2', 'Period 2 start')}
        {dateField('end2', 'Period 2 end (exclusive)', 'Not included.')}
      </QueryForm>

      <QueryStatus
        query={query}
        idle={params === null}
        isEmpty={(data) => (toNumber(data.comparableSegments) ?? 0) === 0}
        emptyMessage='No segment has data in both periods, so nothing can be compared. Make sure both periods overlap Sep 23 – Oct 28, 2026.'
      >
        {(data) => <VolumeResults data={data} />}
      </QueryStatus>
    </PageShell>
  )
}

function VolumeResults({ data }: { data: VolumeChangesResponse }) {
  // Trends links cover both compared periods (start of 1 to end of 2).
  const range = useMemo(() => comparisonRange(data), [data])
  const columns = useMemo(() => volumeColumns(range), [range])
  const features = useMemo(() => changeFeatures(data, range), [data, range])
  const selection = useSelectionState(features)
  const p1 = formatExclusiveRange(data.period1.start, data.period1.endExclusive)
  const p2 = formatExclusiveRange(data.period2.start, data.period2.endExclusive)

  return (
    <MapSelectionContext.Provider value={selection}>
      <div className='grid gap-4 sm:grid-cols-3'>
        <StatTile
          label='Comparable segments'
          value={formatInteger(data.comparableSegments)}
          hint='Segments with data in both periods'
        />
        <StatTile label='Period 1' value={p1} />
        <StatTile label='Period 2' value={p2} />
      </div>

      <Disclaimer>
        Percentage change = (period 2 average − period 1 average) ÷ period 1
        average, using the source&apos;s reported average vehicles/day. Segments
        missing from either period are excluded, not treated as zero.
      </Disclaimer>

      <ChangeMap data={data} features={features} />

      <SectionCard
        title='Largest changes'
        description='Percent change in average daily volume, period 2 vs period 1.'
      >
        <ChangeChart data={data} />
      </SectionCard>

      <SectionCard title='Largest increases'>
        {data.largestIncreases.length ? (
          <TrafficTable
            data={data.largestIncreases}
            columns={columns}
            caption='Largest volume increases'
            getRowId={(r) => String(r.segmentID)}
            activeRowId={activeRowFor(selection, 'change')}
          />
        ) : (
          <EmptyCard icon={<TrendingUp />}>No segment increased.</EmptyCard>
        )}
      </SectionCard>

      <SectionCard title='Largest decreases'>
        {data.largestDecreases.length ? (
          <TrafficTable
            data={data.largestDecreases}
            columns={columns}
            caption='Largest volume decreases'
            getRowId={(r) => String(r.segmentID)}
            activeRowId={activeRowFor(selection, 'change')}
          />
        ) : (
          <EmptyCard icon={<TrendingDown />}>No segment decreased.</EmptyCard>
        )}
      </SectionCard>
    </MapSelectionContext.Provider>
  )
}

/**
 * Midpoints of the listed segments, red for increases and blue for
 * decreases (the chart's colours), when the API returns coordinates.
 */
function ChangeMap({
  data,
  features,
}: {
  data: VolumeChangesResponse
  features: MapResultFeature[]
}) {
  const selection = useMapSelection()
  const mapFeatures = useMemo(() => withSegmentExtents(features), [features])
  const listed = data.largestIncreases.length + data.largestDecreases.length
  if (features.length === 0) {
    return (
      <Alert>
        <MapPinOff />
        <AlertTitle>No map for these changes</AlertTitle>
        <AlertDescription>
          This API version returns no coordinates for volume-change segments, so
          they are shown in the chart and tables only.
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <QueryMapCard
      title='Where volumes changed'
      legend='changes'
      extents={mapFeatures.some((f) => f.approximate)}
      footer={
        <p className='text-xs text-muted-foreground'>
          {features.length} of {listed} listed segments have a stored midpoint.
          Select a marker to see its change, or use Map in the tables. Dashed
          lines join reported start and end points and are approximate, not road
          paths.
        </p>
      }
    >
      <TrafficMap
        label='Map of segments with the largest volume increases and decreases'
        selected={null}
        radiusMeters={null}
        features={mapFeatures}
        renderPopup={(f) => <SegmentPopup feature={f} />}
        fitFeaturesKey={JSON.stringify([data.period1, data.period2, listed])}
        activeFeatureId={selection?.activeId}
        onFeatureSelect={selection?.select}
        className='sm:h-[420px] lg:h-[460px]'
      />
    </QueryMapCard>
  )
}

function ChangeChart({ data }: { data: VolumeChangesResponse }) {
  const selection = useMapSelection()
  const rows = [...data.largestIncreases, ...data.largestDecreases]
    .map((r) => ({
      ...r,
      label:
        `${r.roadname ?? 'Unknown'} ${r.direction ?? ''} (${r.segmentID})`.replace(
          /\s+/g,
          ' '
        ),
      value: toNumber(r.percentageChange),
    }))
    .filter((r): r is typeof r & { value: number } => r.value !== null)
    .sort((a, b) => b.value - a.value)

  if (!rows.length) {
    return <p className='text-sm text-muted-foreground'>No changes to chart.</p>
  }

  return (
    <div className='flex flex-col gap-3'>
      <LegendKey
        items={[
          { label: 'Increase', color: 'var(--viz-increase)' },
          { label: 'Decrease', color: 'var(--viz-decrease)' },
        ]}
      />
      <ChartFrame
        label='Diverging bar chart of percentage change by segment'
        height={Math.max(240, rows.length * 30)}
      >
        <ResponsiveContainer width='100%' height='100%'>
          <BarChart
            data={rows}
            layout='vertical'
            margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
            barCategoryGap={2}
          >
            <CartesianGrid horizontal={false} {...gridProps} />
            <XAxis
              type='number'
              tickFormatter={(v: number) => formatPercent(v, true)}
              {...axisProps}
            />
            <YAxis type='category' dataKey='label' width={210} {...axisProps} />
            <ReferenceLine x={0} stroke='var(--viz-axis)' />
            <Tooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as
                  | (typeof rows)[number]
                  | undefined
                if (!active || !row) return null
                return (
                  <ChartTooltipBox
                    title={`${row.roadname ?? 'Unknown road'} · segment ${row.segmentID}`}
                    rows={[
                      {
                        label: 'change',
                        value: formatPercent(row.percentageChange, true),
                        color:
                          row.value >= 0
                            ? 'var(--viz-increase)'
                            : 'var(--viz-decrease)',
                      },
                      {
                        label: 'period 1 vehicles/day',
                        value: formatVolume(row.average1),
                      },
                      {
                        label: 'period 2 vehicles/day',
                        value: formatVolume(row.average2),
                      },
                      {
                        label: 'records (period 1 / 2)',
                        value: `${formatInteger(row.records1)} / ${formatInteger(row.records2)}`,
                      },
                    ]}
                  />
                )
              }}
            />
            <Bar
              dataKey='value'
              maxBarSize={20}
              isAnimationActive={false}
              onClick={(entry: { payload?: { segmentID?: number } }) => {
                const id = `change-${entry.payload?.segmentID}`
                if (selection?.locatable.has(id)) selection.select(id)
              }}
              cursor={selection?.locatable.size ? 'pointer' : undefined}
            >
              {rows.map((r) => (
                <Cell
                  key={r.segmentID}
                  fill={
                    r.value >= 0 ? 'var(--viz-increase)' : 'var(--viz-decrease)'
                  }
                  // Round only the end away from the zero baseline.
                  radius={
                    (r.value >= 0
                      ? [0, 4, 4, 0]
                      : [4, 0, 0, 4]) as unknown as number
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    </div>
  )
}

const num = (value: unknown, format: (v: unknown) => string) => (
  <span className='tabular-nums'>
    <Val>{format(value)}</Val>
  </span>
)

function isoDay(value: unknown): string | undefined {
  const date = parseEJsonDate(value)
  return date ? date.toISOString().slice(0, 10) : undefined
}

function comparisonRange(data: VolumeChangesResponse): DateRange | undefined {
  const starts = [isoDay(data.period1.start), isoDay(data.period2.start)]
  const ends = [
    isoDay(data.period1.endExclusive),
    isoDay(data.period2.endExclusive),
  ]
  if (starts.some((s) => !s) || ends.some((e) => !e)) return undefined
  const startDate = [...(starts as string[])].sort()[0]
  const sortedEnds = [...(ends as string[])].sort()
  const endDate = sortedEnds[sortedEnds.length - 1]
  return { startDate, endDate }
}

const volumeColumns = (
  range: DateRange | undefined
): ColumnDef<VolumeChange, unknown>[] => [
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
    cell: ({ row }) => <SegmentLabel {...row.original} />,
  },
  {
    id: 'avg1',
    header: 'Period 1 vehicles/day',
    meta: { className: 'text-end' },
    cell: ({ row }) => num(row.original.average1, formatVolume),
  },
  {
    id: 'avg2',
    header: 'Period 2 vehicles/day',
    meta: { className: 'text-end' },
    cell: ({ row }) => num(row.original.average2, formatVolume),
  },
  {
    id: 'change',
    header: 'Change',
    meta: { className: 'text-end font-medium' },
    cell: ({ row }) => (
      <div className='flex flex-col items-end'>
        {num(row.original.percentageChange, (v) => formatPercent(v, true))}
        <span className='text-xs font-normal text-muted-foreground tabular-nums'>
          from {formatInteger(row.original.records1)} /{' '}
          {formatInteger(row.original.records2)} records
        </span>
      </div>
    ),
  },
  {
    id: 'actions',
    header: () => <span className='sr-only'>Actions</span>,
    cell: ({ row }) => (
      <div className='flex gap-1'>
        <LocateCell
          featureId={`change-${row.original.segmentID}`}
          label={`segment ${row.original.segmentID}`}
        />
        <SegmentActions
          segmentID={row.original.segmentID}
          roadname={row.original.roadname}
          direction={row.original.direction}
          coordinates={row.original.coordinates}
          range={range}
        />
      </div>
    ),
  },
]
