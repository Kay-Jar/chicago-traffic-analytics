import { type UseQueryResult } from '@tanstack/react-query'
import { AlertCircle, Inbox, Lock, RotateCw, WifiOff } from 'lucide-react'
import { ApiError } from '@/lib/api/client'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

type QueryStatusProps<T> = {
  query: UseQueryResult<T>
  /** True when params are not yet submitted; shows `idleMessage`. */
  idle?: boolean
  idleMessage?: React.ReactNode
  isEmpty?: (data: T) => boolean
  emptyMessage?: React.ReactNode
  children: (data: T) => React.ReactNode
}

export function QueryStatus<T>({
  query,
  idle,
  idleMessage = 'Fill in the form and run the query to see results.',
  isEmpty,
  emptyMessage = 'No results for these parameters.',
  children,
}: QueryStatusProps<T>) {
  if (idle) {
    return <EmptyCard icon={<Inbox />}>{idleMessage}</EmptyCard>
  }
  if (query.isPending) return <LoadingState />
  if (query.isError) {
    return (
      <ErrorState
        error={query.error}
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      />
    )
  }
  const data = query.data
  if (isEmpty?.(data)) {
    return <EmptyCard icon={<Inbox />}>{emptyMessage}</EmptyCard>
  }
  return (
    <div className='relative flex flex-col gap-6' aria-busy={query.isFetching}>
      {query.isFetching && (
        <p className='text-xs text-muted-foreground' role='status'>
          Refreshing…
        </p>
      )}
      {children(data)}
    </div>
  )
}

function LoadingState() {
  return (
    <div className='flex flex-col gap-4' role='status' aria-live='polite'>
      <span className='sr-only'>Loading results…</span>
      <div className='grid gap-4 sm:grid-cols-3'>
        <Skeleton className='h-24' />
        <Skeleton className='h-24' />
        <Skeleton className='h-24' />
      </div>
      <Skeleton className='h-64' />
      <Skeleton className='h-40' />
    </div>
  )
}

function ErrorState({
  error,
  onRetry,
  retrying,
}: {
  error: unknown
  onRetry: () => void
  retrying: boolean
}) {
  const apiError = error instanceof ApiError ? error : null
  const icon =
    apiError?.kind === 'auth' ? (
      <Lock />
    ) : apiError?.kind === 'network' ? (
      <WifiOff />
    ) : (
      <AlertCircle />
    )
  const title =
    apiError?.kind === 'auth'
      ? 'API access is not configured'
      : apiError?.kind === 'network'
        ? 'Could not reach the API'
        : apiError?.status && apiError.status < 500
          ? 'The API rejected these parameters'
          : 'The query failed'

  return (
    <Alert variant='destructive'>
      {icon}
      <AlertTitle>
        {title}
        {apiError?.status ? ` (HTTP ${apiError.status})` : ''}
      </AlertTitle>
      <AlertDescription>
        <p>{error instanceof Error ? error.message : 'Unknown error.'}</p>
        <Button
          variant='outline'
          size='sm'
          className='mt-2'
          onClick={onRetry}
          disabled={retrying}
        >
          <RotateCw className={retrying ? 'animate-spin' : undefined} />
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  )
}

export function EmptyCard({
  icon,
  children,
}: {
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className='flex flex-col items-center gap-2 py-10 text-center text-muted-foreground [&_svg]:size-6'>
        {icon}
        <div className='max-w-prose text-sm'>{children}</div>
      </CardContent>
    </Card>
  )
}
