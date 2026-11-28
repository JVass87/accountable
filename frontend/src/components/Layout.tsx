import { format } from 'date-fns'
import { BriefcaseBusiness, Building2, LayoutDashboard, Plus, SquareKanban, Users } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { NavLink } from 'react-router'
import { useDashboard } from '../api/queries'
import { buttonClass } from './Button'
import { ConnectionBanner } from './ConnectionBanner'
import { DarkModeButton } from './DarkModeButton'
import { DealForm } from './forms/DealForm'

const sections = [
  { to: '/', name: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/organizations', name: 'Organizations', icon: Building2, end: false },
  { to: '/contacts', name: 'Contacts', icon: Users, end: false },
  { to: '/deals', name: 'Deals', icon: BriefcaseBusiness, end: false },
  { to: '/pipeline', name: 'Pipeline', icon: SquareKanban, end: false },
] as const

type LayoutProps = {
  /** The page's title, in white in the band. */
  title: ReactNode
  /** The short accent line beside the title, in Instrument Serif. */
  accent?: ReactNode
  /** The page's own figures, in the band under the title. */
  figures?: ReactNode
  /** The page's main button, on the title row. */
  action?: ReactNode
  /** The pipeline's columns: a shorter band, and lifted a little less over it (mockup 3). */
  board?: boolean
  children: ReactNode
}

function Nav() {
  const dashboard = useDashboard()
  const overdue = dashboard.data?.overdue_count ?? 0
  const [adding, setAdding] = useState(false)

  return (
    <div className="flex h-16 items-center gap-7">
      <NavLink
        to="/"
        className="flex items-center gap-2.5 text-[17px] font-semibold text-ink-on-dark"
        aria-label="Accountable, go to the dashboard"
      >
        <span
          className="grid size-8 place-items-center rounded-control bg-primary text-[17px] font-bold text-ink-on-bright"
          aria-hidden="true"
        >
          A
        </span>
        Accountable
      </NavLink>
      <nav aria-label="Sections" className="flex gap-0.5">
        {sections.map(({ to, name, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex h-9 items-center gap-[7px] rounded-control px-3 font-medium transition ${
                isActive ? 'bg-primary/15 font-semibold text-primary' : 'text-ink-on-dark-dim hover:text-ink-on-dark'
              }`
            }
          >
            <Icon size={16} aria-hidden="true" />
            {name}
            {to === '/' && overdue > 0 && (
              <>
                {/* The spaces keep the words apart when read aloud: "Dashboard 3 overdue follow-ups". */}{' '}
                <span
                  className="mono h-[18px] min-w-[18px] rounded-full bg-alert-strong px-[5px] text-center text-[11px] leading-[18px] font-semibold text-white"
                  data-testid="overdue-badge"
                >
                  {overdue} <span className="sr-only">overdue {overdue === 1 ? 'follow-up' : 'follow-ups'}</span>
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-4">
        <time className="mono text-[12px] text-ink-on-dark-dim" dateTime={format(new Date(), 'yyyy-MM-dd')}>
          {format(new Date(), 'EEE, MMM d, yyyy')}
        </time>
        <DarkModeButton />
        <button type="button" className={buttonClass('primary')} onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" />
          Add deal
        </button>
      </div>
      <DealForm open={adding} onOpenChange={setAdding} />
    </div>
  )
}

export type BandFigure = { label: string; value: ReactNode; tone?: 'alert' | 'good'; note?: ReactNode }

/** A row of figures in the band, in Sea Mist, with alerts in light Raspberry. */
export function BandFigures({ items }: { items: BandFigure[] }) {
  return (
    <dl className="m-0 flex items-end gap-10 pt-5">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[12px] text-ink-on-dark-dim">{item.label}</dt>
          <dd
            className={`mono m-0 text-[24px] font-medium ${
              item.tone === 'alert' ? 'text-alert-on-dark' : item.tone === 'good' ? 'text-primary' : 'text-ink-on-dark'
            }`}
          >
            {item.value}
          </dd>
          {item.note && <dd className="m-0 mt-0.5 text-[12px] text-ink-on-dark-dim">{item.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** The Midnight band (navigation, title, figures), then the page's panels lifted over it (spec 4.7). */
export function Layout({ title, accent, figures, action, board = false, children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-page pb-7">
      <ConnectionBanner />
      <header className="bg-band px-6 text-ink-on-dark" data-testid="band">
        <div className="mx-auto max-w-[1440px]">
          <Nav />
          <div className="flex items-baseline gap-3.5 pt-[22px]">
            <h1 className="m-0 text-[28px] font-semibold tracking-[-0.01em] text-white">{title}</h1>
            {accent && <span className="font-serif text-[20px] text-ink-on-dark-dim italic">{accent}</span>}
            {action && <div className="ml-auto self-center">{action}</div>}
          </div>
          {figures}
          <div className={board ? 'h-[84px]' : 'h-24'} />
        </div>
      </header>
      <main className={`${board ? '-mt-[68px]' : '-mt-[72px]'} px-6`}>
        <div className="mx-auto max-w-[1440px]">{children}</div>
      </main>
    </div>
  )
}
