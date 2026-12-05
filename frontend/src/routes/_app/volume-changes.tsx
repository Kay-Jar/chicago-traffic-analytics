import { createFileRoute } from '@tanstack/react-router'
import { parseVolumeChangesSearch } from '@/lib/search-params'
import { VolumeChanges } from '@/features/volume-changes'

export const Route = createFileRoute('/_app/volume-changes')({
  validateSearch: parseVolumeChangesSearch,
  component: VolumeChanges,
})
