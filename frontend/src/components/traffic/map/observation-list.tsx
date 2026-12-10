import { type ColumnDef } from '@tanstack/react-table'
import { ChevronDown } from 'lucide-react'
import { parseEJsonDate } from '@/lib/api/ejson'
import {
  type NearbyResponse,
  type TrafficObservation,
  type WeatherConditionsResponse,
} from '@/lib/api/types'
import {
  formatDateTime,
  formatMph,
  formatPercent,
  formatRelative,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { DataTableColumnHeader } from '@/components/data-table'
import { TimeVal, Val } from '../cells'
import { TrafficTable } from '../data-table'
import { sortableNumber } from '../utils'
import { latestObservations, observationSlowdown } from './map-data'

/** "tomtom_61993a3c2781…4f05c90" — the full ID stays one click away. */
function abbreviateId(id: string): string {
  return id.length > 24 ? `${id.slice(0, 16)}…${id.slice(-7)}` : id
}

function ObservationId({ id }: { id: string }) {
  if (abbreviateId(id) === id) return <code className='text-xs'>{id}</code>
  return (
    <details className='max-w-64 text-xs'>
      <summary
        className='cursor-pointer font-mono'
        aria-label={`Observation ${abbreviateId(id)}, show full ID`}
      >
        {abbreviateId(id)}
      </summary>
      <code className='mt-1 block break-all text-muted-foreground'>{id}</code>
    </details>
  )
}

const columns: ColumnDef<TrafficObservation, unknown>[] = [
  {
    id: 'observation',
    header: 'Observation',
    cell: ({ row }) => (
      <div className='flex flex-col gap-0.5'>
        {row.original.requestedLocationName && (
          <span className='font-medium'>
            {row.original.requestedLocationName}
          </span>
        )}
        <ObservationId id={row.original._id} />
      </div>
    ),
  },
  {
    id: 'fetched',
    accessorFn: (r) => parseEJsonDate(r.query_timestamp)?.getTime(),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Recorded' />
    ),
    cell: ({ row }) => (
      <div className='flex flex-col text-xs'>
        <TimeVal value={row.original.query_timestamp} format={formatDateTime} />
        <span className='text-muted-foreground'>
          {formatRelative(row.original.query_timestamp)}
        </span>
      </div>
    ),
  },
  {
    id: 'speed',
    accessorFn: (r) => sortableNumber(r.currentSpeed),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Recorded speed' />
    ),
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatMph(row.original.currentSpeed)}</Val>
      </span>
    ),
  },
  {
    id: 'freeFlow',
    accessorFn: (r) => sortableNumber(r.freeFlowSpeed),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Free-flow speed' />
    ),
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatMph(row.original.freeFlowSpeed)}</Val>
      </span>
    ),
  },
  {
    id: 'slowdown',
    accessorFn: (r) => observationSlowdown(r) ?? undefined,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Slowdown' />
    ),
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatPercent(observationSlowdown(row.original))}</Val>
      </span>
    ),
  },
  {
    id: 'geometry',
    header: 'Map geometry',
    cell: ({ row }) => (
      <span className='text-xs'>
        {row.original.roadGeometry ? 'TomTom road line' : 'Probe point only'}
      </span>
    ),
  },
]

/**
 * Accessible table for standalone TomTom observations, shown after the
 * primary results. Collapsing or paging only affects this table: the map is
 * fed from the same `latestObservations` set independently.
 */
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
  const rows = latestObservations(data.trafficObservations, data.asOf)

  return (
    <Card className='gap-0 py-0'>
      <Collapsible>
        <CardHeader className='px-6 py-4'>
          <CollapsibleTrigger asChild>
            <Button
              variant='ghost'
              className='group -mx-2 h-auto w-[calc(100%+1rem)] justify-between px-2 py-1 text-start'
            >
              <span className='flex flex-col'>
                <span className='text-base font-semibold'>
                  Standalone TomTom observations ({rows.length})
                </span>
                <span className='text-xs font-normal whitespace-normal text-muted-foreground'>
                  Stored recordings near the search area, independent of
                  historical segment matching. Collapsing or paging this table
                  does not change the map.
                </span>
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  'size-4 shrink-0 transition-transform',
                  'group-data-[state=open]:rotate-180'
                )}
              />
            </Button>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className='pb-6'>
            {rows.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                No stored TomTom observations with usable timestamps were
                returned for this area.
              </p>
            ) : (
              <TrafficTable
                data={rows}
                columns={columns}
                caption='Standalone TomTom observations, newest first'
                initialSorting={[{ id: 'fetched', desc: true }]}
                pageSize={25}
                getRowId={(r) => r._id}
              />
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}
