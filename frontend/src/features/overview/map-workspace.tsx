import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import {
  type BusySegmentsParams,
  type NearbyParams,
  type WeatherParams,
  busySegmentsQuery,
  nearbyQuery,
  weatherQuery,
} from '@/lib/api/endpoints'
import { DEFAULTS } from '@/lib/defaults'
import { QUERY_NAMES } from '@/lib/query-names'
import { useTrafficCollection } from '@/hooks/use-traffic-collection'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { QueryForm, StaleResultsNotice } from '@/components/traffic/form-fields'
import { SamplingStatus } from '@/components/traffic/freshness'
import {
  nearbyFeatures,
  type MapResultFeature,
  busyFeatures,
  hasSegmentExtents,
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
  useSelectionState,
} from '@/components/traffic/map/map-selection'
import { ObservationList } from '@/components/traffic/map/observation-list'
import {
  ObservationPointsToggle,
  SegmentExtentsToggle,
} from '@/components/traffic/map/observation-points-toggle'
import { QueryMapCard } from '@/components/traffic/map/query-map-card'
import { type LatLon, TrafficMap } from '@/components/traffic/map/traffic-map'
import {
  BusyFields,
  NearbyFields,
  WeatherFields,
} from '@/components/traffic/query-form-fields'
import {
  type BusyFormValues,
  type LocationValues,
  type NearbyFormValues,
  type WeatherFormValues,
  formLocation,
  initialBusyForm,
  initialNearbyForm,
  initialWeatherForm,
  weatherFormMeters,
  milesToMeters,
  validateBusyForm,
  validateNearbyForm,
  validateWeatherForm,
} from '@/components/traffic/query-forms'
import { QueryStatus } from '@/components/traffic/query-status'
import { type FieldErrors } from '@/components/traffic/utils'
import { BusySegmentsResults } from '@/features/busy-segments'
import { NearbyResults } from '@/features/nearby'
import { WeatherResults } from '@/features/weather'

type Tab = 'nearby' | 'busy' | 'weather'

const TAB_QUERY = { nearby: 'q1', busy: 'q3', weather: 'q6' } as const

const TAB_LABELS: Record<Tab, string> = {
  nearby: `${QUERY_NAMES.q1.id} ${QUERY_NAMES.q1.short}`,
  busy: `${QUERY_NAMES.q3.id} ${QUERY_NAMES.q3.short}`,
  weather: `${QUERY_NAMES.q6.id} ${QUERY_NAMES.q6.short}`,
}

/** Strip the location so each form keeps only its own controls. */
function withoutLocation<V extends LocationValues>(
  v: V
): Omit<V, keyof LocationValues> {
  const { latitude: _lat, longitude: _lon, ...rest } = v
  void _lat
  void _lon
  return rest
}

/**
 * Map-driven workspace for the location-based queries. The map and the
 * selected location are shared by the three tabs; each tab keeps its own
 * radius (in miles; Q6 is converted to meters for its API), dates and limits. Queries run only
 * on "Run query" — never on pan, zoom or map clicks.
 */
export function MapWorkspace() {
  const collection = useTrafficCollection()
  const [tab, setTab] = useState<Tab>('nearby')
  const [location, setLocation] = useState<LocationValues>(() => {
    const d = initialNearbyForm()
    return { latitude: d.latitude, longitude: d.longitude }
  })
  const [nearbyRest, setNearbyRest] = useState(() =>
    withoutLocation(initialNearbyForm())
  )
  const [busyRest, setBusyRest] = useState(() =>
    withoutLocation(initialBusyForm())
  )
  const [weatherRest, setWeatherRest] = useState(() =>
    withoutLocation(initialWeatherForm())
  )

  const nearbyForm: NearbyFormValues = { ...location, ...nearbyRest }
  const busyForm: BusyFormValues = { ...location, ...busyRest }
  const weatherForm: WeatherFormValues = { ...location, ...weatherRest }

  const [nearbyErrors, setNearbyErrors] = useState<
    FieldErrors<keyof NearbyFormValues>
  >({})
  const [busyErrors, setBusyErrors] = useState<
    FieldErrors<keyof BusyFormValues>
  >({})
  const [weatherErrors, setWeatherErrors] = useState<
    FieldErrors<keyof WeatherFormValues>
  >({})

  const [failedTab, setFailedTab] = useState<Record<Tab, boolean>>({
    nearby: false,
    busy: false,
    weather: false,
  })
  const markFailed = (key: Tab, value: boolean) =>
    setFailedTab((prev) => ({ ...prev, [key]: value }))
  const [showProbes, setShowProbes] = useState(false)
  const [nearbyParams, setNearbyParams] = useState<NearbyParams | null>(null)
  const [busyParams, setBusyParams] = useState<BusySegmentsParams | null>(null)
  const [weatherParams, setWeatherParams] = useState<WeatherParams | null>(null)

  const nearby = useQuery({
    ...nearbyQuery(nearbyParams ?? DEFAULTS.nearby),
    enabled: nearbyParams !== null,
  })
  const busy = useQuery({
    ...busySegmentsQuery(busyParams ?? DEFAULTS.busy),
    enabled: busyParams !== null,
  })
  const weather = useQuery({
    ...weatherQuery(weatherParams ?? DEFAULTS.weather),
    enabled: weatherParams !== null,
  })

  const splitChange =
    <V extends LocationValues>(
      setRest: (r: Omit<V, keyof LocationValues>) => void
    ) =>
    (next: V) => {
      setLocation({ latitude: next.latitude, longitude: next.longitude })
      setRest(withoutLocation(next))
    }

  const selected = useMemo(() => formLocation(location), [location])
  const onSelectLocation = (loc: LatLon) =>
    setLocation({
      latitude: String(loc.latitude),
      longitude: String(loc.longitude),
    })

  const nearbyData = nearbyParams ? nearby.data : undefined
  const weatherData = weatherParams ? weather.data : undefined
  const nearbyMapFeatures = useMemo(
    () => (nearbyData ? nearbyFeatures(nearbyData) : []),
    [nearbyData]
  )
  const weatherMapFeatures = useMemo(
    () => (weatherData ? weatherFeatures(weatherData) : []),
    [weatherData]
  )
  const nearbyProbes = useMemo(
    () =>
      nearbyData
        ? probeFeatures(nearbyData.trafficObservations, nearbyData.asOf)
        : [],
    [nearbyData]
  )
  const weatherProbes = useMemo(
    () =>
      weatherData
        ? probeFeatures(weatherData.trafficObservations, weatherData.asOf)
        : [],
    [weatherData]
  )

  const busyData = busyParams ? busy.data : undefined
  const busyStart = busyParams?.startDate
  const busyEnd = busyParams?.endDate
  const busyMapFeatures = useMemo(
    () =>
      busyData && busyStart && busyEnd
        ? busyFeatures(busyData, { startDate: busyStart, endDate: busyEnd })
        : [],
    [busyData, busyStart, busyEnd]
  )
  const [showExtents, setShowExtents] = useState(true)
  const tabFeatures =
    tab === 'nearby'
      ? nearbyMapFeatures
      : tab === 'busy'
        ? busyMapFeatures
        : weatherMapFeatures
  const selection = useSelectionState(tabFeatures)
  const extentsAvailable = hasSegmentExtents(tabFeatures)
  const withExtents = (features: MapResultFeature[]) =>
    showExtents && extentsAvailable ? withSegmentExtents(features) : features

  const map = {
    nearby: {
      radius: milesToMeters(nearbyRest.radiusMiles),
      features: showProbes
        ? [...withExtents(nearbyMapFeatures), ...nearbyProbes]
        : withExtents(nearbyMapFeatures),
      probes: nearbyProbes.length,
      fitKey: nearbyParams ? `q1${JSON.stringify(nearbyParams)}` : null,
      legend: 'nearby' as const,
    },
    busy: {
      radius: milesToMeters(busyRest.radiusMiles),
      features: withExtents(busyMapFeatures),
      probes: 0,
      fitKey: busyParams ? `q3${JSON.stringify(busyParams)}` : null,
      legend: busyMapFeatures.length ? ('busy' as const) : ('area' as const),
    },
    weather: {
      radius: weatherFormMeters(weatherRest),
      features: showProbes
        ? [...withExtents(weatherMapFeatures), ...weatherProbes]
        : withExtents(weatherMapFeatures),
      probes: weatherProbes.length,
      fitKey: weatherParams ? `q6${JSON.stringify(weatherParams)}` : null,
      legend: 'weather' as const,
    },
  }[tab]

  const controls = (
    <div className='flex flex-col gap-4'>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className='grid w-full grid-cols-3'>
          {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
            <TabsTrigger
              key={t}
              value={t}
              className='text-xs'
              title={QUERY_NAMES[TAB_QUERY[t]].name}
            >
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <p className='text-xs text-muted-foreground'>
        {tab === 'nearby' &&
          'All count segments in the radius, with recorded speeds where a stored observation was associated. Radius in miles.'}
        {tab === 'busy' &&
          'Top ten segments by average reported daily volume. Radius in miles. Results have no coordinates and are listed below the map.'}
        {tab === 'weather' &&
          'Segments ranked by slowdown, coloured by our classification, with nearby weather. Radius in miles.'}
      </p>
      {tab === 'nearby' && (
        <QueryForm
          bare
          layout='narrow'
          busy={nearby.isFetching || collection.busy}
          onSubmit={() => {
            const r = validateNearbyForm(nearbyForm)
            setNearbyErrors(r.errors)
            markFailed('nearby', !r.params)
            if (r.params) {
              const submitted = r.params
              void collection.run(submitted, () => setNearbyParams(submitted))
            }
          }}
        >
          <NearbyFields
            idPrefix='ws-q1'
            values={nearbyForm}
            errors={nearbyErrors}
            onChange={splitChange<NearbyFormValues>(setNearbyRest)}
          />
        </QueryForm>
      )}
      {tab === 'busy' && (
        <QueryForm
          bare
          layout='narrow'
          busy={busy.isFetching}
          onSubmit={() => {
            const r = validateBusyForm(busyForm)
            setBusyErrors(r.errors)
            markFailed('busy', !r.params)
            if (r.params) setBusyParams(r.params)
          }}
        >
          <BusyFields
            idPrefix='ws-q3'
            values={busyForm}
            errors={busyErrors}
            onChange={splitChange<BusyFormValues>(setBusyRest)}
          />
        </QueryForm>
      )}
      {tab === 'weather' && (
        <QueryForm
          bare
          layout='narrow'
          busy={weather.isFetching || collection.busy}
          onSubmit={() => {
            const r = validateWeatherForm(weatherForm)
            setWeatherErrors(r.errors)
            markFailed('weather', !r.params)
            if (r.params) {
              const submitted = r.params
              void collection.run(submitted, () => setWeatherParams(submitted))
            }
          }}
        >
          <WeatherFields
            idPrefix='ws-q6'
            values={weatherForm}
            errors={weatherErrors}
            onChange={splitChange<WeatherFormValues>(setWeatherRest)}
          />
        </QueryForm>
      )}
    </div>
  )

  return (
    <>
      <MapSelectionContext.Provider value={selection}>
        <QueryMapCard
          legend={map.legend}
          probes={showProbes && map.probes > 0}
          extents={showExtents && extentsAvailable}
          toolbar={
            <div className='flex flex-col gap-2'>
              {tab !== 'busy' && (
                <ObservationPointsToggle
                  id='ws-probes'
                  checked={showProbes}
                  onCheckedChange={setShowProbes}
                  count={map.probes}
                />
              )}
              {tabFeatures.length > 0 && (
                <SegmentExtentsToggle
                  id='ws-extents'
                  checked={showExtents}
                  onCheckedChange={setShowExtents}
                  available={extentsAvailable}
                />
              )}
            </div>
          }
          aside={controls}
          footer={
            <>
              {tab === 'weather' && <SlowdownClassNote />}
              {tab !== 'busy' && <CoverageNote />}
            </>
          }
        >
          <TrafficMap
            label='Chicago traffic map. Click to choose a search location for the selected query.'
            selected={selected}
            radiusMeters={map.radius}
            onSelectLocation={onSelectLocation}
            features={map.features}
            renderPopup={(f) => <SegmentPopup feature={f} />}
            fitKey={map.fitKey}
            activeFeatureId={selection.activeId}
            onFeatureSelect={selection.select}
            overlayNote={
              tab === 'busy' && busyData?.length && !busyMapFeatures.length
                ? 'This API version returns no coordinates for ranked segments, so they are listed below rather than plotted.'
                : undefined
            }
          />
        </QueryMapCard>

        <section
          aria-label={`${QUERY_NAMES[TAB_QUERY[tab]].name} results`}
          className='flex flex-col gap-6'
        >
          {tab !== 'busy' && (
            <SamplingStatus
              message={collection.message}
              busy={collection.busy}
            />
          )}
          <StaleResultsNotice
            show={
              failedTab[tab] &&
              (tab === 'nearby'
                ? nearbyParams
                : tab === 'busy'
                  ? busyParams
                  : weatherParams) !== null
            }
          />
          {tab === 'nearby' && (
            <QueryStatus
              query={nearby}
              idle={!nearbyParams}
              idleMessage='Choose a location on the map (or type coordinates), adjust the radius, then select Run query.'
              isEmpty={(d) => d.results.length === 0}
              emptyMessage='No historical count segments were found within this radius.'
            >
              {(d) => (
                <>
                  <OpenPageLink to='/nearby' search={nearbyParams!} />
                  <NearbyResults data={d} />
                </>
              )}
            </QueryStatus>
          )}
          {tab === 'busy' && (
            <QueryStatus
              query={busy}
              idle={!busyParams}
              idleMessage='Choose a location on the map (or type coordinates), adjust the radius and dates, then select Run query.'
              isEmpty={(d) => d.length === 0}
              emptyMessage='No segments with reported volume were found for this area and date range.'
            >
              {(d) => (
                <>
                  <OpenPageLink to='/busy-segments' search={busyParams!} />
                  <BusySegmentsResults data={d} params={busyParams!} />
                </>
              )}
            </QueryStatus>
          )}
          {tab === 'weather' && (
            <QueryStatus
              query={weather}
              idle={!weatherParams}
              idleMessage='Choose a location on the map (or type coordinates), adjust the radius in miles, then select Run query.'
              isEmpty={(d) => d.results.length === 0}
              emptyMessage='No historical segment has an associated recorded speed in this radius. Any standalone TomTom observations are listed below.'
            >
              {(d) => (
                <>
                  <OpenPageLink to='/weather' search={weatherParams!} />
                  <WeatherResults data={d} />
                </>
              )}
            </QueryStatus>
          )}
          {tab === 'nearby' && <ObservationList data={nearbyData} />}
          {tab === 'weather' && <ObservationList data={weatherData} />}
        </section>
      </MapSelectionContext.Provider>
    </>
  )
}

function OpenPageLink(
  props:
    | { to: '/nearby'; search: NearbyParams }
    | { to: '/busy-segments'; search: BusySegmentsParams }
    | { to: '/weather'; search: WeatherParams }
) {
  return (
    <div className='flex justify-end'>
      <Button asChild variant='ghost' size='sm'>
        <Link to={props.to} search={props.search}>
          Open on its own page (shareable link)
          <ExternalLink />
        </Link>
      </Button>
    </div>
  )
}
