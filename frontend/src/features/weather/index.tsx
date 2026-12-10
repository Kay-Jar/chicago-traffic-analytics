import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { type ColumnDef } from '@tanstack/react-table'
import { CloudOff } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toNumber } from '@/lib/api/ejson'
import { type WeatherParams, weatherQuery } from '@/lib/api/endpoints'
import {
  type WeatherConditionSegment,
  type WeatherConditionsResponse,
  type WeatherObservation,
} from '@/lib/api/types'
import { DEFAULTS } from '@/lib/defaults'
import {
  MISSING,
  formatDate,
  formatDateTime,
  formatHumidity,
  formatInteger,
  formatMeters,
  formatMilesFromMeters,
  formatMph,
  formatPercent,
  formatPrecipitation,
  formatTemperature,
  formatVisibility,
  formatVolume,
  formatWind,
  formatRelative,
  minutesAgo,
} from '@/lib/format'
import { QUERY_NAMES } from '@/lib/query-names'
import { useTrafficCollection } from '@/hooks/use-traffic-collection'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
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
import { ChartFrame, ChartTooltipBox } from '@/components/traffic/chart-parts'
import { TrafficTable } from '@/components/traffic/data-table'
import { QueryForm, StaleResultsNotice } from '@/components/traffic/form-fields'
import { ObservationAge, SamplingStatus } from '@/components/traffic/freshness'
import {
  SLOWDOWN_LABELS,
  classifySlowdown,
  type MapResultFeature,
  hasSegmentExtents,
  latestObservations,
  probeFeatures,
  weatherFeatures,
  withSegmentExtents,
} from '@/components/traffic/map/map-data'
import {
  CoverageNote,
  SlowdownClassNote,
} from '@/components/traffic/map/map-legend'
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
import { WeatherFields } from '@/components/traffic/query-form-fields'
import {
  type WeatherFormValues,
  formLocation,
  initialWeatherForm,
  weatherFormMeters,
  validateWeatherForm,
} from '@/components/traffic/query-forms'
import { QueryStatus } from '@/components/traffic/query-status'
import {
  type FieldErrors,
  axisProps,
  gridProps,
  sortableNumber,
} from '@/components/traffic/utils'

const route = getRouteApi('/_app/weather')

export function WeatherConditions() {
  const collection = useTrafficCollection()
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const [form, setForm] = useState<WeatherFormValues>(() =>
    initialWeatherForm(search)
  )
  const [errors, setErrors] = useState<FieldErrors<keyof WeatherFormValues>>({})
  const [failed, setFailed] = useState(false)

  const params: WeatherParams | null =
    search.latitude !== undefined &&
    search.longitude !== undefined &&
    search.radiusMeters !== undefined &&
    search.limit !== undefined
      ? {
          latitude: search.latitude,
          longitude: search.longitude,
          radiusMeters: search.radiusMeters,
          limit: search.limit,
        }
      : null

  const query = useQuery({
    ...weatherQuery(params ?? DEFAULTS.weather),
    enabled: params !== null,
  })

  const data = params ? query.data : undefined
  const baseFeatures = useMemo(
    () => (data ? weatherFeatures(data) : []),
    [data]
  )
  const selection = useSelectionState(baseFeatures)

  const submit = () => {
    const result = validateWeatherForm(form)
    setErrors(result.errors)
    setFailed(!result.params)
    if (result.params) {
      const submitted = result.params
      void collection.run(submitted, () => navigate({ search: submitted }))
    }
  }

  return (
    <PageShell
      eyebrow={`${QUERY_NAMES.q6.id} · Recorded traffic + weather`}
      title={QUERY_NAMES.q6.name}
      description='Segments ranked by recorded slowdown relative to free-flow speed, with weather near the time of the traffic observation.'
    >
      <MapSelectionContext.Provider value={selection}>
        <WeatherMap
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
          <WeatherFields
            idPrefix='wx'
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
          emptyMessage='No historical segment has an associated recorded speed in this radius. Any standalone TomTom observations are listed below.'
        >
          {(data) => <WeatherResults data={data} />}
        </QueryStatus>
      </MapSelectionContext.Provider>

      <ObservationList data={data} />
    </PageShell>
  )
}

/** Map with location picking (form, miles) and Q6 results coloured by slowdown. */
function WeatherMap({
  form,
  onSelectLocation,
  data,
  baseFeatures,
  fitKey,
}: {
  form: WeatherFormValues
  onSelectLocation: (loc: { latitude: number; longitude: number }) => void
  data: WeatherConditionsResponse | undefined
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
  return (
    <QueryMapCard
      legend='weather'
      probes={showProbes && probes.length > 0}
      extents={showExtents && extentsAvailable}
      toolbar={
        <div className='flex flex-col gap-2'>
          <ObservationPointsToggle
            id='weather-probes'
            checked={showProbes}
            onCheckedChange={setShowProbes}
            count={probes.length}
          />
          {data && (
            <SegmentExtentsToggle
              id='weather-extents'
              checked={showExtents}
              onCheckedChange={setShowExtents}
              available={extentsAvailable}
            />
          )}
        </div>
      }
      footer={
        <>
          <SlowdownClassNote />
          <CoverageNote />
          {data && data.totalComparableSegments > data.results.length && (
            <p className='text-xs text-muted-foreground'>
              The ranked list shows the {data.results.length} worst of{' '}
              {data.totalComparableSegments} comparable segments (max ranked
              segments setting).
            </p>
          )}
        </>
      }
    >
      <TrafficMap
        label='Map of traffic slowdowns. Click to choose a search location.'
        selected={selected}
        radiusMeters={weatherFormMeters(form)}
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

export function WeatherResults({ data }: { data: WeatherConditionsResponse }) {
  const selection = useMapSelection()
  return (
    <>
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <StatTile
          label='Comparable segments'
          value={formatInteger(data.totalComparableSegments)}
          hint={`Showing top ${data.results.length}`}
        />
        <StatTile
          label='Historical segments in radius'
          value={formatInteger(data.nearbyHistoricalSegments)}
          hint={`${formatMilesFromMeters(data.radiusMeters)} radius`}
        />
        <StatTile
          label='Traffic observations used'
          value={formatInteger(data.trafficObservationsConsidered)}
          hint={`${formatInteger(data.unresolvedTrafficObservations)} unmatched`}
        />
        <StatTile
          label='Query run'
          value={formatDateTime(data.asOf)}
          hint={`When the API answered. Weather: up to ${data.weatherMaxAgeMinutes} min before each traffic observation, within ${formatMilesFromMeters(data.weatherRadiusMeters)}`}
        />
      </div>

      <ObservationAge
        primary={{
          range: data.primaryObservationRange,
          timestamps: data.results.map((r) => r.trafficTimestamp),
        }}
        standalone={{
          range: data.standaloneObservationRange,
          timestamps: latestObservations(
            data.trafficObservations,
            data.asOf
          ).map((o) => o.query_timestamp),
        }}
        noneMessage='No ranked segment carries an observation time.'
      />

      <Disclaimer>
        Slowdown = (1 − recorded speed ÷ free-flow speed) × 100; negative values
        mean traffic is faster than free-flow. Road associations are approximate
        and several historical segments may share one TomTom observation.
        Historical vehicles/day values are reported averages, not current
        counts.
      </Disclaimer>

      <SectionCard
        title='Slowdown by segment'
        description='Speed reduction relative to free-flow speed, worst first.'
      >
        <SlowdownChart rows={data.results} />
      </SectionCard>

      <SectionCard title='Segments'>
        <TrafficTable
          data={data.results}
          columns={columns}
          caption='Traffic slowdowns with weather'
          getRowId={(r) => String(r.segmentID)}
          activeRowId={activeRowFor(selection, 'weather')}
        />
      </SectionCard>
    </>
  )
}

function SlowdownChart({ rows }: { rows: WeatherConditionSegment[] }) {
  const chartRows = rows
    .map((r) => ({
      ...r,
      label:
        `${r.roadname ?? 'Unknown'} ${r.direction ?? ''} (${r.segmentID})`.replace(
          /\s+/g,
          ' '
        ),
      value: toNumber(r.slowdownPercent),
    }))
    .filter((r) => r.value !== null)

  return (
    <ChartFrame
      label='Bar chart of slowdown percent by segment'
      height={Math.max(220, chartRows.length * 34)}
    >
      <ResponsiveContainer width='100%' height='100%'>
        <BarChart
          data={chartRows}
          layout='vertical'
          margin={{ top: 4, right: 56, bottom: 4, left: 8 }}
          barCategoryGap={4}
        >
          <CartesianGrid horizontal={false} {...gridProps} />
          <XAxis
            type='number'
            tickFormatter={(v: number) => `${v}%`}
            {...axisProps}
          />
          <YAxis type='category' dataKey='label' width={210} {...axisProps} />
          <ReferenceLine x={0} stroke='var(--viz-axis)' />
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
                      label: 'slowdown',
                      value: formatPercent(row.slowdownPercent),
                      color: 'var(--viz-series)',
                    },
                    {
                      label: 'recorded speed',
                      value: formatMph(row.currentSpeedMph),
                    },
                    {
                      label: 'free-flow speed',
                      value: formatMph(row.freeFlowSpeedMph),
                    },
                    {
                      label: 'temperature',
                      value: formatTemperature(
                        row.weather?.temperature ?? null
                      ),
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
            maxBarSize={24}
            isAnimationActive={false}
          >
            <LabelList
              dataKey='value'
              position='right'
              className='fill-foreground text-xs'
              formatter={(v: unknown) => formatPercent(v)}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

function WeatherCell({ weather }: { weather: WeatherObservation | null }) {
  if (!weather) {
    return (
      <span className='flex items-center gap-1 text-xs text-muted-foreground'>
        <CloudOff className='size-3.5' /> No matching weather observation
      </span>
    )
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant='ghost'
          size='sm'
          className='h-auto flex-col items-start px-2 py-1 text-xs font-normal'
        >
          <span className='font-medium'>
            {formatTemperature(weather.temperature)} · wind{' '}
            {formatWind(weather.windSpeed)}
          </span>
          <span className='text-muted-foreground'>
            {weather.stationName ?? weather.stationID}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-72 text-sm'>
        <p className='mb-2 font-medium'>
          {weather.stationName ?? MISSING} ({weather.stationID})
        </p>
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
          <dt className='text-muted-foreground'>Temperature</dt>
          <dd>{formatTemperature(weather.temperature)}</dd>
          <dt className='text-muted-foreground'>Wind</dt>
          <dd>{formatWind(weather.windSpeed)}</dd>
          <dt className='text-muted-foreground'>Gusts</dt>
          <dd>{formatWind(weather.windGust)}</dd>
          <dt className='text-muted-foreground'>Visibility</dt>
          <dd>{formatVisibility(weather.visibility)}</dd>
          <dt className='text-muted-foreground'>Precip. (last 3 h)</dt>
          <dd>{formatPrecipitation(weather.precipitationLast3Hours)}</dd>
          <dt className='text-muted-foreground'>Humidity</dt>
          <dd>{formatHumidity(weather.relHumidity)}</dd>
          <dt className='text-muted-foreground'>Station distance</dt>
          <dd>{formatMeters(weather.distanceMeters)}</dd>
          <dt className='text-muted-foreground'>Observed</dt>
          <dd>{formatDateTime(weather.observation_timestamp)}</dd>
          <dt className='text-muted-foreground'>Retrieved</dt>
          <dd>{formatDateTime(weather.query_timestamp)}</dd>
        </dl>
        <p className='mt-2 text-xs text-muted-foreground'>
          National Weather Service observation, converted to US units.
        </p>
      </PopoverContent>
    </Popover>
  )
}

const columns: ColumnDef<WeatherConditionSegment, unknown>[] = [
  {
    id: 'road',
    header: 'Segment',
    cell: ({ row }) => (
      <div className='flex flex-col'>
        <SegmentLabel {...row.original} />
        <span className='text-xs text-muted-foreground tabular-nums'>
          #{row.original.segmentID}
        </span>
      </div>
    ),
  },
  {
    id: 'slowdown',
    accessorFn: (r) => sortableNumber(r.slowdownPercent),
    header: 'Slowdown',
    meta: { className: 'text-end font-medium' },
    cell: ({ row }) => (
      <div className='flex flex-col items-end'>
        <Val>{formatPercent(row.original.slowdownPercent)}</Val>
        <span className='text-xs font-normal text-muted-foreground'>
          {SLOWDOWN_LABELS[classifySlowdown(row.original.slowdownPercent)]}
        </span>
      </div>
    ),
  },
  {
    id: 'speeds',
    header: 'Recorded / free-flow',
    meta: { className: 'text-end' },
    cell: ({ row }) => (
      <span className='tabular-nums'>
        <Val>{formatMph(row.original.currentSpeedMph)}</Val>
        <span className='text-muted-foreground'> / </span>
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
    id: 'weather',
    header: 'Weather',
    cell: ({ row }) => <WeatherCell weather={row.original.weather} />,
  },
  {
    id: 'volume',
    header: 'Historical vehicles/day',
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
          featureId={`weather-${row.original.segmentID}`}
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
