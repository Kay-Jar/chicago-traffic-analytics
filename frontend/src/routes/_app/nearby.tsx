import { createFileRoute } from '@tanstack/react-router'
import { parseNearbySearch } from '@/lib/search-params'
import { NearbyTraffic } from '@/features/nearby'

export const Route = createFileRoute('/_app/nearby')({
  validateSearch: parseNearbySearch,
  component: NearbyTraffic,
})
