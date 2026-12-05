/**
 * Shared HTTP client for the Chicago Traffic Analytics API.
 *
 * Base URL resolution (VITE_API_BASE_URL):
 *  - unset or empty  -> same-origin relative requests (`/api/...`). This is the
 *    recommended setup: the Vite dev server proxies `/api` locally, and Firebase
 *    Hosting rewrites `/api/**` to Cloud Run in production. Same-origin requests
 *    avoid CORS, which the Flask backend does not currently configure.
 *  - absolute URL    -> requests go directly to that origin. This only works
 *    once the backend allows public access AND sends CORS headers.
 *
 * This client never attaches credentials or identity tokens.
 */

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim()

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')

export type ApiErrorKind = 'network' | 'auth' | 'http' | 'parse'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null

  constructor(kind: ApiErrorKind, message: string, status: number | null) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

export type QueryParams = Record<string, string | number | undefined>

function buildApiUrl(path: string, params: QueryParams = {}): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return `${API_BASE_URL}${path}${query ? `?${query}` : ''}`
}

function extractBackendMessage(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body)
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>
      for (const key of ['ERROR', 'error', 'message']) {
        const value = record[key]
        if (typeof value === 'string' && value.trim()) return value
      }
    }
  } catch {
    // Non-JSON body (e.g. a Google front-end HTML error page).
  }
  return null
}

async function apiRequest<T>(
  path: string,
  params: QueryParams,
  signal?: AbortSignal,
  payload?: unknown
): Promise<T> {
  const url = buildApiUrl(path, params)

  let response: Response
  try {
    response = await fetch(url, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: {
        Accept: 'application/json',
        ...(payload === undefined
          ? {}
          : { 'Content-Type': 'application/json' }),
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      credentials: 'omit',
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(
      'network',
      'Could not reach the traffic API. The request may have been blocked by CORS, the network, or an unavailable backend.',
      null
    )
  }

  const body = await response.text()

  if (!response.ok) {
    const backendMessage = extractBackendMessage(body)
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(
        'auth',
        backendMessage ??
          'The traffic API rejected this request. The backend currently requires Google authentication; public access or a hosting proxy must be configured before this public site can load data.',
        response.status
      )
    }
    throw new ApiError(
      'http',
      backendMessage ?? `The traffic API returned HTTP ${response.status}.`,
      response.status
    )
  }

  try {
    return JSON.parse(body) as T
  } catch {
    throw new ApiError(
      'parse',
      'The traffic API returned a response that is not valid JSON.',
      response.status
    )
  }
}

export function apiGet<T>(
  path: string,
  params: QueryParams,
  signal?: AbortSignal
): Promise<T> {
  return apiRequest<T>(path, params, signal)
}

export function apiPost<T>(path: string, payload: unknown): Promise<T> {
  return apiRequest<T>(path, {}, undefined, payload)
}
