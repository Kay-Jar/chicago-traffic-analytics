import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiPost, ApiError } from './client'

afterEach(() => vi.unstubAllGlobals())

describe('explicit traffic collection requests', () => {
  it('posts numeric coordinates to the backend without credentials', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ cached: false, observation: { _id: 'saved' } })
        )
      )
    vi.stubGlobal('fetch', fetch)
    const body = { latitude: 41.96, longitude: -87.7 }
    await expect(apiPost('/api/traffic', body)).resolves.toMatchObject({
      cached: false,
    })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      '/api/traffic',
      expect.objectContaining({
        method: 'POST',
        credentials: 'omit',
        body: JSON.stringify(body),
      })
    )
  })
  it('does not automatically retry a collection failure', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ ERROR: 'Traffic provider unavailable!' }),
          { status: 502 }
        )
      )
    vi.stubGlobal('fetch', fetch)
    await expect(apiPost('/api/traffic', {})).rejects.toThrow(
      'Traffic provider unavailable!'
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('reports invalid response bodies instead of reporting collection success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>not JSON</html>'))
    )
    await expect(apiPost('/api/traffic', {})).rejects.toBeInstanceOf(ApiError)
  })
})
