# Chicago Traffic Analytics — Frontend

A public, read-only web app for the Chicago Traffic Analytics API. It shows
historical City of Chicago traffic counts next to live TomTom speeds and
National Weather Service observations. It has no login and no accounts.

Built with React 19, Vite, TanStack Router/Query/Table, shadcn/ui and
Recharts. It was adapted from the
[shadcn-admin](https://github.com/satnaing/shadcn-admin) template. The demo
pages, auth screens and Clerk integration were removed.

## Pages and endpoints

| Route             | Query | Endpoint (GET)                        | Parameters                                                     |
| ----------------- | ----- | ------------------------------------- | -------------------------------------------------------------- |
| `/nearby`         | Q1    | `/api/traffic-nearby`                 | `latitude`, `longitude`, `radiusMiles`                         |
| `/trends`         | Q2    | `/api/traffic/historical-trends`      | `segmentID`, `startDate`, `endDate`                            |
| `/busy-segments`  | Q3    | `/api/traffic-busy-segments`          | `latitude`, `longitude`, `radiusMiles`, `startDate`, `endDate` |
| `/volume-changes` | Q4    | `/api/traffic/volume-changes`         | `start1`, `end1`, `start2`, `end2`, `limit`                    |
| `/directional`    | Q5    | `/api/traffic/directional-comparison` | `roadName`, `startDate`, `endDate`                             |
| `/weather`        | Q6    | `/api/traffic/weather-conditions`     | `latitude`, `longitude`, `radiusMeters`, `limit`               |

- Query parameters live in the page URL, so you can share or bookmark any
  result. A query runs only when its parameters are in the URL, either after
  you submit the form or when you follow a link.
- The **Trends** button on a Q1, Q3, Q4 or Q6 row opens Q2 for that segment.
  The **Directions** button opens Q5 for that road.
- Segment IDs can be negative. Road names are stored without suffixes, for
  example `WESTERN` or `ASHLAND`.

### Data conventions

- **Historical volume:** the source's reported average vehicles/day. It is not
  a live count.
- **Speeds:** mph. **Slowdown:** `(1 − current ÷ free-flow) × 100`.
- **Date ranges:** every historical end date is **exclusive**. The available
  data covers 2026‑09‑23 to 2026‑10‑28, so the full range is
  `startDate=2026-09-23&endDate=2026-10-29`. These are the demo defaults.
- **Missing values:** shown as `—`. They are never shown as zero.
- **Dates:** the backend sends Extended JSON (`{"$date": ...}`). The parser is
  in `src/lib/api/ejson.ts`. Live timestamps are shown in Chicago time.
  Historical dates are UTC calendar days. Hover over a timestamp to see the
  raw UTC value.
- **Associations:** a live observation is linked to a historical segment by
  approximate geometry. The **Approximate** popover in each table shows the
  association details.

## Code layout

```
src/lib/api/client.ts      shared fetch client (VITE_API_BASE_URL, error mapping)
src/lib/api/endpoints.ts   one TanStack Query factory per endpoint
src/lib/api/types.ts       response types
src/lib/api/ejson.ts       Extended JSON and number parsing (null-safe)
src/lib/format.ts          formatting; null -> "—"
src/lib/defaults.ts        demo defaults and data range
src/components/traffic/    shared forms, tables, charts, loading/error/empty states
src/features/<page>/       one folder per page
src/routes/_app/*.tsx      file routes (routeTree.gen.ts is generated; don't edit it)
```

## Configuration

Copy `.env.example` to `.env.local`. Only `VITE_*` variables reach the
browser, so **never** put secrets in them. That includes Google identity
tokens, MongoDB URIs and TomTom keys.

| Variable                | Default                    | Purpose                                                                                                                                                |
| ----------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_API_BASE_URL`     | empty (same-origin `/api`) | API origin. Leave it empty when using the dev proxy or the Firebase rewrite. Set an absolute URL only if the API is public **and** sends CORS headers. |
| `VITE_API_PROXY_TARGET` | the Cloud Run URL          | Dev only: where `pnpm dev` proxies `/api`.                                                                                                             |

The current API is at
`https://chicago-traffic-api-65211843056.us-central1.run.app`.

The client never sends credentials or tokens. A 401 or 403 response shows an
**API access is not configured** message.

## Develop and build

```bash
cd frontend
pnpm install
pnpm dev        # http://localhost:5173, /api proxied to Cloud Run
pnpm build      # type-check + production build into dist/
pnpm preview    # serve dist/ locally
pnpm lint
```

## Deploy to Firebase Hosting

`firebase.json` serves `dist/` with an SPA fallback to `index.html`. It also
rewrites `/api/**` to the Cloud Run service `chicago-traffic-api` in
`us-central1`, so the browser makes same-origin requests and needs no CORS.

```bash
npm install -g firebase-tools
firebase login
cd frontend
firebase use --add                 # choose the GCP/Firebase project; writes .firebaserc
pnpm build
firebase hosting:channel:deploy preview   # optional preview URL
firebase deploy --only hosting
```

### Infrastructure prerequisites (not done by this repo)

1. **API access.** The Cloud Run service currently requires Google
   authentication, and every request returns `403 Forbidden`. A public site
   cannot attach Google identity tokens. Even when Firebase Hosting proxies
   through the rewrite, Cloud Run still has to allow unauthenticated invocation
   (`roles/run.invoker` for `allUsers`). The project owner has to approve this.
   Alternatively, put a public gateway in front of the API (API Gateway,
   or a load balancer with Cloud Armor). This frontend does not change backend
   or GCP permissions.
2. **Same project or region for the rewrite.** The Firebase project has to be
   the GCP project that hosts `chicago-traffic-api`. If the service name or
   region changes, update `firebase.json`.
3. **CORS, only for direct calls.** If you set `VITE_API_BASE_URL` to the
   Cloud Run URL instead of using the rewrite, the Flask backend has to send
   `Access-Control-Allow-Origin` for the site's origin. It does not do this
   today.
4. **Abuse protection.** Once the API is public, consider rate limiting, Cloud
   Armor and Cloud Run max-instances, because every query runs MongoDB
   aggregations.
