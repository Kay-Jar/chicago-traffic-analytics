import { useEffect, useRef, useState } from 'react'
import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { cn } from '@/lib/utils'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTablePagination } from '@/components/data-table'

type TrafficTableProps<T> = {
  data: T[]
  columns: ColumnDef<T, unknown>[]
  caption?: string
  initialSorting?: SortingState
  /** Page size; tables with <= pageSize rows render without pagination. */
  pageSize?: number
  getRowId?: (row: T, index: number) => string
  /**
   * Row to highlight (by getRowId), e.g. the segment selected on the map.
   * The table jumps to its page and scrolls it into view.
   */
  activeRowId?: string | null
}

export function TrafficTable<T>({
  data,
  columns,
  caption,
  initialSorting = [],
  pageSize = 25,
  getRowId,
  activeRowId,
}: TrafficTableProps<T>) {
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  const [sorting, setSorting] = useState<SortingState>(initialSorting)
  const paginate = data.length > pageSize

  // TanStack Table's hook returns non-memoizable functions by design.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: paginate ? getPaginationRowModel() : undefined,
    initialState: { pagination: { pageSize } },
    // Missing values always sort last, whichever direction is chosen.
    defaultColumn: { sortUndefined: 'last' },
    getRowId,
  })

  // Show the selected row: switch to its page, then scroll it into view.
  useEffect(() => {
    if (!activeRowId) return
    const sorted = table.getSortedRowModel().rows
    const index = sorted.findIndex((row) => row.id === activeRowId)
    if (index < 0) return
    if (paginate) {
      const page = Math.floor(index / table.getState().pagination.pageSize)
      if (page !== table.getState().pagination.pageIndex)
        table.setPageIndex(page)
    }
    requestAnimationFrame(() => {
      bodyRef.current
        ?.querySelector(`[data-row-id="${CSS.escape(activeRowId)}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }, [activeRowId, paginate, table])

  return (
    <div className='flex flex-col gap-4'>
      <div className='overflow-hidden rounded-md border'>
        <Table>
          {caption && (
            <TableCaption className='sr-only'>{caption}</TableCaption>
          )}
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={cn(
                      header.column.columnDef.meta?.className,
                      header.column.columnDef.meta?.thClassName
                    )}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody ref={bodyRef}>
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                data-row-id={row.id}
                data-state={row.id === activeRowId ? 'selected' : undefined}
                aria-current={row.id === activeRowId ? 'true' : undefined}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      cell.column.columnDef.meta?.className,
                      cell.column.columnDef.meta?.tdClassName
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {paginate && <DataTablePagination table={table} />}
    </div>
  )
}
