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
import { useTrafficCollection } from '@/hooks/use-traffic-collection'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { QueryForm } from '@/components/traffic/form-fields'
import {
  nearbyFeatures,
  weatherFeatures,
} from '@/components/traffic/map/map-data'
import {
  CoverageNote,
  SlowdownClassNote,
} from '@/components/traffic/map/map-legend'
import { SegmentPopup } from '@/components/traffic/map/map-popups'
import { ObservationList } from '@/components/traffic/map/observation-list'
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
  metersValue,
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

const TAB_LABELS: Record<Tab, string> = {
  nearby: 'Q1 Nearby',
  busy: 'Q3 Busiest',
  weather: 'Q6 Slowdowns',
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
 * radius (miles for Q1/Q3, meters for Q6), dates and limits. Queries run only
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

  const map = {
    nearby: {
      radius: milesToMeters(nearbyRest.radiusMiles),
      features: nearbyMapFeatures,
      fitKey: nearbyParams ? `q1${JSON.stringify(nearbyParams)}` : null,
      legend: 'nearby' as const,
    },
    busy: {
      radius: milesToMeters(busyRest.radiusMiles),
      features: [],
      fitKey: busyParams ? `q3${JSON.stringify(busyParams)}` : null,
      legend: 'area' as const,
    },
    weather: {
      radius: metersValue(weatherRest.radiusMeters),
      features: weatherMapFeatures,
      fitKey: weatherParams ? `q6${JSON.stringify(weatherParams)}` : null,
      legend: 'weather' as const,
    },
  }[tab]

  const controls = (
    <div className='flex flex-col gap-4'>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className='grid w-full grid-cols-3'>
          {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
            <TabsTrigger key={t} value={t} className='text-xs'>
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <p className='text-xs text-muted-foreground'>
        {tab === 'nearby' &&
          'All count segments in the radius, with live speeds where an observation was associated. Radius in miles.'}
        {tab === 'busy' &&
          'Top ten segments by average reported daily volume. Radius in miles. Results have no coordinates and are listed below the map.'}
        {tab === 'weather' &&
          'Segments ranked by slowdown, coloured by our classification, with nearby weather. Radius in meters.'}
      </p>
      {tab === 'nearby' && (
        <QueryForm
          bare
          layout='narrow'
          busy={nearby.isFetching || collection.busy}
          onSubmit={() => {
            const r = validateNearbyForm(nearbyForm)
            setNearbyErrors(r.errors)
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
      {tab !== 'busy' && collection.message && (
        <p role='status' className='text-sm'>
          {collection.message}
        </p>
      )}
      {tab === 'nearby' && <ObservationList data={nearbyData} />}
      {tab === 'weather' && <ObservationList data={weatherData} />}
      <QueryMapCard
        legend={map.legend}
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
          overlayNote={
            tab === 'busy'
              ? 'Busiest-segment results include no coordinates, so they are listed below rather than plotted.'
              : undefined
          }
        />
      </QueryMapCard>

      <section
        aria-label={`${TAB_LABELS[tab]} results`}
        className='flex flex-col gap-6'
      >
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
            idleMessage='Choose a location on the map (or type coordinates), adjust the radius in meters, then select Run query.'
            isEmpty={(d) => d.results.length === 0}
            emptyMessage='No historical segment has an associated recent live speed. Standalone TomTom observations are shown separately when available.'
          >
            {(d) => (
              <>
                <OpenPageLink to='/weather' search={weatherParams!} />
                <WeatherResults data={d} />
              </>
            )}
          </QueryStatus>
        )}
      </section>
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
