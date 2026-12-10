import { Link } from '@tanstack/react-router'
import { Compass, Info, LineChart, MapPin } from 'lucide-react'
import { type SegmentAssociation } from '@/lib/api/types'
import { MISSING, formatMeters, isoOrNull } from '@/lib/format'
import {
  type DateRange,
  directionalLinkSearch,
  trendsLinkSearch,
} from '@/lib/links'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useMapSelection } from './map/map-selection'

/** Renders a formatted value, styling the missing-value placeholder. */
export function Val({ children, title }: { children: string; title?: string }) {
  if (children === MISSING) {
    return (
      <span className='text-muted-foreground' title='Not reported by the API'>
        {MISSING}
        <span className='sr-only'>not reported</span>
      </span>
    )
  }
  return <span title={title}>{children}</span>
}

/** Formatted timestamp that keeps the raw ISO value in the tooltip. */
export function TimeVal({
  value,
  format,
}: {
  value: unknown
  format: (value: unknown) => string
}) {
  return (
    <Val title={isoOrNull(value) ? `UTC: ${isoOrNull(value)}` : undefined}>
      {format(value)}
    </Val>
  )
}

export function SegmentLabel({
  roadname,
  direction,
  fromSegment,
  toSegment,
}: {
  roadname?: string | null
  direction?: string | null
  fromSegment?: string | null
  toSegment?: string | null
}) {
  const hasRange = Boolean(fromSegment || toSegment)
  return (
    <div className='flex min-w-40 flex-col'>
      <span className='font-medium'>
        {roadname || <Val>{MISSING}</Val>}
        {direction && (
          <Badge variant='outline' className='ms-2 align-middle'>
            {direction}
          </Badge>
        )}
      </span>
      {hasRange && (
        <span className='text-xs text-muted-foreground'>
          {fromSegment || '?'} → {toSegment || '?'}
        </span>
      )}
    </div>
  )
}

export function AssociationCell({
  association,
  matchMethod,
}: {
  association: SegmentAssociation | null
  matchMethod?: string | null
}) {
  if (!association) {
    return (
      <span className='text-xs text-muted-foreground'>
        No traffic association
      </span>
    )
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant='outline' size='sm' className='h-7 gap-1 text-xs'>
          <Info className='size-3.5' />
          Approximate
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-72 text-sm'>
        <p className='mb-2 font-medium'>Approximate road association</p>
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
          <dt className='text-muted-foreground'>Relation</dt>
          <dd>{association.relation ?? MISSING}</dd>
          <dt className='text-muted-foreground'>Match method</dt>
          <dd>{matchMethod ?? MISSING}</dd>
          <dt className='text-muted-foreground'>Distance from probe</dt>
          <dd>{formatMeters(association.distanceFromRequestMeters)}</dd>
          <dt className='text-muted-foreground'>Max geometry gap</dt>
          <dd>{formatMeters(association.maxDistanceMeters)}</dd>
          <dt className='text-muted-foreground'>Segment</dt>
          <dd>{association.segmentID}</dd>
        </dl>
        <p className='mt-2 text-xs text-muted-foreground'>
          Stored TomTom speeds are matched to historical segments by geometry.
          Several segments may share one observation.
        </p>
      </PopoverContent>
    </Popover>
  )
}

/** Links that carry a segment or road into the Q2 / Q5 pages. */
/**
 * Links that carry a segment or road into the Q2 / Q5 pages. Pass the
 * caller's date range and the segment midpoint when the response has them.
 */
export function SegmentActions({
  segmentID,
  roadname,
  direction,
  coordinates,
  range,
}: {
  segmentID: number
  roadname?: string | null
  direction?: string | null
  coordinates?: unknown
  range?: DateRange
}) {
  return (
    <div className='flex gap-1'>
      <Button asChild variant='ghost' size='sm' className='h-7 px-2 text-xs'>
        <Link
          to='/trends'
          search={trendsLinkSearch({
            segmentID,
            range,
            coordinates,
            roadname,
            direction,
          })}
          aria-label={`Trends for segment ${segmentID}`}
        >
          <LineChart className='size-3.5' />
          Trends
        </Link>
      </Button>
      {roadname && (
        <Button asChild variant='ghost' size='sm' className='h-7 px-2 text-xs'>
          <Link
            to='/directional'
            search={directionalLinkSearch(roadname, range)}
            aria-label={`Directions: compare both directions of ${roadname}`}
          >
            <Compass className='size-3.5' />
            Directions
          </Link>
        </Button>
      )}
    </div>
  )
}

export function StatTile({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: React.ReactNode
}) {
  return (
    <Card className='gap-2 py-4'>
      <CardHeader className='px-4'>
        <CardTitle className='text-sm font-medium text-muted-foreground'>
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className='px-4'>
        <div className='text-2xl font-bold tabular-nums'>
          <Val>{value}</Val>
        </div>
        {hint && <p className='mt-1 text-xs text-muted-foreground'>{hint}</p>}
      </CardContent>
    </Card>
  )
}

export function Disclaimer({ children }: { children: React.ReactNode }) {
  return (
    <Alert>
      <Info />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

export function SectionCard({
  title,
  description,
  children,
}: {
  title: string
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && (
          <p className='text-sm text-muted-foreground'>{description}</p>
        )}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** Selects a result's map feature (highlight, centre, popup). */
export function LocateButton({
  label,
  onLocate,
  active,
}: {
  label: string
  onLocate: () => void
  active?: boolean
}) {
  return (
    <Button
      variant={active ? 'secondary' : 'ghost'}
      size='sm'
      className='h-7 px-2 text-xs'
      onClick={onLocate}
      aria-pressed={active}
      aria-label={`Map: show ${label}`}
    >
      <MapPin className='size-3.5' />
      Map
    </Button>
  )
}

/**
 * "Map" button for a result row; renders nothing when the row has no map
 * feature (e.g. the API returned no coordinates for it).
 */
export function LocateCell({
  featureId,
  label,
}: {
  featureId: string
  label: string
}) {
  const selection = useMapSelection()
  if (!selection?.locatable.has(featureId)) return null
  return (
    <LocateButton
      label={label}
      active={selection.activeId === featureId}
      onLocate={() => selection.select(featureId)}
    />
  )
}
