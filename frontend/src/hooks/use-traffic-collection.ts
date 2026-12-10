import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiPost } from '@/lib/api/client'
import { type CollectionResponse } from '@/lib/api/types'

/** Only call run from an explicit form submission, never from a query function. */
export function useTrafficCollection() {
  const client = useQueryClient()
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const run = async (
    point: { latitude: number; longitude: number },
    showResults: () => void | Promise<unknown>
  ) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setMessage('Checking for a fresh TomTom observation…')
    try {
      try {
        const result = await apiPost<CollectionResponse>('/api/traffic', point)
        setMessage(
          result.cached
            ? 'Reused a recent stored TomTom observation.'
            : 'Saved a new TomTom observation.'
        )
      } catch (error) {
        setMessage(
          `Could not collect new traffic: ${error instanceof Error ? error.message : 'Unknown error'}. Showing stored query results instead.`
        )
      }
      await showResults()
      await Promise.all([
        client.invalidateQueries({ queryKey: ['traffic-nearby'] }),
        client.invalidateQueries({ queryKey: ['weather-conditions'] }),
      ])
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  return { run, busy, message }
}
