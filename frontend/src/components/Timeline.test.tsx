import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addDays, todayDay } from '../lib/dates'
import { activity, renderWithData } from '../test-utils'
import { Timeline } from './Timeline'

const now = new Date()
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()
const daysAgo = (d: number) => {
  const date = new Date(now)
  date.setDate(date.getDate() - d)
  date.setHours(11, 0, 0, 0)
  return date.toISOString()
}
const today = todayDay()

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
      activity(4, { description: 'Finished', occurred_at: hoursAgo(4), follow_up_date: addDays(today, -1), follow_up_done: true }),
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
      activity(1, { kind: 'stage_change', description: 'Moved from Proposal to Negotiation', occurred_at: hoursAgo(1), contact_id: null, deal_id: 5, deal_name: 'Store rollout' }),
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
      activity(1, { description: 'On a deal', occurred_at: hoursAgo(1), contact_id: null, deal_id: 5, deal_name: 'Store rollout, 40 sites' }),
      activity(2, { description: 'With a contact', occurred_at: hoursAgo(2), contact_id: 3, contact_name: 'Sam Okafor' }),
    ]
    renderWithData(<Timeline entries={entries} showOn />)
    expect(screen.getByRole('link', { name: 'Store rollout, 40 sites' })).toHaveAttribute('href', '/deals/5')
    expect(screen.getByRole('link', { name: 'Sam Okafor' })).toHaveAttribute('href', '/contacts/3')
  })
})
