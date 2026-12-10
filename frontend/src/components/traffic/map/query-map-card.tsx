import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { isWebGLAvailable } from './map-data'
import { type LegendMode, MapLegend } from './map-legend'

export function QueryMapCard({
  title = 'Traffic map',
  legend,
  probes = false,
  extents = false,
  toolbar,
  aside,
  footer,
  children,
}: {
  title?: string
  legend: LegendMode
  /** Show the observation-point legend item. */
  probes?: boolean
  /** Show the approximate-historical-segment legend item. */
  extents?: boolean
  /** Small controls shown above the map (e.g. layer toggles). */
  toolbar?: React.ReactNode
  /** Optional side panel (e.g. query controls) shown beside the map on wide screens. */
  aside?: React.ReactNode
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  // Without WebGL the map is a compact notice, so map-only controls go too.
  const mapAvailable = isWebGLAvailable()
  return (
    <Card className='gap-4'>
      <CardHeader className='flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between'>
        <div className='shrink-0'>
          <p className='text-xs font-medium tracking-wide text-muted-foreground uppercase'>
            Spatial view
          </p>
          <CardTitle className='text-lg'>{title}</CardTitle>
        </div>
        {mapAvailable && (
          <MapLegend mode={legend} probes={probes} extents={extents} />
        )}
      </CardHeader>
      <CardContent className='flex flex-col gap-3'>
        {mapAvailable && toolbar}
        {aside ? (
          <div className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]'>
            <div className='min-w-0'>{children}</div>
            <div className='min-w-0'>{aside}</div>
          </div>
        ) : (
          children
        )}
        {footer}
      </CardContent>
    </Card>
  )
}
