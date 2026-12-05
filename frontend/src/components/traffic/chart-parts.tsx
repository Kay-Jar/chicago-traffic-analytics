import { MISSING } from '@/lib/format'

type TooltipRow = { label: string; value: string; color?: string }

/**
 * Tooltip body: value leads (strong), label follows (muted), keyed by a short
 * line in the series color. Content is rendered as React text (escaped).
 */
export function ChartTooltipBox({
  title,
  rows,
}: {
  title: string
  rows: TooltipRow[]
}) {
  return (
    <div className='min-w-40 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md'>
      <p className='mb-1 font-medium'>{title}</p>
      <ul className='flex flex-col gap-1'>
        {rows.map((row) => (
          <li key={row.label} className='flex items-center gap-2'>
            {row.color && (
              <span
                aria-hidden
                className='inline-block h-0.5 w-3 rounded'
                style={{ background: row.color }}
              />
            )}
            <span className='font-semibold tabular-nums'>
              {row.value || MISSING}
            </span>
            <span className='text-muted-foreground'>{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ChartFrame({
  label,
  children,
  height = 320,
}: {
  label: string
  children: React.ReactNode
  height?: number
}) {
  return (
    <figure aria-label={label} className='w-full' style={{ height }}>
      {children}
    </figure>
  )
}

export function LegendKey({
  items,
}: {
  items: { label: string; color: string; shape?: 'rect' | 'line' }[]
}) {
  return (
    <ul className='flex flex-wrap gap-4 text-xs text-muted-foreground'>
      {items.map((item) => (
        <li key={item.label} className='flex items-center gap-1.5'>
          <span
            aria-hidden
            className={
              item.shape === 'line'
                ? 'inline-block h-0.5 w-4 rounded'
                : 'inline-block size-3 rounded-sm'
            }
            style={{ background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  )
}
