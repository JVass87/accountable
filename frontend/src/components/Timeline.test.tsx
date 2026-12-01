import { screen, within } from '@testing-library/react'
import { Toaster, toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Activity } from '../api/types'
import { addDays } from '../lib/dates'
import { activity, renderWithData, user } from '../test-utils'
import { Timeline } from './Timeline'

// 3 PM in Paris, the team's time zone: the day headings don't depend on when or where the tests run.
const now = new Date('2026-11-27T14:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  toast.dismiss() // so the next test's Toaster doesn't show this one's messages
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** Answers requests by method and path, such as "PATCH /api/activities/1", and keeps each one. */
function serve(routes: Record<string, () => Response>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${String(input)}`]
    return route ? route() : json(404, { detail: 'Not found.', fields: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    requests: () => fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`),
    bodyOf: (request: string) => {
      const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method} ${String(input)}` === request)
      return call ? JSON.parse(String(call[1]?.body)) : undefined
    },
  }
}

function renderTimeline(entries: Activity[]) {
  return renderWithData(
    <>
      <Timeline entries={entries} />
      <Toaster />
    </>,
  )
}

const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()
/** Noon in Paris, `d` days ago. */
const daysAgo = (d: number) => new Date(Date.UTC(2026, 10, 27 - d, 11, 0)).toISOString()
const today = '2026-11-27'

describe('Timeline', () => {
  it('groups entries under day headings, newest first', () => {
    const entries = [
      activity(1, { description: 'Just now', occurred_at: new Date(now.getTime() - 60_000).toISOString() }),
      activity(2, { description: 'Yesterday morning', occurred_at: daysAgo(1) }),
      activity(3, { description: 'Long ago', occurred_at: '2026-01-20T12:00:00Z' }),
    ]
    renderWithData(<Timeline entries={entries} />)
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings).toEqual(['Today', 'Yesterday', 'Jan 20, 2026'])
  })

  it('shows each follow-up’s state', () => {
    const entries = [
      activity(1, { description: 'Overdue', occurred_at: hoursAgo(1), follow_up_date: addDays(today, -3) }),
      activity(2, { description: 'Book the kickoff', occurred_at: hoursAgo(2), follow_up_date: today }),
      activity(3, { description: 'Later', occurred_at: hoursAgo(3), follow_up_date: '2099-12-02' }),
      activity(4, {
        description: 'Finished',
        occurred_at: hoursAgo(4),
        follow_up_date: addDays(today, -1),
        follow_up_done: true,
      }),
    ]
    renderWithData(<Timeline entries={entries} />)
    const entry = (text: string) => screen.getByText(text).closest('li')!
    expect(within(entry('Overdue')).getByText('3 days overdue')).toBeInTheDocument()
    expect(within(entry('Book the kickoff')).getByText('Due today')).toBeInTheDocument()
    expect(within(entry('Later')).getByText('Due Dec 2')).toBeInTheDocument()
    expect(within(entry('Finished')).getByText('Done')).toBeInTheDocument()
    expect(within(entry('Overdue')).getByRole('button', { name: 'Mark done' })).toBeInTheDocument()
    expect(within(entry('Finished')).getByRole('button', { name: 'Mark not done' })).toBeInTheDocument()
  })

  it('has no Edit or Delete on stage changes', () => {
    const entries = [
      activity(1, {
        kind: 'stage_change',
        description: 'Moved from Proposal to Negotiation',
        occurred_at: hoursAgo(1),
        contact_id: null,
        deal_id: 5,
        deal_name: 'Store rollout',
      }),
      activity(2, { kind: 'call', description: 'Walked the COO through the rollout plan.', occurred_at: hoursAgo(2) }),
    ]
    renderWithData(<Timeline entries={entries} />)
    const stageChange = screen.getByText('Moved from Proposal to Negotiation').closest('li')!
    expect(within(stageChange).queryByRole('button', { name: /Edit|Delete/ })).not.toBeInTheDocument()
    const call = screen.getByText('Walked the COO through the rollout plan.').closest('li')!
    expect(within(call).getByRole('button', { name: /^Edit activity/ })).toBeInTheDocument()
    expect(within(call).getByRole('button', { name: /^Delete activity/ })).toBeInTheDocument()
  })

  it('says what each entry is on, when asked', () => {
    const entries = [
      activity(1, {
        description: 'On a deal',
        occurred_at: hoursAgo(1),
        contact_id: null,
        deal_id: 5,
        deal_name: 'Store rollout, 40 sites',
      }),
      activity(2, {
        description: 'With a contact',
        occurred_at: hoursAgo(2),
        contact_id: 3,
        contact_name: 'Sam Okafor',
      }),
    ]
    renderWithData(<Timeline entries={entries} showOn />)
    expect(screen.getByRole('link', { name: 'Store rollout, 40 sites' })).toHaveAttribute('href', '/deals/5')
    expect(screen.getByRole('link', { name: 'Sam Okafor' })).toHaveAttribute('href', '/contacts/3')
  })

  it('says when it is loading', () => {
    renderWithData(<Timeline entries={undefined} loading />)
    expect(screen.getByText('Loading the timeline…')).toBeInTheDocument()
  })

  it('says when nothing has happened yet', () => {
    renderWithData(<Timeline entries={[]} />)
    expect(screen.getByText('Nothing has happened here yet.')).toBeInTheDocument()
  })

  it('can say something else when it is empty', () => {
    renderWithData(<Timeline entries={undefined} emptyMessage="No activity on this deal yet." />)
    expect(screen.getByText('No activity on this deal yet.')).toBeInTheDocument()
  })

  it('shows the type of each entry', () => {
    const entries = [
      activity(1, { kind: 'call', occurred_at: hoursAgo(1) }),
      activity(2, { kind: 'email', occurred_at: hoursAgo(2) }),
      activity(3, { kind: 'note', occurred_at: hoursAgo(3) }),
      activity(4, { kind: 'stage_change', occurred_at: hoursAgo(4) }),
    ]
    renderWithData(<Timeline entries={entries} />)
    const types = screen
      .getAllByTestId('timeline-entry')
      .map((entry) => within(entry).getByText(/^(Call|Email|Note|Stage change)$/).textContent)
    expect(types).toEqual(['Call', 'Email', 'Note', 'Stage change'])
  })

  it('says nothing of what an entry is on when it is on neither a deal nor a contact', () => {
    const entries = [activity(1, { occurred_at: hoursAgo(1), contact_id: null, contact_name: null })]
    renderWithData(<Timeline entries={entries} showOn />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('marks a follow-up done, and says so', async () => {
    const entry = activity(1, { description: 'Book the kickoff', occurred_at: hoursAgo(1), follow_up_date: today })
    const { bodyOf } = serve({ 'PATCH /api/activities/1': () => json(200, { ...entry, follow_up_done: true }) })
    renderTimeline([entry])
    await user().click(screen.getByRole('button', { name: 'Mark done' }))
    expect(await screen.findByText('Follow-up marked done')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/activities/1')).toEqual({ follow_up_done: true })
  })

  it('marks a follow-up not done again, and says so', async () => {
    const entry = activity(1, { occurred_at: hoursAgo(1), follow_up_date: today, follow_up_done: true })
    const { bodyOf } = serve({ 'PATCH /api/activities/1': () => json(200, { ...entry, follow_up_done: false }) })
    renderTimeline([entry])
    await user().click(screen.getByRole('button', { name: 'Mark not done' }))
    expect(await screen.findByText('Follow-up marked not done')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/activities/1')).toEqual({ follow_up_done: false })
  })

  it("says why a follow-up couldn't be marked", async () => {
    const entry = activity(1, { occurred_at: hoursAgo(1), follow_up_date: today })
    serve({ 'PATCH /api/activities/1': () => json(404, { detail: "That activity doesn't exist any more." }) })
    renderTimeline([entry])
    await user().click(screen.getByRole('button', { name: 'Mark done' }))
    expect(await screen.findByText("That activity doesn't exist any more.")).toBeInTheDocument()
  })

  it('edits an activity in the activity form', async () => {
    const entry = activity(1, { kind: 'call', description: 'Intro call', occurred_at: hoursAgo(1) })
    const { bodyOf } = serve({ 'PATCH /api/activities/1': () => json(200, entry) })
    renderTimeline([entry])
    await user().click(screen.getByRole('button', { name: 'Edit activity: Intro call' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit activity' })
    expect(within(dialog).getByLabelText('Description')).toHaveValue('Intro call')
    await user().type(within(dialog).getByLabelText('Description'), ' with Dana')
    await user().click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Activity saved')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/activities/1')).toMatchObject({ kind: 'call', description: 'Intro call with Dana' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deletes an activity after asking', async () => {
    const entry = activity(1, { description: 'Intro call', occurred_at: hoursAgo(1) })
    const { requests } = serve({ 'DELETE /api/activities/1': () => new Response(null, { status: 204 }) })
    renderTimeline([entry])
    await user().click(screen.getByRole('button', { name: 'Delete activity: Intro call' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete this activity?' })
    await user().click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Activity deleted')).toBeInTheDocument()
    expect(requests()).toEqual(['DELETE /api/activities/1'])
  })
})

describe('who added each entry', () => {
  it('follows its time, and on a stage change is whoever moved the deal', () => {
    renderTimeline([
      activity(1, { kind: 'call', description: 'Intro call', occurred_at: '2026-11-27T13:05:00Z' }),
      activity(2, {
        kind: 'stage_change',
        description: 'Moved from Proposal to Won',
        occurred_at: '2026-11-27T12:00:00Z',
        created_by: { id: 'user-leo', name: 'Leo Martins' },
      }),
    ])
    const [call, move] = screen.getAllByTestId('timeline-entry')
    expect(call).toHaveTextContent('Call2:05 PMby Maya Ito')
    expect(move).toHaveTextContent('by Leo Martins')
  })
})
