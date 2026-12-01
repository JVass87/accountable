import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { activity, contact, organization, user } from '../test-utils'
import { deal, renderApp, reply, writes } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const meridian = organization(1, 'Meridian Logistics')
const dana = contact(10, 'Dana Whitfield', meridian)
const platform = deal(7, 'Platform subscription, 3 years', meridian, dana, {
  stage: 'proposal',
  value_usd: 48000,
  probability: 50,
  expected_revenue: 24000,
  close_date: '2026-12-20',
})
const late = deal(8, 'Route planning', meridian, dana, { stage: 'qualified', close_date: '2026-11-02', is_late: true })
const won = deal(9, 'Support renewal', meridian, dana, { stage: 'won', close_date: '2026-11-10' })

const seed = { organizations: [meridian], contacts: [dana], deals: [platform, late, won] }

const region = (name: string) => within(screen.getByRole('region', { name }))
/** A label and its value, as they read together in the band or the details. */
const pair = (label: string, inside: ReturnType<typeof within>) => inside.getByText(label).parentElement!
const band = () => within(screen.getByRole('banner'))
const stageButton = (name: string) => region('Stage').getByRole('button', { name })

describe('DealPage', () => {
  it('shows its figures in the band', () => {
    renderApp('/deals/7', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Platform subscription, 3 years' })).toBeInTheDocument()
    expect(pair('Value', band())).toHaveTextContent('$48,000')
    expect(pair('Probability', band())).toHaveTextContent('50%')
    expect(pair('Expected revenue', band())).toHaveTextContent('$24,000')
    expect(pair('Expected close', band())).toHaveTextContent('Dec 20, 2026')
    expect(pair('Expected close', band())).not.toHaveTextContent('Late')
  })

  it('shows its details, with its organization and main contact as links', () => {
    renderApp('/deals/7', { seed })
    const details = region('Details')
    expect(pair('Stage', details)).toHaveTextContent('Proposal')
    expect(details.getByRole('link', { name: 'Meridian Logistics' })).toHaveAttribute('href', '/organizations/1')
    expect(details.getByRole('link', { name: 'Dana Whitfield' })).toHaveAttribute('href', '/contacts/10')
    expect(pair('Close date', details)).toHaveTextContent('Dec 20, 2026')
    expect(pair('Close date', details)).not.toHaveTextContent('Late')
  })

  it('says when it’s late', () => {
    renderApp('/deals/8', { seed })
    expect(pair('Expected close', band())).toHaveTextContent('Nov 2, 2026Late')
    expect(pair('Close date', region('Details'))).toHaveTextContent('Nov 2, 2026Late')
  })

  it('calls the close date of a won deal Closed', () => {
    renderApp('/deals/9', { seed })
    expect(pair('Closed', band())).toHaveTextContent('Nov 10, 2026')
  })

  it('shows the six stages in order, with its own pressed', () => {
    renderApp('/deals/7', { seed })
    const stages = region('Stage').getAllByRole('button')
    expect(stages.map((b) => b.textContent)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'])
    expect(stageButton('Proposal')).toHaveAttribute('aria-pressed', 'true')
    expect(stageButton('New')).toHaveAttribute('aria-pressed', 'false')
  })

  it('moves to the stage clicked', async () => {
    const { sent } = renderApp('/deals/7', {
      seed,
      routes: { 'PATCH /api/deals/7': { ...platform, stage: 'negotiation', new_customer_name: null } },
    })
    await user().click(stageButton('Negotiation'))
    expect(await screen.findByText('Moved to Negotiation')).toBeInTheDocument()
    expect(writes(sent)).toEqual([{ method: 'PATCH', path: '/api/deals/7', body: { stage: 'negotiation' } }])
  })

  it('says when a win makes the main contact a customer', async () => {
    renderApp('/deals/7', {
      seed,
      routes: { 'PATCH /api/deals/7': { ...platform, stage: 'won', new_customer_name: 'Dana Whitfield' } },
    })
    await user().click(stageButton('Won'))
    expect(await screen.findByText('Marked as won. Dana Whitfield is now a customer.')).toBeInTheDocument()
  })

  it('says why when the backend refuses the move', async () => {
    renderApp('/deals/7', {
      seed,
      routes: { 'PATCH /api/deals/7': () => reply(409, { detail: 'This deal was changed elsewhere.', fields: {} }) },
    })
    await user().click(stageButton('Lost'))
    expect(await screen.findByText('This deal was changed elsewhere.')).toBeInTheDocument()
    expect(stageButton('Lost')).toBeEnabled()
  })

  it('does nothing when its own stage is clicked', async () => {
    const { sent } = renderApp('/deals/7', { seed })
    await user().click(stageButton('Proposal'))
    expect(writes(sent)).toEqual([])
  })

  it('shows its timeline', async () => {
    renderApp('/deals/7', {
      seed,
      routes: {
        'GET /api/deals/7/timeline': [
          activity(1, { kind: 'stage_change', description: 'Moved from Qualified to Proposal', deal_id: 7 }),
        ],
      },
    })
    expect(await region('Timeline').findByText('Moved from Qualified to Proposal')).toBeInTheDocument()
  })

  it('opens its form, filled in, from Edit', async () => {
    renderApp('/deals/7', { seed })
    await user().click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Platform subscription, 3 years')
    expect(within(dialog).getByLabelText('Stage')).toHaveValue('proposal')
  })

  it('logs an activity on it', async () => {
    renderApp('/deals/7', { seed })
    await user().click(screen.getByRole('button', { name: 'Log activity' }))
    expect(screen.getByRole('dialog', { name: 'Log activity' })).toHaveAccessibleDescription(
      'On Platform subscription, 3 years',
    )
  })

  it('deletes it after asking, then goes to the Deals table', async () => {
    const { address, sent } = renderApp('/deals/7', {
      seed,
      routes: {
        'GET /api/deals/7/delete-check': { activities: 3 },
        'DELETE /api/deals/7': {},
        'GET /api/deals': [late, won],
      },
    })
    await user().click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Platform subscription, 3 years?' })
    expect(
      await within(dialog).findByText(
        "Delete Platform subscription, 3 years? This also deletes 3 activities. This can't be undone.",
      ),
    ).toBeInTheDocument()
    await user().click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Deal deleted')).toBeInTheDocument()
    expect(address()).toBe('/deals')
    expect(await screen.findByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument()
    expect(writes(sent)).toEqual([{ method: 'DELETE', path: '/api/deals/7', body: undefined }])
  })

  it('says when the deal doesn’t exist any more', async () => {
    const { address, sent } = renderApp('/deals/99', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Deal not found' })).toBeInTheDocument()
    expect(screen.getByText("This deal doesn't exist any more.")).toBeInTheDocument()
    expect(sent).toEqual([])
    await user().click(screen.getByRole('link', { name: 'Go to Deals' }))
    expect(address()).toBe('/deals')
  })

  it('shows that it’s loading until the deals arrive', async () => {
    renderApp('/deals/9', { routes: { 'GET /api/deals': [won] } })
    expect(screen.getByRole('heading', { level: 1, name: 'Loading…' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Support renewal' })).toBeInTheDocument()
  })
})

describe('who added it', () => {
  it('says who added it, and nothing more until it has changed', () => {
    renderApp('/deals/7', { seed })
    expect(screen.getByTestId('added-by')).toHaveTextContent(/^Added by Maya Ito on Nov 1, 2026\.$/)
  })

  it('says who changed it last, once someone has', () => {
    const changed = {
      ...platform,
      updated_at: '2026-11-27T09:30:00Z',
      updated_by: { id: 'user-leo', name: 'Leo Martins' },
    }
    renderApp('/deals/7', { seed: { ...seed, deals: seed.deals.map((r) => (r.id === changed.id ? changed : r)) } })
    expect(screen.getByTestId('added-by')).toHaveTextContent(
      'Added by Maya Ito on Nov 1, 2026. Last changed by Leo Martins on Nov 27, 2026.',
    )
  })
})
