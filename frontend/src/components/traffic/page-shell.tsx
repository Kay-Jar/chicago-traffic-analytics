import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'

type PageShellProps = {
  eyebrow?: string
  title: string
  description: React.ReactNode
  children: React.ReactNode
}

export function PageShell({
  eyebrow,
  title,
  description,
  children,
}: PageShellProps) {
  return (
    <>
      <Header fixed>
        <Search placeholder='Go to…' />
        <div className='ms-auto flex items-center gap-2'>
          <ThemeSwitch />
        </div>
      </Header>
      <Main className='flex flex-col gap-6'>
        <div className='space-y-1'>
          {eyebrow && (
            <p className='text-xs font-medium tracking-wide text-muted-foreground uppercase'>
              {eyebrow}
            </p>
          )}
          <h1 className='text-2xl font-bold tracking-tight'>{title}</h1>
          <p className='max-w-3xl text-muted-foreground'>{description}</p>
        </div>
        {children}
      </Main>
    </>
  )
}
