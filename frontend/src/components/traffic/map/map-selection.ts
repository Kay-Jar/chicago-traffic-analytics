import { createContext, useContext, useMemo, useState } from 'react'

/**
 * Shared selection between a query's map and its results (table rows, chart
 * bars). Feature ids are "<prefix>-<segmentID>", e.g. "busy--44182".
 */
export type MapSelection = {
  activeId: string | null
  select: (id: string | null) => void
  /** Feature ids that exist on the map (rows without coordinates are absent). */
  locatable: ReadonlySet<string>
}

export const MapSelectionContext = createContext<MapSelection | null>(null)

export function useMapSelection(): MapSelection | null {
  return useContext(MapSelectionContext)
}

/** Table row id (segment ID) of the active feature for a given prefix. */
export function activeRowFor(
  selection: MapSelection | null,
  prefix: string
): string | null {
  const id = selection?.activeId
  return id && id.startsWith(`${prefix}-`) ? id.slice(prefix.length + 1) : null
}

/** Selection state for one page; clears when the feature set changes. */
export function useSelectionState(
  features: readonly { id: string; approximate?: boolean }[]
): MapSelection {
  const [state, setState] = useState<{
    features: readonly { id: string }[]
    id: string | null
  }>({ features, id: null })
  // A new result set invalidates the previous selection.
  const activeId = state.features === features ? state.id : null
  const locatable = useMemo(
    () => new Set(features.filter((f) => !f.approximate).map((f) => f.id)),
    [features]
  )
  return useMemo(
    () => ({
      activeId,
      locatable,
      select: (id: string | null) => setState({ features, id }),
    }),
    [activeId, locatable, features]
  )
}
