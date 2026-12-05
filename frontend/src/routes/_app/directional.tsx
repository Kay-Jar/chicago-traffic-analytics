import { createFileRoute } from '@tanstack/react-router'
import { parseDirectionalSearch } from '@/lib/search-params'
import { DirectionalComparison } from '@/features/directional'

export const Route = createFileRoute('/_app/directional')({
  validateSearch: parseDirectionalSearch,
  component: DirectionalComparison,
})
