/**
 * Canonical query names and numbering, shared by the sidebar, overview cards,
 * map workspace tabs and page headings so they never drift apart.
 */
export const QUERY_NAMES = {
  q1: { id: 'Q1', name: 'Nearby traffic', short: 'Nearby', path: '/nearby' },
  q2: { id: 'Q2', name: 'Segment trends', short: 'Trends', path: '/trends' },
  q3: {
    id: 'Q3',
    name: 'Busiest segments',
    short: 'Busiest',
    path: '/busy-segments',
  },
  q4: {
    id: 'Q4',
    name: 'Volume changes',
    short: 'Changes',
    path: '/volume-changes',
  },
  q5: {
    id: 'Q5',
    name: 'Directional comparison',
    short: 'Directions',
    path: '/directional',
  },
  q6: {
    id: 'Q6',
    name: 'Weather & slowdowns',
    short: 'Slowdowns',
    path: '/weather',
  },
} as const

export type QueryKey = keyof typeof QUERY_NAMES

/** "Q1 · Nearby traffic" */
export function queryLabel(key: QueryKey): string {
  const q = QUERY_NAMES[key]
  return `${q.id} · ${q.name}`
}
