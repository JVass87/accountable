import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { Toaster, toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Dashboard, Headline } from '../api/types'
import { TestSession } from '../auth/test-session'
import { activity, user } from '../test-utils'
import { DashboardPage } from './DashboardPage'

// ---------- A fake backend ----------

type Answer = { status: number; body: unknown }
type Handler = Answer | ((body: unknown) => Answer | Promise<Answer>)
type Sent = { method: string; path: string; body: unknown }

const ok = (body: unknown): Answer => ({ status: 200, body })

/** Answers the app's requests from `routes`, keyed by method and path, and lists what was sent. */
function serve(routes: Record<string, Handler>): Sent[] {
  const sent: Sent[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = {
      method: init?.method ?? 'GET',
      path: String(input),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }
    sent.push(request)
    const handler = routes[`${request.method} ${request.path}`] ?? { status: 404, body: { detail: 'Not found.' } }
    const answer = typeof handler === 'function' ? await handler(request.body) : handler
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return sent
}

// ---------- The dashboard's data ----------

const MONTHS = [
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
]
const REVENUE = [0, 45_000, 0, 82_000, 30_000, 0, 120_000, 64_000, 0, 51_000, 96_500, 134_000] // $622,500
const WON = [0, 1, 0, 2, 1, 0, 3, 1, 0, 1, 2, 2] // 13 won
const LOST = [1, 0, 1, 1, 0, 2, 0, 1, 1, 0, 1, 1]

function headline(fields: Partial<Headline> = {}): Headline {
  return {
    revenue_won_this_month: 134_000,
    revenue_won_last_month: 96_500,
    deals_won_this_month: 2,
    open_pipeline: 1_349_500,
    open_deal_count: 24,
    late_deal_count: 4,
    expected_revenue: 682_550,
    expected_share: 0.506,
    win_rate: 0.556,
    win_rate_won: 5,
    win_rate_closed: 9,
    ...fields,
  }
}

function dashboard(fields: Partial<Dashboard> = {}): Dashboard {
  return {
    today: '2026-11-27',
    headline: headline(),
    revenue_by_month: MONTHS.map((month, i) => ({ month, value: REVENUE[i]! })),
    deals_by_month: MONTHS.map((month, i) => ({ month, won: WON[i]!, lost: LOST[i]! })),
    funnel: [
      { stage: 'new', value: 2_342_500, deals: 40, share: null },
      { stage: 'qualified', value: 1_800_000, deals: 30, share: 0.768 },
      { stage: 'proposal', value: 1_200_000, deals: 20, share: 0.667 },
      { stage: 'negotiation', value: 900_000, deals: 12, share: 0.75 },
      { stage: 'won', value: 741_500, deals: 1, share: 0.824 },
    ],
    follow_ups: { overdue: [], today: [], upcoming: [] },
    recent_activity: [],
    overdue_count: 0,
    ...fields,
  }
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

const sendProposal = activity(7, {
  description: 'Send the revised proposal',
  follow_up_date: '2026-11-24',
  deal_id: 5,
  deal_name: 'Store rollout, 40 sites',
  organization_name: 'Bluestem Retail',
})
const callPriya = activity(8, {
  kind: 'call',
  description: 'Call Priya about the pilot',
  follow_up_date: '2026-11-26',
  contact_id: 3,
  contact_name: 'Priya Raman',
  organization_name: 'Harbor Point Health',
})
const bookKickoff = activity(9, { description: 'Book the kickoff', follow_up_date: '2026-11-27' })
const checkIn = activity(10, { kind: 'email', description: 'Check in after the trial', follow_up_date: '2026-12-02' })

const FOLLOW_UPS = { overdue: [sendProposal, callPriya], today: [bookKickoff], upcoming: [checkIn] }

/** The dashboard page, with the backend answering from `routes`. */
function renderDashboard(routes: Record<string, Handler>) {
  const sent = serve({ 'GET /api/organizations': ok([]), 'GET /api/contacts': ok([]), ...routes })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TestSession>
          <DashboardPage />
        </TestSession>
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return sent
}

/** Renders the dashboard with `data` and waits for it to show. */
async function showDashboard(data: Dashboard = dashboard()) {
  const sent = renderDashboard({ 'GET /api/dashboard': ok(data) })
  await screen.findByRole('heading', { name: 'Revenue won' })
  return sent
}

const figure = (label: string) => screen.getByTestId(`figure-${label}`)
const panel = (title: string) => screen.getByRole('region', { name: title })
const chart = (name: RegExp) => screen.getByRole('img', { name })

/** Moves the mouse over a chart, at a point inside it. */
const pointAt = (name: RegExp, clientX: number, clientY: number) =>
  user().pointer({ target: within(chart(name)).getByRole('application'), coords: { clientX, clientY } })

afterEach(() => {
  toast.dismiss()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

// ---------- Tests ----------

describe('DashboardPage', () => {
  it('says it’s loading until the figures arrive', async () => {
    let answer!: (answer: Answer) => void
    renderDashboard({ 'GET /api/dashboard': () => new Promise<Answer>((resolve) => (answer = resolve)) })
    expect(await screen.findByText('Loading the dashboard…')).toBeInTheDocument()
    answer(ok(dashboard()))
    expect(await screen.findByRole('heading', { name: 'Revenue won' })).toBeInTheDocument()
    expect(screen.queryByText('Loading the dashboard…')).not.toBeInTheDocument()
  })

  it('says so when the dashboard can’t be loaded', async () => {
    renderDashboard({ 'GET /api/dashboard': { status: 500, body: { detail: 'Internal error.' } } })
    expect(await screen.findByText('The dashboard couldn’t be loaded.')).toBeInTheDocument()
  })

  it('shows the four headline figures, each with its second line', async () => {
    await showDashboard()
    expect(figure('Revenue won this month')).toHaveTextContent('$134,000')
    expect(figure('Revenue won this month')).toHaveTextContent('Up 39% on October’s $96,500')
    expect(figure('Open pipeline')).toHaveTextContent('$1,349,500')
    expect(figure('Open pipeline')).toHaveTextContent('24 open deals, 4 late')
    expect(figure('Expected revenue')).toHaveTextContent('$682,550')
    expect(figure('Expected revenue')).toHaveTextContent('51% of the open pipeline')
    expect(figure('Win rate, last 90 days')).toHaveTextContent('56%')
    expect(figure('Win rate, last 90 days')).toHaveTextContent('5 won of 9 closed')
  })

  it('says when this month is down on last month', async () => {
    await showDashboard(dashboard({ headline: headline({ revenue_won_this_month: 77_200 }) }))
    expect(figure('Revenue won this month')).toHaveTextContent('Down 20% on October’s $96,500')
  })

  it('compares with $0 when nothing was won last month', async () => {
    await showDashboard(dashboard({ headline: headline({ revenue_won_last_month: 0 }) }))
    expect(figure('Revenue won this month')).toHaveTextContent('Up from $0 in October')
  })

  it('says when nothing was won either month', async () => {
    await showDashboard(dashboard({ headline: headline({ revenue_won_this_month: 0, revenue_won_last_month: 0 }) }))
    expect(figure('Revenue won this month')).toHaveTextContent('Nothing won in October either')
  })

  it('says “last month” when there’s no month before this one', async () => {
    await showDashboard(
      dashboard({
        headline: headline({ revenue_won_last_month: 0 }),
        revenue_by_month: [{ month: '2026-11', value: 134_000 }],
        deals_by_month: [{ month: '2026-11', won: 1, lost: 0 }],
      }),
    )
    expect(figure('Revenue won this month')).toHaveTextContent('Up from $0 in last month')
    expect(panel('Revenue won')).toHaveTextContent('1 deal won')
  })

  it('reads well with one open deal, none late, and nothing open or closed', async () => {
    await showDashboard(
      dashboard({
        headline: headline({
          open_deal_count: 1,
          late_deal_count: 0,
          expected_share: null,
          win_rate: null,
          win_rate_won: 0,
          win_rate_closed: 0,
        }),
      }),
    )
    expect(figure('Open pipeline')).toHaveTextContent('1 open deal')
    expect(figure('Open pipeline')).not.toHaveTextContent('late')
    expect(figure('Expected revenue')).toHaveTextContent('No open deals')
    expect(figure('Win rate, last 90 days')).toHaveTextContent('–')
    expect(figure('Win rate, last 90 days')).toHaveTextContent('No deals closed yet')
  })

  it('charts revenue won by month, with the 12 months’ total and this month labelled', async () => {
    await showDashboard()
    expect(panel('Revenue won')).toHaveTextContent('$622,500')
    expect(panel('Revenue won')).toHaveTextContent('13 deals won')
    const line = chart(/^Revenue won by month/)
    expect(line).toHaveAccessibleName(expect.stringContaining('December 2025: $0; January 2026: $45,000;'))
    expect(line).toHaveAccessibleName(expect.stringContaining('November 2026: $134,000.'))
    for (const month of ['Dec', 'Jan', 'Jun', 'Nov']) expect(within(line).getByText(month)).toBeInTheDocument()
    for (const tick of ['$0', '$50k', '$100k', '$150k']) expect(within(line).getByText(tick)).toBeInTheDocument()
    expect(within(line).getByText('$134,000')).toBeInTheDocument()
  })

  it('shows a month’s revenue when the mouse is over the line chart', async () => {
    await showDashboard()
    // The chart is 640px wide: a 50px money axis, then the months, with November at the right edge.
    await pointAt(/^Revenue won by month/, 628, 150)
    expect(await screen.findByText('November 2026')).toBeInTheDocument()
    expect(screen.getByText('$134,000 won')).toBeInTheDocument()
  })

  it('lists the value that reached each stage of the funnel, with its deals and share', async () => {
    await showDashboard()
    const steps = within(screen.getByRole('list', { name: 'Value that reached each stage' })).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual([
      'New$2,342,50040 deals',
      'Qualified$1,800,00030 deals · 77% of the value before',
      'Proposal$1,200,00020 deals · 67% of the value before',
      'Negotiation$900,00012 deals · 75% of the value before',
      'Won$741,5001 deal · 82% of the value before',
    ])
    expect(chart(/^Sales funnel/)).toHaveAccessibleName(
      'Sales funnel. New: $2,342,500; Qualified: $1,800,000; Proposal: $1,200,000; Negotiation: $900,000; Won: $741,500.',
    )
  })

  it('shows a funnel step’s value and deals when the mouse is over it', async () => {
    await showDashboard()
    // Each step of the funnel is drawn as one shape, from New at the top to Won at the foot.
    const shapes = chart(/^Sales funnel/).querySelectorAll('path')
    await user().hover(shapes[1]!)
    expect(await screen.findByText('$1,800,000 from 30 deals')).toBeInTheDocument()
    await user().hover(shapes[4]!)
    expect(await screen.findByText('$741,500 from 1 deal')).toBeInTheDocument()
  })

  it('charts the deals won and lost each month', async () => {
    await showDashboard()
    const bars = chart(/^Deals won and lost by month/)
    expect(bars).toHaveAccessibleName(
      expect.stringContaining('December 2025: 0 won, 1 lost; January 2026: 1 won, 0 lost;'),
    )
    expect(within(panel('Deals won and lost')).getByText('Won')).toBeInTheDocument()
    expect(within(panel('Deals won and lost')).getByText('Lost')).toBeInTheDocument()
    for (const month of ['D', 'J', 'N']) expect(within(bars).getAllByText(month).length).toBeGreaterThan(0)
  })

  it('shows a month’s deals won and lost when the mouse is over the bar chart', async () => {
    await showDashboard()
    // The chart is 360px wide: a 20px count axis, then twelve months; x=100 is in February.
    await pointAt(/^Deals won and lost by month/, 100, 150)
    expect(await screen.findByText('February 2026')).toBeInTheDocument()
    expect(screen.getByText('0 won, 1 lost')).toBeInTheDocument()
  })

  it('lists follow-ups as Overdue, Today and Coming up, each saying what it’s on', async () => {
    await showDashboard(dashboard({ follow_ups: FOLLOW_UPS, overdue_count: 2 }))
    const followUps = panel('Follow-ups')
    expect(within(followUps).getByText('2 overdue')).toBeInTheDocument()
    expect(
      within(followUps)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Overdue', 'Today', 'Coming up'])
    const overdue = within(followUps).getByRole('region', { name: 'Overdue' })
    expect(within(overdue).getByText('Send the revised proposal').closest('li')).toHaveTextContent('3 days overdue')
    expect(within(overdue).getByText('Call Priya about the pilot').closest('li')).toHaveTextContent('1 day overdue')
    expect(within(overdue).getByRole('link', { name: 'Store rollout, 40 sites' })).toHaveAttribute('href', '/deals/5')
    expect(within(overdue).getByRole('link', { name: 'Priya Raman' })).toHaveAttribute('href', '/contacts/3')
    expect(within(followUps).getByRole('region', { name: 'Today' })).toHaveTextContent('Book the kickoff')
    expect(within(followUps).getByRole('region', { name: 'Today' })).toHaveTextContent('Nov 27')
    expect(within(followUps).getByRole('region', { name: 'Coming up' })).toHaveTextContent('Dec 2')
  })

  it('shows only the groups that have follow-ups, and no overdue count when none are', async () => {
    await showDashboard(dashboard({ follow_ups: { overdue: [], today: [], upcoming: [checkIn] } }))
    const followUps = panel('Follow-ups')
    expect(
      within(followUps)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Coming up'])
    expect(within(followUps).queryByText(/overdue/)).not.toBeInTheDocument()
  })

  it('says when there’s nothing to follow up', async () => {
    await showDashboard()
    expect(panel('Follow-ups')).toHaveTextContent(
      'Nothing to follow up. Log an activity with a follow-up date to add one.',
    )
  })

  it('marks a follow-up done, says so, and fetches the dashboard again', async () => {
    const sent = renderDashboard({
      'GET /api/dashboard': ok(dashboard({ follow_ups: FOLLOW_UPS, overdue_count: 2 })),
      'PATCH /api/activities/9': ok({ ...bookKickoff, follow_up_done: true }),
    })
    const box = await screen.findByRole('checkbox', { name: 'Mark done: Book the kickoff' })
    await user().click(box)
    expect(box).toBeChecked()
    expect(box).toBeDisabled()
    expect(await screen.findByText('Follow-up marked done')).toBeInTheDocument()
    expect(sent).toContainEqual({ method: 'PATCH', path: '/api/activities/9', body: { follow_up_done: true } })
    await vi.waitFor(() => expect(sent.filter((r) => r.path === '/api/dashboard')).toHaveLength(2))
  })

  it('unticks the box and says why when marking done fails', async () => {
    renderDashboard({
      'GET /api/dashboard': ok(dashboard({ follow_ups: FOLLOW_UPS, overdue_count: 2 })),
      'PATCH /api/activities/7': { status: 409, body: { detail: 'That activity was deleted.', fields: {} } },
    })
    const box = await screen.findByRole('checkbox', { name: 'Mark done: Send the revised proposal' })
    await user().click(box)
    expect(await screen.findByText('That activity was deleted.')).toBeInTheDocument()
    expect(box).not.toBeChecked()
    expect(box).toBeEnabled()
  })

  it('lists recent activity, each with what it’s on and how long ago', async () => {
    // An afternoon, so 2 hours ago is still today: just after midnight it would read "Yesterday".
    vi.setSystemTime(new Date(2026, 10, 27, 15, 0))
    await showDashboard(
      dashboard({
        recent_activity: [
          activity(20, {
            kind: 'stage_change',
            description: 'Moved from Proposal to Negotiation',
            occurred_at: hoursAgo(2),
            contact_id: null,
            deal_id: 5,
            deal_name: 'Store rollout, 40 sites',
            organization_name: 'Bluestem Retail',
            created_by: { id: 'user-leo', name: 'Leo Martins' },
          }),
          activity(21, { kind: 'call', description: 'Walked the COO through the plan', occurred_at: hoursAgo(26) }),
        ],
      }),
    )
    const entries = within(panel('Recent activity')).getAllByRole('listitem')
    expect(entries[0]).toHaveTextContent('Moved from Proposal to Negotiation')
    expect(entries[0]).toHaveTextContent('Store rollout, 40 sites · Bluestem Retail')
    expect(entries[0]).toHaveTextContent('2 hr ago')
    expect(entries[0]).toHaveTextContent('by Leo Martins')
    expect(entries[1]).toHaveTextContent('by Maya Ito')
    expect(within(entries[1]!).getByRole('link', { name: 'Dana Whitfield' })).toHaveAttribute('href', '/contacts/1')
  })

  it('says when nothing has happened yet', async () => {
    await showDashboard()
    expect(panel('Recent activity')).toHaveTextContent('Nothing has happened yet.')
  })
})
