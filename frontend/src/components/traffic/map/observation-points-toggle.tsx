import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

/**
 * Optional layer of stored TomTom observation coordinates, off by default to
 * keep the map readable. Disabled when the response has no such points.
 */
export function ObservationPointsToggle({
  id,
  checked,
  onCheckedChange,
  count,
}: {
  id: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  count: number
}) {
  return (
    <div className='flex flex-wrap items-center gap-2 text-sm'>
      <Switch
        id={id}
        checked={checked && count > 0}
        onCheckedChange={onCheckedChange}
        disabled={count === 0}
        aria-describedby={`${id}-hint`}
      />
      <Label htmlFor={id}>Show observation points</Label>
      <span id={`${id}-hint`} className='text-xs text-muted-foreground'>
        {count > 0
          ? `${count} stored TomTom request coordinate${count === 1 ? '' : 's'}, drawn apart from road lines`
          : 'Run a query that returns TomTom road lines to enable'}
      </span>
    </div>
  )
}

/**
 * Dashed straight lines between historical segments' reported start and end
 * points. Labelled as approximate: they are not the road's actual path.
 */
export function SegmentExtentsToggle({
  id,
  checked,
  onCheckedChange,
  available,
}: {
  id: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  available: boolean
}) {
  return (
    <div className='flex flex-wrap items-center gap-2 text-sm'>
      <Switch
        id={id}
        checked={checked && available}
        onCheckedChange={onCheckedChange}
        disabled={!available}
        aria-describedby={`${id}-hint`}
      />
      <Label htmlFor={id}>Show approximate segment lines</Label>
      <span id={`${id}-hint`} className='text-xs text-muted-foreground'>
        {available
          ? 'Straight start–end lines from the historical dataset, not road paths'
          : 'Not provided by this API version (needs segment start/end points)'}
      </span>
    </div>
  )
}
