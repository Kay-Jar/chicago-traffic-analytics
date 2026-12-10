import { Link, type LinkProps } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpDown,
  CloudSun,
  Compass,
  LineChart,
  MapPin,
  Trophy,
} from 'lucide-react'
import { API_BASE_URL } from '@/lib/api/client'
import { DEFAULTS } from '@/lib/defaults'
import { QUERY_NAMES } from '@/lib/query-names'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Disclaimer } from '@/components/traffic/cells'
import { PageShell } from '@/components/traffic/page-shell'
import { MapWorkspace } from './map-workspace'

type QueryCard = {
  id: string
  title: string
  description: string
  icon: React.ElementType
  kind: 'Recorded + historical' | 'Historical' | 'Recorded + weather'
  link: LinkProps
}

const QUERIES: QueryCard[] = [
  {
    id: QUERY_NAMES.q1.id,
    title: QUERY_NAMES.q1.name,
    description:
      'Historical count segments around a point, with stored TomTom speeds where an observation can be associated.',
    icon: MapPin,
    kind: 'Recorded + historical',
    link: { to: '/nearby', search: { ...DEFAULTS.nearby } },
  },
  {
    id: QUERY_NAMES.q2.id,
    title: QUERY_NAMES.q2.name,
    description:
      'Monthly average, minimum and maximum reported daily volume for one segment.',
    icon: LineChart,
    kind: 'Historical',
    link: { to: '/trends', search: {} },
  },
  {
    id: QUERY_NAMES.q3.id,
    title: QUERY_NAMES.q3.name,
    description:
      'Top ten segments by average daily volume within a radius and date range.',
    icon: Trophy,
    kind: 'Historical',
    link: { to: '/busy-segments', search: { ...DEFAULTS.busy } },
  },
  {
    id: QUERY_NAMES.q4.id,
    title: QUERY_NAMES.q4.name,
    description:
      'Largest percentage increases and decreases between two periods.',
    icon: ArrowUpDown,
    kind: 'Historical',
    link: { to: '/volume-changes', search: { ...DEFAULTS.volumeChanges } },
  },
  {
    id: QUERY_NAMES.q5.id,
    title: QUERY_NAMES.q5.name,
    description:
      'Northbound vs southbound, or eastbound vs westbound, on one road.',
    icon: Compass,
    kind: 'Historical',
    link: { to: '/directional', search: { ...DEFAULTS.directional } },
  },
  {
    id: QUERY_NAMES.q6.id,
    title: QUERY_NAMES.q6.name,
    description:
      'Segments ranked by slowdown against free-flow speed, with nearby weather.',
    icon: CloudSun,
    kind: 'Recorded + weather',
    link: { to: '/weather', search: { ...DEFAULTS.weather } },
  },
]

export function Overview() {
  return (
    <PageShell
      title='Chicago Traffic Analytics'
      description='Explore historical City of Chicago traffic counts alongside stored TomTom speed observations and National Weather Service observations. Q1 and Q6 searches can collect a fresh TomTom observation before loading results. Historical queries remain read-only. Start on the map, or open any query from the cards below.'
    >
      <MapWorkspace />

      <h2 className='pt-2 text-lg font-semibold'>All queries</h2>
      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
        {QUERIES.map((q) => (
          <Card key={q.id} className='justify-between'>
            <CardHeader>
              <div className='flex items-center justify-between'>
                <q.icon className='size-5 text-muted-foreground' />
                <Badge variant='secondary'>{q.kind}</Badge>
              </div>
              <CardTitle className='pt-2'>
                <span className='me-2 text-muted-foreground'>{q.id}</span>
                {q.title}
              </CardTitle>
              <CardDescription>{q.description}</CardDescription>
            </CardHeader>
            <CardFooter>
              <Button asChild variant='outline' size='sm'>
                <Link {...q.link}>
                  {q.id === 'Q2' ? 'Open' : 'Run with demo values'}
                  <span className='sr-only'>
                    : {q.id} {q.title}
                  </span>
                  <ArrowRight />
                </Link>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className='grid gap-4 lg:grid-cols-2'>
        <Card>
          <CardHeader>
            <CardTitle>Reading the numbers</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className='grid gap-3 text-sm'>
              <div>
                <dt className='font-medium'>Historical volume</dt>
                <dd className='text-muted-foreground'>
                  The source&apos;s reported average vehicles/day (a rolling
                  average), not a raw or live count.
                </dd>
              </div>
              <div>
                <dt className='font-medium'>Speeds</dt>
                <dd className='text-muted-foreground'>
                  Miles per hour, from stored TomTom flow observations. Each
                  result shows when it was recorded.
                </dd>
              </div>
              <div>
                <dt className='font-medium'>Slowdown</dt>
                <dd className='text-muted-foreground'>
                  Speed reduction relative to free-flow speed: (1 − current ÷
                  free-flow) × 100.
                </dd>
              </div>
              <div>
                <dt className='font-medium'>Date ranges</dt>
                <dd className='text-muted-foreground'>
                  End dates are exclusive. Historical data currently covers Sep
                  23 – Oct 28, 2026 (use end date 2026-10-29 to include Oct 28).
                </dd>
              </div>
              <div>
                <dt className='font-medium'>Missing values</dt>
                <dd className='text-muted-foreground'>
                  Shown as “—”. They are never treated as zero.
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>API connection</CardTitle>
          </CardHeader>
          <CardContent className='flex flex-col gap-3 text-sm'>
            <p>
              Requests go to{' '}
              <code className='rounded bg-muted px-1 py-0.5 text-xs break-all'>
                {API_BASE_URL || `${window.location.origin} (same-origin /api)`}
              </code>
            </p>
            <Disclaimer>
              Q1 and Q6 submissions can save a TomTom observation. Requests
              never include credentials or tokens. If the API is restricted
              again (HTTP 401/403), each page shows an access error instead of
              results.
            </Disclaimer>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  )
}
