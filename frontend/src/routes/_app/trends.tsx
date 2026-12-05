import { createFileRoute } from '@tanstack/react-router'
import { parseTrendsSearch } from '@/lib/search-params'
import { HistoricalTrends } from '@/features/trends'

export const Route = createFileRoute('/_app/trends')({
  validateSearch: parseTrendsSearch,
  component: HistoricalTrends,
})
