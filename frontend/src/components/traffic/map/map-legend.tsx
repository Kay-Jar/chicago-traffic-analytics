import { useTheme } from '@/context/theme-provider'
import {
  LIVE_LABELS,
  type MarkerCategory,
  SLOWDOWN_LABELS,
  markerStyles,
} from './map-data'

function Swatch({ category }: { category: MarkerCategory }) {
  const { resolvedTheme } = useTheme()
  const s = markerStyles(resolvedTheme).styles[category]
  return (
    <span
      aria-hidden
      className='inline-block size-3 shrink-0 rounded-full'
      style={{
        background: s.fill,
        border: `${s.hollow ? 2 : 1}px solid ${s.stroke}`,
      }}
    />
  )
}

function Item({
  category,
  label,
}: {
  category: MarkerCategory
  label: string
}) {
  return (
    <li className='flex items-center gap-1.5'>
      <Swatch category={category} />
      {label}
    </li>
  )
}

function SearchAreaItems() {
  return (
    <>
      <li className='flex items-center gap-1.5'>
        <span
          aria-hidden
          className='ct-selection-marker ct-selection-marker--legend'
        />
        Selected location
      </li>
      <li className='flex items-center gap-1.5'>
        <span
          aria-hidden
          className='inline-block size-3 rounded-full border border-dashed border-[var(--viz-series)] bg-[var(--viz-series)]/10'
        />
        Search radius
      </li>
    </>
  )
}

export type LegendMode = 'nearby' | 'weather' | 'area'

export function MapLegend({ mode }: { mode: LegendMode }) {
  return (
    <ul
      className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'
      aria-label='Map legend'
    >
      {mode === 'nearby' &&
        (['live', 'matched-no-speed', 'historical'] as const).map((c) => (
          <Item key={c} category={c} label={LIVE_LABELS[c]} />
        ))}
      {mode === 'weather' &&
        (['free', 'slow', 'heavy', 'unknown'] as const).map((c) => (
          <Item key={c} category={c} label={SLOWDOWN_LABELS[c]} />
        ))}
      {mode === 'nearby' && (
        <Item category='unknown' label='TomTom speed unknown' />
      )}
      <SearchAreaItems />
    </ul>
  )
}

export function SlowdownClassNote() {
  return (
    <p className='text-xs text-muted-foreground'>
      Colours use our own classification of slowdown = (1 − recorded ÷ free-flow
      speed) × 100. Below 10% is free flow, 10–30% slow, 30% or more heavy;
      negative values (faster than free-flow) count as free flow. A missing
      speed is shown as unknown, never as zero.
    </p>
  )
}

export function CoverageNote() {
  return (
    <p className='text-xs text-muted-foreground'>
      Recorded speeds exist only near previously sampled locations, including
      scheduled monitoring points and past user searches. Check observation
      timestamps for data age. Areas without markers are not evidence of
      free-flowing traffic. Grey points show historical
      segment midpoints; TomTom lines show returned road geometry independently
      of historical matching. Observations may include the API’s 1 km matching
      buffer beyond the search radius.
    </p>
  )
}
