import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import { toNumber } from '@/lib/api/ejson'
import { type NearbyParams, nearbyQuery } from '@/lib/api/endpoints'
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
import { useTrafficCollection } from '@/hooks/use-traffic-collection'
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
import { TrafficTable } from '@/components/traffic/data-table'
import { QueryForm } from '@/components/traffic/form-fields'
import {
  LIVE_LABELS,
  classifyLive,
  nearbyFeatures,
} from '@/components/traffic/map/map-data'
import { CoverageNote } from '@/components/traffic/map/map-legend'
import { SegmentPopup } from '@/components/traffic/map/map-popups'
import { ObservationList } from '@/components/traffic/map/observation-list'
import { QueryMapCard } from '@/components/traffic/map/query-map-card'
import { TrafficMap } from '@/components/traffic/map/traffic-map'
import { PageShell } from '@/components/traffic/page-shell'
import { NearbyFields } from '@/components/traffic/query-form-fields'
import {
  type NearbyFormValues,
  formLocation,
  initialNearbyForm,
  milesToMeters,
  validateNearbyForm,
} from '@/components/traffic/query-forms'
import { QueryStatus } from '@/components/traffic/query-status'
import { type FieldErrors, sortableNumber } from '@/components/traffic/utils'

const route = getRouteApi('/_app/nearby')

export function NearbyTraffic() {
  const collection = useTrafficCollection()
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const [form, setForm] = useState<NearbyFormValues>(() =>
    initialNearbyForm(search)
  )
  const [errors, setErrors] = useState<FieldErrors<keyof NearbyFormValues>>({})

  const params: NearbyParams | null =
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
    const result = validateNearbyForm(form)
    setErrors(result.errors)
    if (result.params) {
      const submitted = result.params
      void collection.run(submitted, () => navigate({ search: submitted }))
    }
  }

  return (
    <PageShell
      eyebrow='Q1 · Recorded + historical'
      title='Nearby traffic conditions'
      description='Every historical count segment within a radius, with its latest reported average daily volume and — where a TomTom observation could be associated — the latest recorded speed.'
      >
      <NearbyMap
        form={form}
        onSelectLocation={(loc) =>
          setForm((f) => ({
            ...f,
            latitude: String(loc.latitude),
            longitude: String(loc.longitude),
          }))
        }
        data={params ? query.data : undefined}
        fitKey={params ? JSON.stringify(params) : null}
      />

      <QueryForm onSubmit={submit} busy={query.isFetching || collection.busy}>
        <NearbyFields
          idPrefix='nearby'
          values={form}
          errors={errors}
          onChange={setForm}
        />
      </QueryForm>

      {collection.message && (
        <p role='status' className='text-sm'>
          {collection.message}
        </p>
      )}
      <ObservationList data={params ? query.data : undefined} />
      <QueryStatus
        query={query}
        idle={params === null}
        idleMessage='Click the map or enter coordinates, then run the query.'
        isEmpty={(data) => data.results.length === 0}
        emptyMessage='No historical count segments were found within this radius. Try a larger radius or a different location.'
      >
        {(data) => <NearbyResults data={data} />}
      </QueryStatus>
    </PageShell>
  )
}

/** Map with location picking (form) and Q1 results (last run). */
function NearbyMap({
  form,
  onSelectLocation,
  data,
  fitKey,
  aside,
}: {
  form: NearbyFormValues
  onSelectLocation: (loc: { latitude: number; longitude: number }) => void
  data: NearbyResponse | undefined
  fitKey: string | null
  aside?: React.ReactNode
}) {
  const selected = useMemo(() => formLocation(form), [form])
  const features = useMemo(() => (data ? nearbyFeatures(data) : []), [data])
  const missing = data
    ? data.results.length -
      features.filter((feature) => feature.ref.kind === 'nearby').length
    : 0
  return (
    <QueryMapCard
      legend='nearby'
      aside={aside}
      footer={
        <>
          <CoverageNote />
          {missing > 0 && (
            <p className='text-xs text-muted-foreground'>
              {missing} segment(s) returned no usable coordinates and appear
              only in the table.
            </p>
          )}
        </>
      }
    >
      <TrafficMap
        label='Map of nearby traffic segments. Click to choose a search location.'
        selected={selected}
        radiusMeters={milesToMeters(form.radiusMiles)}
        onSelectLocation={onSelectLocation}
        features={features}
        renderPopup={(f) => <SegmentPopup feature={f} />}
        fitKey={fitKey}
      />
    </QueryMapCard>
  )
}

export function NearbyResults({ data }: { data: NearbyResponse }) {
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
          label='	With traffic association'
          value={formatInteger(data.segmentsWithTrafficAssociation)}
          hint={`${formatInteger(withLive)} report a recorded speed`}
        />
        <StatTile
          label='Traffic observations used'
          value={formatInteger(data.trafficObservationsConsidered)}
          hint={`${formatInteger(data.unresolvedTrafficObservations)} could not be matched to a segment`}
        />
        <StatTile
          label='As of'
          value={formatDateTime(data.asOf)}
          hint="Latest stored speeds; check observation timestamps"
        />
      </div>

      <Disclaimer>
        Historical volume is the source&apos;s reported average vehicles/day for
        the latest available date — not a live count. Recorded speeds (mph) are
        associated with segments approximately, by road geometry; segments
        without a matched observation show no speed rather than zero.
      </Disclaimer>

      <SectionCard
        title='Segments'
        description='Table alternative to the map, with the same data.'
      >
        <TrafficTable
          data={data.results}
          columns={columns}
          caption='Nearby traffic segments'
          getRowId={(r) => String(r.segmentID)}
        />
      </SectionCard>
    </>
  )
}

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
    id: 'status',
    accessorFn: (r) => LIVE_LABELS[classifyLive(r)],
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Traffic data' />
    ),
    cell: ({ row }) => (
      <span className='text-xs'>{LIVE_LABELS[classifyLive(row.original)]}</span>
    ),
  },
  {
    id: 'currentSpeed',
    accessorFn: (r) => sortableNumber(r.currentSpeedMph),
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title='Recorded speed' />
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
    header: 'Traffic observed',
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
