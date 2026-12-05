import { createFileRoute } from '@tanstack/react-router'
import { parseBusySearch } from '@/lib/search-params'
import { BusySegments } from '@/features/busy-segments'

export const Route = createFileRoute('/_app/busy-segments')({
  validateSearch: parseBusySearch,
  component: BusySegments,
})
