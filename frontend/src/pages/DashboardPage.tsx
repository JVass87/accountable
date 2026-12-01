import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { useDashboard, useSaveActivity } from '../api/queries'
import type { Activity, Dashboard, Headline } from '../api/types'
import { Funnel } from '../components/charts/Funnel'
import { RevenueLine } from '../components/charts/RevenueLine'
import { Sparkline } from '../components/charts/Sparkline'
import { WonLostBars } from '../components/charts/WonLostBars'
import { Layout } from '../components/Layout'
import { Panel } from '../components/Panel'
import { CountPill } from '../components/Pill'
import { KindIcon } from '../components/Timeline'
import { FADE_BELOW, useMoreBelow } from '../components/useMoreBelow'
import { followUpLabel, formatShortDay, formatToday, monthName, percent, relativeTime, usd } from '../lib/format'

/** "Priya Raman · Harbor Point Health", with the record as a link. */
function OnWhat({ activity }: { activity: Activity }) {
  const href = activity.deal_id ? `/deals/${activity.deal_id}` : `/contacts/${activity.contact_id}`
  const name = activity.deal_name ?? activity.contact_name
  return (
    <span className="block truncate text-[12px] text-primary-text">
      <Link to={href} className="hover:underline">
        {name}
      </Link>
      <span> · {activity.organization_name}</span>
    </span>
  )
}

type FollowUpRowProps = { activity: Activity; group: 'overdue' | 'today' | 'upcoming'; today: string; last: boolean }

function FollowUpRow({ activity, group, today, last }: FollowUpRowProps) {
  const save = useSaveActivity()
  // Ticked at once; the follow-up leaves the list when the dashboard refreshes.
  const [ticked, setTicked] = useState(false)
  const markDone = () => {
    setTicked(true)
    save.mutate(
      { id: activity.id, input: { follow_up_done: true } },
      {
        onSuccess: () => toast.success('Follow-up marked done'),
        onError: (error) => {
          setTicked(false)
          toast.error(errorMessage(error))
        },
      },
    )
  }
  // Overdue ones say how late they are; the rest show their date, under the group's heading.
  const when =
    group === 'overdue' ? followUpLabel(activity.follow_up_date!, today) : formatShortDay(activity.follow_up_date!)

  return (
    <li className={`flex items-start gap-2.5 py-[9px] ${last ? '' : 'border-b border-hair'}`}>
      <input
        type="checkbox"
        checked={ticked}
        disabled={ticked}
        onChange={markDone}
        aria-label={`Mark done: ${activity.description}`}
        className="mt-0.5 size-4 shrink-0 cursor-pointer rounded-[5px] accent-primary-text"
      />
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-[13px] font-medium">{activity.description}</p>
        <OnWhat activity={activity} />
      </div>
      <span
        className={`mono mt-0.5 shrink-0 text-[11px] whitespace-nowrap ${group === 'overdue' ? 'font-semibold text-alert-text' : 'text-ink-muted'}`}
      >
        {when}
      </span>
    </li>
  )
}

const GROUPS = [
  { key: 'overdue', name: 'Overdue' },
  { key: 'today', name: 'Today' },
  { key: 'upcoming', name: 'Coming up' },
] as const

function FollowUpsPanel({ dashboard, className = '' }: { dashboard: Dashboard; className?: string }) {
  const groups = dashboard.follow_ups
  const shown = GROUPS.filter(({ key }) => groups[key].length > 0)
  const [listRef, more] = useMoreBelow<HTMLDivElement>()
  return (
    <Panel
      title="Follow-ups"
      subtitle="Every follow-up that isn't done"
      aside={
        dashboard.overdue_count > 0 ? <CountPill tone="alert">{dashboard.overdue_count} overdue</CountPill> : undefined
      }
      className={className}
    >
      <div ref={listRef} className="max-h-[338px] overflow-y-auto" style={more ? FADE_BELOW : undefined}>
        {shown.length === 0 && (
          <p className="m-0 text-[13px] text-ink-muted">
            Nothing to follow up. Log an activity with a follow-up date to add one.
          </p>
        )}
        {shown.map(({ key, name }, g) => (
          <section key={key} aria-label={name} className={g > 0 ? 'mt-2.5' : ''}>
            <h3 className="m-0 text-[11px] font-semibold text-ink-muted">{name}</h3>
            <ul className="m-0 list-none p-0">
              {groups[key].map((activity, i) => (
                <FollowUpRow
                  key={activity.id}
                  activity={activity}
                  group={key}
                  today={dashboard.today}
                  last={g === shown.length - 1 && i === groups[key].length - 1}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Panel>
  )
}

function RecentActivityPanel({ dashboard, className = '' }: { dashboard: Dashboard; className?: string }) {
  const entries = dashboard.recent_activity
  const [listRef, more] = useMoreBelow<HTMLDivElement>()
  return (
    <Panel title="Recent activity" subtitle="The latest across every record" className={className}>
      <div ref={listRef} className="max-h-[338px] overflow-y-auto" style={more ? FADE_BELOW : undefined}>
        {entries.length === 0 && <p className="m-0 text-[13px] text-ink-muted">Nothing has happened yet.</p>}
        <ul className="m-0 list-none p-0">
          {entries.map((activity) => (
            <li key={activity.id} className="flex items-start gap-2.5 border-b border-hair py-[9px] last:border-b-0">
              <KindIcon kind={activity.kind} />
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-[13px]">{activity.description}</p>
                <OnWhat activity={activity} />
                <span className="block truncate text-[12px] text-ink-muted">by {activity.created_by.name}</span>
              </div>
              <span className="mono mt-0.5 shrink-0 text-[11px] whitespace-nowrap text-ink-muted">
                {relativeTime(activity.occurred_at)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  )
}

/** "▲ 39% on October's $96,500" */
function ComparedWithLastMonth({ headline, lastMonth }: { headline: Headline; lastMonth: string }) {
  const now = headline.revenue_won_this_month
  const before = headline.revenue_won_last_month
  if (before === 0) {
    return <>{now > 0 ? `Up from $0 in ${lastMonth}` : `Nothing won in ${lastMonth} either`}</>
  }
  const change = (now - before) / before
  const up = change >= 0
  return (
    <>
      <span className={`mono font-semibold ${up ? 'text-primary' : 'text-ink-on-dark'}`}>
        <span aria-hidden="true">{up ? '▲' : '▼'} </span>
        <span className="sr-only">{up ? 'Up ' : 'Down '}</span>
        {percent(Math.abs(change))}
      </span>{' '}
      on {lastMonth}’s {usd(before)}
    </>
  )
}

type FigureProps = { label: string; value: string; children: ReactNode; aside?: ReactNode; first?: boolean }

function Figure({ label, value, children, aside, first = false }: FigureProps) {
  return (
    <div className={first ? 'pr-6' : 'border-l border-white/[0.14] px-6'} data-testid={`figure-${label}`}>
      <dt className="text-[12px] text-ink-on-dark-dim">{label}</dt>
      <dd className="m-0">
        <div className="flex items-end gap-[18px]">
          <span
            className="mono mt-2 mb-1.5 block text-[30px] font-medium tracking-[-0.02em] text-ink-on-dark"
            data-testid="figure-value"
          >
            {value}
          </span>
          {aside && <span className="mb-2">{aside}</span>}
        </div>
        <p className="m-0 text-[12px] text-ink-on-dark-dim">{children}</p>
      </dd>
    </div>
  )
}

function HeadlineFigures({ dashboard }: { dashboard: Dashboard }) {
  const h = dashboard.headline
  const months = dashboard.revenue_by_month
  const previous = months[months.length - 2]
  const lastMonth = previous ? monthName(previous.month, 'long').split(' ')[0]! : 'last month'
  return (
    <dl className="m-0 grid grid-cols-[1.25fr_1fr_1fr_1fr] pt-[22px]">
      <Figure
        label="Revenue won this month"
        value={usd(h.revenue_won_this_month)}
        aside={<Sparkline values={months.map((m) => m.value)} />}
        first
      >
        <ComparedWithLastMonth headline={h} lastMonth={lastMonth} />
      </Figure>
      <Figure label="Open pipeline" value={usd(h.open_pipeline)}>
        {h.open_deal_count} open {h.open_deal_count === 1 ? 'deal' : 'deals'}
        {h.late_deal_count > 0 && (
          <>
            , <span className="font-medium text-alert-on-dark">{h.late_deal_count} late</span>
          </>
        )}
      </Figure>
      <Figure label="Expected revenue" value={usd(h.expected_revenue)}>
        {h.expected_share === null ? 'No open deals' : `${percent(h.expected_share)} of the open pipeline`}
      </Figure>
      <Figure label="Win rate, last 90 days" value={percent(h.win_rate)}>
        {h.win_rate_closed === 0 ? 'No deals closed yet' : `${h.win_rate_won} won of ${h.win_rate_closed} closed`}
      </Figure>
    </dl>
  )
}

function Legend() {
  return (
    <div className="flex gap-3 text-[12px] text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <i className="inline-block size-2.5 rounded-[3px] bg-primary" aria-hidden="true" />
        Won
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i className="inline-block size-2.5 rounded-[3px] bg-stage-lost" aria-hidden="true" />
        Lost
      </span>
    </div>
  )
}

export function DashboardPage() {
  const dashboard = useDashboard()
  const data = dashboard.data
  const wonTotal = data?.revenue_by_month.reduce((sum, m) => sum + m.value, 0) ?? 0
  const wonCount = data?.deals_by_month.reduce((sum, m) => sum + m.won, 0) ?? 0

  return (
    <Layout title="Dashboard" accent={formatToday('long')} figures={data && <HeadlineFigures dashboard={data} />}>
      {!data ? (
        <Panel>
          <p className="m-0 text-ink-muted">
            {dashboard.isError ? 'The dashboard couldn’t be loaded.' : 'Loading the dashboard…'}
          </p>
        </Panel>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-12 gap-4">
            <Panel
              title="Revenue won"
              subtitle="Last 12 months, by month closed"
              className="col-span-7"
              aside={
                <div className="text-right">
                  <div className="mono text-[17px] font-medium" data-testid="won-total">
                    {usd(wonTotal)}
                  </div>
                  <div className="mt-0.5 text-[12px] text-ink-muted">
                    {wonCount} {wonCount === 1 ? 'deal' : 'deals'} won
                  </div>
                </div>
              }
            >
              <RevenueLine months={data.revenue_by_month} />
            </Panel>
            <Panel title="Sales funnel" subtitle="Value that reached each stage, all deals" className="col-span-5">
              <Funnel steps={data.funnel} />
            </Panel>
          </div>
          <div className="grid grid-cols-12 gap-4">
            <Panel title="Deals won and lost" subtitle="Last 12 months" className="col-span-4" aside={<Legend />}>
              <WonLostBars months={data.deals_by_month} />
            </Panel>
            <FollowUpsPanel dashboard={data} className="col-span-4" />
            <RecentActivityPanel dashboard={data} className="col-span-4" />
          </div>
        </>
      )}
    </Layout>
  )
}
