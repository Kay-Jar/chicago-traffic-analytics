import { useMemo } from 'react'
import { type ColumnDef } from '@tanstack/react-table'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { pointFromGeoJson, toNumber } from '@/lib/api/ejson'
import {
  type DirectionalComparisonResponse,
  type DirectionalSegmentAverage,
} from '@/lib/api/types'
import { formatInteger, formatVolume } from '@/lib/format'
import { SectionCard, Val } from '@/components/traffic/cells'
import {
  ChartFrame,
  ChartTooltipBox,
  LegendKey,
} from '@/components/traffic/chart-parts'
import { TrafficTable } from '@/components/traffic/data-table'
import { axisProps, gridProps } from '@/components/traffic/utils'

const SERIES = ['var(--viz-series)', 'var(--viz-series-2)'] as const

type ProfileRow = DirectionalSegmentAverage & {
  position: number
  value: number | null
}

/**
 * Along-the-road profile: each segment's average volume plotted by its
 * midpoint position (latitude for NB/SB roads, longitude for EB/WB), one line
 * per direction. Uses only the proposed `segmentAverages` field; renders
 * nothing until the API provides it.
 *
 * A map is deliberately not used: opposite-direction segments usually share
 * a location, so their markers would overlap, and offsetting them would
 * fabricate geometry.
 */
export function DirectionProfile({
  data,
}: {
  data: DirectionalComparisonResponse
}) {
  const directions = data.comparison?.directions ?? null
  const axis =
    directions?.[0] === 'EB' || directions?.[0] === 'WB'
      ? 'longitude'
      : 'latitude'

  const rows = useMemo<ProfileRow[]>(() => {
    const out: ProfileRow[] = []
    for (const seg of data.segmentAverages ?? []) {
      const point = pointFromGeoJson(seg.coordinates)
      if (!point) continue
      out.push({
        ...seg,
        position: point[axis],
        value: toNumber(seg.averageVolume),
      })
    }
    return out.sort((a, b) => a.position - b.position)
  }, [data.segmentAverages, axis])

  if (!directions || rows.length === 0) return null

  const series = directions.map((direction, i) => ({
    direction,
    color: SERIES[i],
    data: rows.filter((r) => r.direction === direction),
  }))
  const unplaced = (data.segmentAverages?.length ?? 0) - rows.length
  const axisLabel =
    axis === 'latitude' ? 'Position: south → north' : 'Position: west → east'

  return (
    <SectionCard
      title='Volume along the road'
      description={`Each point is one segment's average reported vehicles/day, placed by its midpoint. ${axisLabel}. The direction averages above are the means of these values.`}
    >
      <div className='flex flex-col gap-3'>
        <LegendKey
          items={series.map((s) => ({
            label: `${s.direction} (${s.data.length} segments)`,
            color: s.color,
            shape: 'line' as const,
          }))}
        />
        <ChartFrame
          label={`Average daily volume by position along ${data.roadname}`}
        >
          <ResponsiveContainer width='100%' height='100%'>
            <LineChart margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
              <CartesianGrid vertical={false} {...gridProps} />
              <XAxis
                type='number'
                dataKey='position'
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v: number) => v.toFixed(3)}
                {...axisProps}
              />
              <YAxis
                width={64}
                tickFormatter={(v: number) => formatVolume(v)}
                {...axisProps}
              />
              <Tooltip
                cursor={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as ProfileRow | undefined
                  if (!active || !row) return null
                  return (
                    <ChartTooltipBox
                      title={`${row.direction} · segment ${row.segmentID}`}
                      rows={[
                        {
                          label: 'average vehicles/day',
                          value: formatVolume(row.averageVolume),
                        },
                        {
                          label: 'records',
                          value: formatInteger(row.recordCount),
                        },
                        {
                          label: 'from → to',
                          value: `${row.fromSegment ?? '?'} → ${row.toSegment ?? '?'}`,
                        },
                      ]}
                    />
                  )
                }}
              />
              {series.map((s, i) => (
                <Line
                  key={s.direction}
                  data={s.data}
                  dataKey='value'
                  name={s.direction}
                  stroke={s.color}
                  strokeWidth={2}
                  // Second direction: dashed line + hollow markers, so the
                  // series differ by more than colour.
                  strokeDasharray={i === 1 ? '6 4' : undefined}
                  dot={
                    i === 1
                      ? { r: 4, strokeWidth: 2, fill: 'var(--card)' }
                      : { r: 4, strokeWidth: 0, fill: s.color }
                  }
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>
        {unplaced > 0 && (
          <p className='text-xs text-muted-foreground'>
            {unplaced} segment(s) have no stored midpoint and appear only in the
            table.
          </p>
        )}
        <TrafficTable
          data={data.segmentAverages ?? []}
          columns={columns}
          caption='Per-segment directional averages'
          getRowId={(r) => `${r.direction}-${r.segmentID}`}
          pageSize={10}
        />
      </div>
    </SectionCard>
  )
}

const columns: ColumnDef<DirectionalSegmentAverage, unknown>[] = [
  { accessorKey: 'direction', header: 'Direction' },
  {
    accessorKey: 'segmentID',
    header: 'Segment',
    cell: ({ row }) => (
      <span className='tabular-nums'>{row.original.segmentID}</span>
    ),
  },
  {
    id: 'range',
    header: 'From → to',
    cell: ({ row }) => (
      <span className='text-xs'>
        {row.original.fromSegment ?? '?'} → {row.original.toSegment ?? '?'}
      </span>
    ),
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
    id: 'records',
    header: 'Records',
    meta: { className: 'text-end' },
    cell: ({ row }) => <Val>{formatInteger(row.original.recordCount)}</Val>,
  },
]
