import { History, Play } from 'lucide-react'
import { PRESET_LOCATIONS } from '@/lib/defaults'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type FieldProps = Omit<React.ComponentProps<typeof Input>, 'id'> & {
  id: string
  label: string
  hint?: string
  error?: string
}

export function Field({ id, label, hint, error, ...props }: FieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className='flex flex-col gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className='text-xs text-destructive'>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className='text-xs text-muted-foreground'>
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function QueryForm({
  onSubmit,
  children,
  submitLabel = 'Run query',
  busy,
  footer,
  layout = 'wide',
  bare = false,
}: {
  onSubmit: () => void
  children: React.ReactNode
  submitLabel?: string
  busy?: boolean
  footer?: React.ReactNode
  /** 'narrow' uses at most two columns, for side panels. */
  layout?: 'wide' | 'narrow'
  /** Render without the surrounding card. */
  bare?: boolean
}) {
  const form = (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const element = event.currentTarget
        onSubmit()
        // After React renders the new errors, move focus to the first
        // invalid field so keyboard and screen-reader users land on it.
        requestAnimationFrame(() => {
          element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
        })
      }}
      className='flex flex-col gap-4'
    >
      <div
        className={
          layout === 'wide'
            ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4'
            : 'grid gap-3 sm:grid-cols-2'
        }
      >
        {children}
      </div>
      <div className='flex flex-wrap items-center gap-3'>
        <Button type='submit' disabled={busy}>
          <Play />
          {busy ? 'Running…' : submitLabel}
        </Button>
        {footer}
      </div>
    </form>
  )
  if (bare) return form
  return (
    <Card>
      <CardContent>{form}</CardContent>
    </Card>
  )
}

export function PresetLocationSelect({
  onSelect,
}: {
  onSelect: (latitude: number, longitude: number) => void
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <Label htmlFor='preset-location'>Preset location</Label>
      <Select
        onValueChange={(name) => {
          const preset = PRESET_LOCATIONS.find((p) => p.name === name)
          if (preset) onSelect(preset.latitude, preset.longitude)
        }}
      >
        <SelectTrigger id='preset-location' className='w-full'>
          <SelectValue placeholder='Choose a location…' />
        </SelectTrigger>
        <SelectContent>
          {PRESET_LOCATIONS.map((p) => (
            <SelectItem key={p.name} value={p.name}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className='text-xs text-muted-foreground'>Fills latitude/longitude.</p>
    </div>
  )
}

/**
 * Shown when the latest submission failed validation while results from an
 * earlier, successful run are still displayed below.
 */
export function StaleResultsNotice({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <Alert role='status'>
      <History />
      <AlertTitle>Showing results from the last successful query</AlertTitle>
      <AlertDescription>
        Your latest changes were not run because some fields are invalid. Fix
        the highlighted fields and select Run query to update the results.
      </AlertDescription>
    </Alert>
  )
}
