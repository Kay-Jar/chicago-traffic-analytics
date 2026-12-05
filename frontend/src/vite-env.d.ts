/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Origin of the traffic API, e.g. https://example.run.app.
   * Leave empty to call same-origin `/api/...` (Vite dev proxy locally,
   * Firebase Hosting rewrite in production).
   */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
