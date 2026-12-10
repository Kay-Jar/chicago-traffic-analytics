import { useEffect, useRef, useState } from 'react'
import { Loader2, MapPinOff, RotateCw } from 'lucide-react'
import maplibregl, {
  type GeoJSONSource,
  type MapLayerMouseEvent,
  type Map as MapLibreMap,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import {
  CHICAGO_CENTER,
  CHICAGO_ZOOM,
  MAP_STYLES,
  type MapResultFeature,
  circleBounds,
  featureBounds,
  isWebGLAvailable,
  circlePolygon,
  markerStyles,
} from './map-data'

export type LatLon = { latitude: number; longitude: number }

type TrafficMapProps = {
  /** Selected search location (marker + radius circle). */
  selected: LatLon | null
  radiusMeters: number | null
  /** Called when the user clicks empty map space. Omit to disable picking. */
  onSelectLocation?: (location: LatLon) => void
  features?: MapResultFeature[]
  renderPopup?: (feature: MapResultFeature) => React.ReactNode
  /** Changing this value fits the view to `selected` + radius (e.g. after Run). */
  fitKey?: string | null
  /** Short text overlaid on the map (e.g. a note about missing coordinates). */
  overlayNote?: React.ReactNode
  /** Centre on this point once the map is ready (e.g. a Q2 segment midpoint). */
  focusPoint?: LatLon | null
  /** Changing this value fits the view to all `features` (no search circle). */
  fitFeaturesKey?: string | null
  /**
   * Externally selected feature (e.g. a table row): highlighted, centred and
   * its popup opened. `onFeatureSelect` reports marker clicks and popup closes.
   */
  activeFeatureId?: string | null
  onFeatureSelect?: (id: string | null) => void
  className?: string
  label: string
}

const SRC_RADIUS = 'ct-radius'
const SRC_RESULTS = 'ct-results'
const CLICKABLE_LAYERS = [
  'ct-results-points',
  'ct-results-lines',
  'ct-results-approx',
]

type MapStatus = 'loading' | 'ready' | 'error' | 'unsupported'

export function TrafficMap({
  selected,
  radiusMeters,
  onSelectLocation,
  features = [],
  renderPopup,
  fitKey,
  overlayNote,
  focusPoint,
  fitFeaturesKey,
  activeFeatureId,
  onFeatureSelect,
  className,
  label,
}: TrafficMapProps) {
  const { resolvedTheme } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<maplibregl.Marker | null>(null)
  const popupRef = useRef<maplibregl.Popup | null>(null)
  const [status, setStatus] = useState<MapStatus>(() =>
    isWebGLAvailable() ? 'loading' : 'unsupported'
  )
  const [styleVersion, setStyleVersion] = useState(0)
  const [popup, setPopup] = useState<{
    feature: MapResultFeature
    node: HTMLDivElement
  } | null>(null)

  // Latest props for map event handlers registered once.
  const latest = useRef({ onSelectLocation, features, onFeatureSelect })
  useEffect(() => {
    latest.current = { onSelectLocation, features, onFeatureSelect }
  })
  // Opens a feature's popup; assigned once the map exists.
  const openPopupRef = useRef<
    ((feature: MapResultFeature, lngLat?: [number, number]) => void) | null
  >(null)

  // ---- create the map once --------------------------------------------------
  useEffect(() => {
    const container = containerRef.current
    if (!container || !isWebGLAvailable()) return
    let map: MapLibreMap
    try {
      map = new maplibregl.Map({
        container,
        style: MAP_STYLES[resolvedTheme],
        center: [CHICAGO_CENTER.longitude, CHICAGO_CENTER.latitude],
        zoom: CHICAGO_ZOOM,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        cooperativeGestures: false,
      })
    } catch {
      // WebGL unavailable.
      queueMicrotask(() => setStatus('unsupported'))
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      'top-right'
    )
    map.addControl(
      // The OpenFreeMap style supplies the required attribution text:
      // "OpenFreeMap © OpenMapTiles Data from OpenStreetMap".
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-right'
    )
    map.addControl(
      new maplibregl.ScaleControl({ unit: 'imperial', maxWidth: 100 }),
      'bottom-left'
    )

    map.on('style.load', () => {
      setStatus('ready')
      setStyleVersion((v) => v + 1)
    })
    map.on('error', (event) => {
      // Only treat style/tile failures before first load as fatal.
      if (!map.isStyleLoaded()) {
        // eslint-disable-next-line no-console
        if (import.meta.env.DEV) console.warn('Map error', event.error)
        setStatus('error')
      }
    })

    map.on('click', (event) => {
      const hits = map.getLayer('ct-results-points')
        ? map.queryRenderedFeatures(event.point, {
            layers: CLICKABLE_LAYERS.filter((id) => map.getLayer(id)),
          })
        : []
      if (hits.length) return // handled by the layer click handler
      latest.current.onSelectLocation?.({
        latitude: Number(event.lngLat.lat.toFixed(5)),
        longitude: Number(event.lngLat.lng.toFixed(5)),
      })
    })

    const onEnter = () => (map.getCanvas().style.cursor = 'pointer')
    const onLeave = () => (map.getCanvas().style.cursor = '')
    const openPopup = (
      feature: MapResultFeature,
      clicked?: [number, number]
    ) => {
      const node = document.createElement('div')
      // Keep the popup inside the map: it sits above the point, which is
      // eased to ~80% of the height; taller content scrolls.
      const mapHeight = map.getContainer().clientHeight
      node.style.maxHeight = `${Math.max(160, Math.round(mapHeight * 0.8) - 48)}px`
      node.style.overflowY = 'auto'
      // Detach the old popup first so its close event is not reported.
      const previous = popupRef.current
      popupRef.current = null
      previous?.remove()
      const lngLat: [number, number] =
        feature.geometry.type === 'Point'
          ? feature.geometry.coordinates
          : (clicked ?? feature.geometry.coordinates[0])
      const p = new maplibregl.Popup({
        closeButton: true,
        maxWidth: '320px',
        offset: 12,
        anchor: 'bottom',
        className: 'ct-popup',
      })
        .setLngLat(lngLat)
        .setDOMContent(node)
        .addTo(map)
      p.on('close', () => {
        setPopup((cur) => (cur?.node === node ? null : cur))
        if (popupRef.current === p) {
          popupRef.current = null
          latest.current.onFeatureSelect?.(null)
        }
      })
      popupRef.current = p
      setPopup({ feature, node })
      // Move the point toward the bottom so the popup above it fits.
      map.easeTo({
        center: lngLat,
        offset: [0, Math.round(mapHeight * 0.3)],
        duration: 300,
      })
    }
    openPopupRef.current = openPopup

    const onClick = (event: MapLayerMouseEvent) => {
      const props = event.features?.[0]?.properties
      const id = (props?.target || props?.id) as string | undefined
      const feature = latest.current.features.find((f) => f.id === id)
      if (!feature) return
      openPopup(feature, [event.lngLat.lng, event.lngLat.lat])
      latest.current.onFeatureSelect?.(feature.id)
    }
    for (const layer of CLICKABLE_LAYERS) {
      map.on('mouseenter', layer, onEnter)
      map.on('mouseleave', layer, onLeave)
      map.on('click', layer, onClick)
    }

    const observer = new ResizeObserver(() => map.resize())
    observer.observe(container)

    return () => {
      observer.disconnect()
      popupRef.current?.remove()
      markerRef.current?.remove()
      map.remove()
      mapRef.current = null
      openPopupRef.current = null
    }
    // Map is created once; theme changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- theme: swap base style (layers are re-added on style.load) ----------
  const appliedTheme = useRef(resolvedTheme)
  useEffect(() => {
    const map = mapRef.current
    if (!map || appliedTheme.current === resolvedTheme) return
    appliedTheme.current = resolvedTheme
    map.setStyle(MAP_STYLES[resolvedTheme])
  }, [resolvedTheme])

  // ---- custom sources/layers (after every style load) ----------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    const { styles } = markerStyles(resolvedTheme)
    const blue = resolvedTheme === 'dark' ? '#338ced' : '#257de0'

    if (!map.getSource(SRC_RADIUS)) {
      map.addSource(SRC_RADIUS, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'ct-radius-fill',
        type: 'fill',
        source: SRC_RADIUS,
        paint: { 'fill-color': blue, 'fill-opacity': 0.08 },
      })
      map.addLayer({
        id: 'ct-radius-line',
        type: 'line',
        source: SRC_RADIUS,
        paint: {
          'line-color': blue,
          'line-width': 1.5,
          'line-dasharray': [3, 2],
        },
      })
    }

    if (!map.getSource(SRC_RESULTS)) {
      map.addSource(SRC_RESULTS, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'id',
      })
      const categories = Object.keys(styles) as (keyof typeof styles)[]
      const match = (
        pick: (s: (typeof styles)[keyof typeof styles]) => string | number
      ) =>
        [
          'match',
          ['get', 'category'],
          ...categories.flatMap((c) => [c, pick(styles[c])]),
          pick(styles.unknown),
        ] as unknown as maplibregl.ExpressionSpecification

      // Road lines are drawn only when the API returns real LineString geometry.
      map.addLayer({
        id: 'ct-results-lines',
        type: 'line',
        source: SRC_RESULTS,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['!=', ['get', 'approximate'], true],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': match((s) => (s.hollow ? s.stroke : s.fill)),
          'line-width': 4,
        },
      })
      // Approximate historical extents: thin and dashed, never solid, so they
      // cannot be mistaken for TomTom road geometry.
      map.addLayer({
        id: 'ct-results-approx',
        type: 'line',
        source: SRC_RESULTS,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'approximate'], true],
        ],
        layout: { 'line-cap': 'butt' },
        paint: {
          'line-color': match((s) => (s.hollow ? s.stroke : s.fill)),
          'line-width': 2,
          'line-opacity': 0.75,
          'line-dasharray': [2, 2],
        },
      })
      map.addLayer({
        id: 'ct-results-points',
        type: 'circle',
        source: SRC_RESULTS,
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-color': match((s) => s.fill),
          'circle-stroke-color': match((s) => s.stroke),
          'circle-stroke-width': match((s) => (s.hollow ? 2.5 : 1.5)),
          'circle-radius': [
            'case',
            ['boolean', ['feature-state', 'active'], false],
            ['+', match((s) => s.radius), 3],
            match((s) => s.radius),
          ],
        },
      })
      // Draw higher-signal categories above historical-only points.
      map.setLayoutProperty('ct-results-points', 'circle-sort-key', [
        'match',
        ['get', 'category'],
        'historical',
        0,
        'unknown',
        1,
        'matched-no-speed',
        1,
        2,
      ])
    }
  }, [styleVersion, resolvedTheme])

  // ---- data: radius circle --------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource(SRC_RADIUS) as GeoJSONSource | undefined
    if (!source) return
    source.setData({
      type: 'FeatureCollection',
      features:
        selected && radiusMeters && radiusMeters > 0
          ? [circlePolygon(selected.latitude, selected.longitude, radiusMeters)]
          : [],
    })
  }, [selected, radiusMeters, styleVersion])

  // ---- data: selection marker (DOM marker survives style swaps) ------------
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!selected) {
      markerRef.current?.remove()
      markerRef.current = null
      return
    }
    if (!markerRef.current) {
      const el = document.createElement('div')
      el.className = 'ct-selection-marker'
      el.setAttribute('aria-hidden', 'true')
      markerRef.current = new maplibregl.Marker({
        element: el,
        anchor: 'center',
      })
    }
    markerRef.current
      .setLngLat([selected.longitude, selected.latitude])
      .addTo(map)
  }, [selected, status])

  // ---- data: result features -----------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource(SRC_RESULTS) as GeoJSONSource | undefined
    if (!source) return
    source.setData({
      type: 'FeatureCollection',
      features: features.map((f) => ({
        type: 'Feature',
        id: f.id,
        properties: {
          id: f.id,
          category: f.category,
          approximate: f.approximate === true,
          target: f.targetId ?? '',
        },
        geometry: f.geometry,
      })),
    })
    popupRef.current?.remove()
  }, [features, styleVersion])

  // Highlight the feature whose popup is open.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !popup || !map.getSource(SRC_RESULTS)) return
    const target = { source: SRC_RESULTS, id: popup.feature.id }
    map.setFeatureState(target, { active: true })
    return () => {
      // The map may already be removed (unmount cleans up the map first).
      if (mapRef.current === map && map.getSource(SRC_RESULTS))
        map.setFeatureState(target, { active: false })
    }
  }, [popup])

  // ---- fit to the submitted search area ------------------------------------
  const lastFit = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const map = mapRef.current
    if (!map || status !== 'ready' || !fitKey || lastFit.current === fitKey)
      return
    if (!selected || !radiusMeters) return
    lastFit.current = fitKey
    map.fitBounds(
      circleBounds(selected.latitude, selected.longitude, radiusMeters),
      {
        padding: 32,
        maxZoom: 15,
        duration: 600,
      }
    )
  }, [fitKey, status, selected, radiusMeters])

  // ---- external selection (table row / chart bar -> map) -------------------
  useEffect(() => {
    if (status !== 'ready' || !activeFeatureId) return
    if (popup?.feature.id === activeFeatureId) return
    const feature = features.find((f) => f.id === activeFeatureId)
    if (feature) openPopupRef.current?.(feature)
  }, [activeFeatureId, features, status, popup])

  // ---- fit to all features (queries without a search circle) ---------------
  const lastFeatureFit = useRef<string | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || status !== 'ready' || !fitFeaturesKey) return
    if (lastFeatureFit.current === fitFeaturesKey) return
    const bounds = featureBounds(features)
    if (!bounds) return
    lastFeatureFit.current = fitFeaturesKey
    map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 600 })
  }, [fitFeaturesKey, features, status])

  // ---- centre on a focus point (no radius) ----------------------------------
  const focusKey = focusPoint
    ? `${focusPoint.latitude},${focusPoint.longitude}`
    : null
  const lastFocus = useRef<string | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || status !== 'ready' || !focusPoint || !focusKey) return
    if (lastFocus.current === focusKey) return
    lastFocus.current = focusKey
    map.easeTo({
      center: [focusPoint.longitude, focusPoint.latitude],
      zoom: 14,
      duration: 600,
    })
  }, [focusKey, focusPoint, status])

  const retry = () => {
    const map = mapRef.current
    if (!map) return
    setStatus('loading')
    map.setStyle(MAP_STYLES[resolvedTheme])
  }

  if (status === 'unsupported') {
    // Compact notice instead of an empty full-height map box.
    return (
      <div
        role='status'
        className='flex items-start gap-3 rounded-lg border bg-muted/40 px-4 py-3 text-sm'
      >
        <MapPinOff className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
        <div>
          <p className='font-medium'>Interactive map unavailable</p>
          <p className='text-muted-foreground'>
            This browser does not provide WebGL. Enter coordinates in the form;
            every result is also listed in the tables below.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'relative h-[380px] w-full overflow-hidden rounded-lg border bg-muted sm:h-[460px] lg:h-[540px]',
        className
      )}
    >
      <div
        ref={containerRef}
        className='h-full w-full'
        role='region'
        aria-label={label}
      />

      {status === 'loading' && (
        <MapOverlay>
          <Loader2 className='size-4 animate-spin' /> Loading map…
        </MapOverlay>
      )}
      {status === 'error' && (
        <MapOverlay>
          <div className='flex flex-col items-center gap-2 text-center'>
            <MapPinOff className='size-5' />
            <span>Map tiles could not be loaded.</span>
            <Button size='sm' variant='outline' onClick={retry}>
              <RotateCw /> Retry
            </Button>
          </div>
        </MapOverlay>
      )}
      {status === 'ready' && (onSelectLocation || overlayNote) && (
        <div className='pointer-events-none absolute start-2 top-2 z-[1] flex max-w-[calc(100%-4rem)] flex-col gap-1'>
          {onSelectLocation && (
            <p className='w-fit rounded-md border bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur'>
              Drag to pan · scroll, pinch or +/− to zoom · click or tap to
              choose a location
            </p>
          )}
          {overlayNote && (
            <div className='w-fit rounded-md border bg-background/90 px-2 py-1 text-xs shadow-sm backdrop-blur'>
              {overlayNote}
            </div>
          )}
        </div>
      )}

      {popup &&
        renderPopup &&
        createPortal(renderPopup(popup.feature), popup.node)}
    </div>
  )
}

function MapOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className='absolute inset-0 flex items-center justify-center'>
      <div
        role='status'
        className='flex items-center gap-2 rounded-md border bg-background/95 px-3 py-2 text-sm shadow-sm'
      >
        {children}
      </div>
    </div>
  )
}
