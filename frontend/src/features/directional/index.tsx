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
import { directionalQuery } from '@/lib/api/endpoints'
import {
  type DirectionalAverage,
  type DirectionalComparisonResponse,
} from '@/lib/api/types'
import { DEFAULTS } from '@/lib/defaults'
import {
  MISSING,
  formatExclusiveRange,
  formatInteger,
  formatPercent,
  formatVolume,
} from '@/lib/format'
import { QUERY_NAMES } from '@/lib/query-names'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Disclaimer,
  SectionCard,
  StatTile,
  Val,
} from '@/components/traffic/cells'
import { ChartFrame, ChartTooltipBox } from '@/components/traffic/chart-parts'
import { TrafficTable } from '@/components/traffic/data-table'
import { Field, QueryForm } from '@/components/traffic/form-fields'
import { PageShell } from '@/components/traffic/page-shell'
import { QueryStatus } from '@/components/traffic/query-status'
import {
  type FieldErrors,
  hasErrors,
  validateDateRange,
  axisProps,
  gridProps,
} from '@/components/traffic/utils'
import { DirectionProfile } from './direction-profile'

const route = getRouteApi('/_app/directional')

type FormKey = 'roadName' | 'startDate' | 'endDate'

const DIRECTION_NAMES: Record<string, string> = {
  NB: 'Northbound',
  SB: 'Southbound',
  EB: 'Eastbound',
  WB: 'Westbound',
}

export function DirectionalComparison() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const d = DEFAULTS.directional
  const formKey = `${search.roadName}|${search.startDate}|${search.endDate}`

  const params =
    search.roadName && search.startDate && search.endDate
      ? {
          roadName: search.roadName,
          startDate: search.startDate,
          endDate: search.endDate,
        }
      : null

  const query = useQuery({
    ...directionalQuery(params ?? d),
    enabled: params !== null,
  })

  return (
    <PageShell
      eyebrow={`${QUERY_NAMES.q5.id} · Historical`}
      title={QUERY_NAMES.q5.name}
      description='Compare average reported daily volume between opposite directions (NB/SB or EB/WB) along one road.'
    >
      <DirectionalForm
        key={formKey}
        initial={search}
        busy={query.isFetching}
        onSubmit={(v) => navigate({ search: v })}
      />

      <QueryStatus
        query={query}
        idle={params === null}
        isEmpty={(data) => data.directionalAverages.length === 0}
        emptyMessage='No directional records for this road and date range. Road names are stored without suffixes (e.g. WESTERN, ASHLAND, PULASKI) — use “Directions” on a row in Nearby traffic or Busiest segments to be sure.'
      >
        {(data) => <DirectionalResults data={data} />}
      </QueryStatus>
    </PageShell>
  )
}

function DirectionalForm({
  initial,
  busy,
  onSubmit,
}: {
  initial: { roadName?: string; startDate?: string; endDate?: string }
  busy: boolean
  onSubmit: (v: {
    roadName: string
    startDate: string
    endDate: string
  }) => void
}) {
  const d = DEFAULTS.directional
  const [form, setForm] = useState({
    roadName: initial.roadName ?? d.roadName,
    startDate: initial.startDate ?? d.startDate,
    endDate: initial.endDate ?? d.endDate,
  })
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  const submit = () => {
    const range = validateDateRange(form.startDate, form.endDate)
    const next: FieldErrors<FormKey> = {
      startDate: range.start,
      endDate: range.end,
    }
    if (!form.roadName.trim()) next.roadName = 'Enter a road name.'
    setErrors(next)
    if (hasErrors(next)) return
    onSubmit({
      roadName: form.roadName.trim().toUpperCase(),
      startDate: form.startDate,
      endDate: form.endDate,
    })
  }

  return (
    <QueryForm onSubmit={submit} busy={busy}>
      <Field
        id='dir-road'
        label='Road name'
        value={form.roadName}
        error={errors.roadName}
        hint='No suffix, e.g. WESTERN, ASHLAND.'
        onChange={(e) => setForm({ ...form, roadName: e.target.value })}
      />
      <Field
        id='dir-start'
        label='Start date'
        type='date'
        value={form.startDate}
        error={errors.startDate}
        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
      />
      <Field
        id='dir-end'
        label='End date (exclusive)'
        type='date'
        value={form.endDate}
        error={errors.endDate}
        hint='This day is not included.'
        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
      />
    </QueryForm>
  )
}

function DirectionalResults({ data }: { data: DirectionalComparisonResponse }) {
  const comparison = data.comparison
  const chartRows = data.directionalAverages.map((a) => ({
    ...a,
    label: DIRECTION_NAMES[a.direction] ?? a.direction,
    value: toNumber(a.averageVolume),
  }))

  return (
    <>
      <div className='grid gap-4 sm:grid-cols-3'>
        <StatTile
          label='Road'
          value={data.roadname}
          hint={formatExclusiveRange(
            data.period.start,
            data.period.endExclusive
          )}
        />
        <StatTile
          label='Busier direction'
          value={
            comparison
              ? comparison.busierDirection
                ? (DIRECTION_NAMES[comparison.busierDirection] ??
                  comparison.busierDirection)
                : 'Equal'
              : MISSING
          }
          hint={
            comparison ? `${comparison.directions.join(' vs ')}` : undefined
          }
        />
        <StatTile
          label='Difference'
          value={
            comparison
              ? formatPercent(comparison.percentageDifference)
              : MISSING
          }
          hint='Absolute difference ÷ mean of the two directions'
        />
      </div>

      {!comparison && (
        <Alert>
          <AlertTitle>
            {data.message ?? 'Insufficient directional data'}
          </AlertTitle>
          <AlertDescription>
            A comparison needs both NB and SB, or both EB and WB, records in the
            range. The directions that were found are listed below.
          </AlertDescription>
        </Alert>
      )}

      <Disclaimer>
        Each direction&apos;s value is the mean of its segments&apos; average
        reported daily volume (vehicles/day) — not a total of vehicles.
      </Disclaimer>

      <SectionCard
        title='Average daily volume by direction'
        description='Vehicles/day per segment, averaged across segments in each direction.'
      >
        <ChartFrame
          label='Bar chart of average daily volume by direction'
          height={280}
        >
          <ResponsiveContainer width='100%' height='100%'>
            <BarChart
              data={chartRows}
              margin={{ top: 24, right: 16, bottom: 4, left: 8 }}
            >
              <CartesianGrid vertical={false} {...gridProps} />
              <XAxis dataKey='label' {...axisProps} />
              <YAxis
                width={64}
                tickFormatter={(v: number) => formatVolume(v)}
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
                      title={row.label}
                      rows={[
                        {
                          label: 'average vehicles/day',
                          value: formatVolume(row.averageVolume),
                          color: 'var(--viz-series)',
                        },
                        {
                          label: 'segments',
                          value: formatInteger(row.segmentCount),
                        },
                        {
                          label: 'records',
                          value: formatInteger(row.recordCount),
                        },
                      ]}
                    />
                  )
                }}
              />
              <Bar
                dataKey='value'
                fill='var(--viz-series)'
                radius={[4, 4, 0, 0]}
                maxBarSize={64}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey='value'
                  position='top'
                  className='fill-foreground text-xs'
                  formatter={(v: unknown) => formatVolume(v)}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
      </SectionCard>

      <SectionCard title='Directions'>
        <TrafficTable
          data={data.directionalAverages}
          columns={columns}
          caption='Directional averages'
          getRowId={(r) => r.direction}
        />
      </SectionCard>

      <DirectionProfile data={data} />
    </>
  )
}

const columns: ColumnDef<DirectionalAverage, unknown>[] = [
  {
    accessorKey: 'direction',
    header: 'Direction',
    cell: ({ row }) =>
      `${DIRECTION_NAMES[row.original.direction] ?? row.original.direction} (${row.original.direction})`,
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
    id: 'segments',
    header: 'Segments',
    meta: { className: 'text-end' },
    cell: ({ row }) => <Val>{formatInteger(row.original.segmentCount)}</Val>,
  },
  {
    id: 'records',
    header: 'Records',
    meta: { className: 'text-end' },
    cell: ({ row }) => <Val>{formatInteger(row.original.recordCount)}</Val>,
  },
]
