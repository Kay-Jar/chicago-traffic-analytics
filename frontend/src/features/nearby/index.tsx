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
  formatRelative,
  minutesAgo,
} from '@/lib/format'
import { QUERY_NAMES } from '@/lib/query-names'
import { useTrafficCollection } from '@/hooks/use-traffic-collection'
import { DataTableColumnHeader } from '@/components/data-table'
import {
  AssociationCell,
  LocateCell,
  Disclaimer,
  SectionCard,
  SegmentActions,
  SegmentLabel,
  StatTile,
  TimeVal,
  Val,
} from '@/components/traffic/cells'
import { TrafficTable } from '@/components/traffic/data-table'
import { QueryForm, StaleResultsNotice } from '@/components/traffic/form-fields'
import { ObservationAge, SamplingStatus } from '@/components/traffic/freshness'
import {
  LIVE_LABELS,
  classifyLive,
  nearbyFeatures,
  latestObservations,
  type MapResultFeature,
  hasSegmentExtents,
  probeFeatures,
  withSegmentExtents,
} from '@/components/traffic/map/map-data'
import { CoverageNote } from '@/components/traffic/map/map-legend'
import { SegmentPopup } from '@/components/traffic/map/map-popups'
import {
  MapSelectionContext,
  activeRowFor,
  useMapSelection,
  useSelectionState,
} from '@/components/traffic/map/map-selection'
import { ObservationList } from '@/components/traffic/map/observation-list'
import {
  ObservationPointsToggle,
  SegmentExtentsToggle,
} from '@/components/traffic/map/observation-points-toggle'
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
  const [failed, setFailed] = useState(false)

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

  const data = params ? query.data : undefined
  const baseFeatures = useMemo(() => (data ? nearbyFeatures(data) : []), [data])
  const selection = useSelectionState(baseFeatures)

  const submit = () => {
    const result = validateNearbyForm(form)
    setErrors(result.errors)
    setFailed(!result.params)
    if (result.params) {
      const submitted = result.params
      void collection.run(submitted, () => navigate({ search: submitted }))
    }
  }

  return (
    <PageShell
      eyebrow={`${QUERY_NAMES.q1.id} · Recorded + historical`}
      title={QUERY_NAMES.q1.name}
      description='Every historical count segment within a radius, with its latest reported average daily volume and — where a stored TomTom observation could be associated — its recorded speed.'
    >
      <MapSelectionContext.Provider value={selection}>
        <NearbyMap
          form={form}
          onSelectLocation={(loc) =>
            setForm((f) => ({
              ...f,
              latitude: String(loc.latitude),
              longitude: String(loc.longitude),
            }))
          }
          data={data}
          baseFeatures={baseFeatures}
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

        <SamplingStatus message={collection.message} busy={collection.busy} />
        <StaleResultsNotice show={failed && params !== null} />

        <QueryStatus
          query={query}
          idle={params === null}
          idleMessage='Click the map or enter coordinates, then run the query.'
          isEmpty={(data) => data.results.length === 0}
          emptyMessage='No historical count segments were found within this radius. Try a larger radius or a different location. Any standalone TomTom observations are listed below.'
        >
          {(data) => <NearbyResults data={data} />}
        </QueryStatus>
      </MapSelectionContext.Provider>

      <ObservationList data={data} />
    </PageShell>
  )
}

/** Map with location picking (form) and Q1 results (last run). */
function NearbyMap({
  form,
  onSelectLocation,
  data,
  baseFeatures,
  fitKey,
}: {
  form: NearbyFormValues
  onSelectLocation: (loc: { latitude: number; longitude: number }) => void
  data: NearbyResponse | undefined
  baseFeatures: MapResultFeature[]
  fitKey: string | null
}) {
  const selection = useMapSelection()
  const [showProbes, setShowProbes] = useState(false)
  const [showExtents, setShowExtents] = useState(true)
  const selected = useMemo(() => formLocation(form), [form])
  const probes = useMemo(
    () => (data ? probeFeatures(data.trafficObservations, data.asOf) : []),
    [data]
  )
  const extentsAvailable = useMemo(
    () => hasSegmentExtents(baseFeatures),
    [baseFeatures]
  )
  const features = useMemo(() => {
    const withExtents =
      showExtents && extentsAvailable
        ? withSegmentExtents(baseFeatures)
        : baseFeatures
    return showProbes ? [...withExtents, ...probes] : withExtents
  }, [showExtents, extentsAvailable, baseFeatures, showProbes, probes])
  const missing = data
    ? data.results.length -
      baseFeatures.filter((feature) => feature.ref.kind === 'nearby').length
    : 0
  return (
    <QueryMapCard
      legend='nearby'
      probes={showProbes && probes.length > 0}
      extents={showExtents && extentsAvailable}
      toolbar={
        <div className='flex flex-col gap-2'>
          <ObservationPointsToggle
            id='nearby-probes'
            checked={showProbes}
            onCheckedChange={setShowProbes}
            count={probes.length}
          />
          {data && (
            <SegmentExtentsToggle
              id='nearby-extents'
              checked={showExtents}
              onCheckedChange={setShowExtents}
              available={extentsAvailable}
            />
          )}
        </div>
      }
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
        activeFeatureId={selection?.activeId}
        onFeatureSelect={selection?.select}
      />
    </QueryMapCard>
  )
}

export function NearbyResults({ data }: { data: NearbyResponse }) {
  const selection = useMapSelection()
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
          label='Query run'
          value={formatDateTime(data.asOf)}
          hint='When the API answered, not when traffic was observed'
        />
      </div>

      <ObservationAge
        primary={{
          range: data.primaryObservationRange,
          timestamps: data.results
            .filter((r) => r.association)
            .map((r) => r.trafficTimestamp),
        }}
        standalone={{
          range: data.standaloneObservationRange,
          timestamps: latestObservations(
            data.trafficObservations,
            data.asOf
          ).map((o) => o.query_timestamp),
        }}
        noneMessage='None of these segments has an associated recorded speed, so no observation times apply. Standalone observations, listed separately, show their own times.'
      />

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
          activeRowId={activeRowFor(selection, 'nearby')}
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
            <span className='text-muted-foreground'>
              {formatRelative(row.original.trafficTimestamp)}
            </span>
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
      <div className='flex gap-1'>
        <LocateCell
          featureId={`nearby-${row.original.segmentID}`}
          label={`segment ${row.original.segmentID}`}
        />
        <SegmentActions
          segmentID={row.original.segmentID}
          roadname={row.original.roadname}
          direction={row.original.direction}
          coordinates={row.original.coordinates}
        />
      </div>
    ),
  },
]
