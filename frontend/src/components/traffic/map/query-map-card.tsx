import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { type LegendMode, MapLegend } from './map-legend'

export function QueryMapCard({
  title = 'Traffic map',
  legend,
  aside,
  footer,
  children,
}: {
  title?: string
  legend: LegendMode
  /** Optional side panel (e.g. query controls) shown beside the map on wide screens. */
  aside?: React.ReactNode
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card className='gap-4'>
      <CardHeader className='flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between'>
        <div>
          <p className='text-xs font-medium tracking-wide text-muted-foreground uppercase'>
            Spatial view
          </p>
          <CardTitle className='text-lg'>{title}</CardTitle>
        </div>
        <MapLegend mode={legend} />
      </CardHeader>
      <CardContent className='flex flex-col gap-3'>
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
