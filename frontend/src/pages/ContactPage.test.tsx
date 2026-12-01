import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact } from '../api/types'
import { activity, contact, organization, user } from '../test-utils'
import { deal, renderApp, writes } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const meridian = organization(1, 'Meridian Logistics')
const dana: Contact = {
  ...contact(10, 'Dana Whitfield', meridian),
  job_title: 'Operations Director',
  email: 'dana@meridian.example',
  phone: '+1 555 0100',
  status: 'customer',
}
const raj = contact(11, 'Raj Mehta', meridian)
const platform = deal(30, 'Platform subscription', meridian, dana, {
  stage: 'negotiation',
  value_usd: 48000,
  close_date: '2026-12-20',
})
const routing = deal(31, 'Route planning', meridian, dana, { stage: 'won', value_usd: 20000 })
const pilot = deal(32, 'Pilot', meridian, dana, { stage: 'lost', value_usd: 5000 })
const theirs = deal(33, 'Fleet tracking', meridian, raj)

const seed = { organizations: [meridian], contacts: [dana, raj], deals: [platform, routing, pilot, theirs] }

const region = (name: string) => within(screen.getByRole('region', { name }))
/** A label and its value, as they read together in the band or the details. */
const pair = (label: string, inside: ReturnType<typeof within>) => inside.getByText(label).parentElement!
const band = () => within(screen.getByRole('banner'))

describe('ContactPage', () => {
  it('shows their details', () => {
    renderApp('/contacts/10', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Dana Whitfield' })).toBeInTheDocument()
    expect(band().getByText('Operations Director, Meridian Logistics')).toBeInTheDocument()
    const details = region('Details')
    expect(pair('Status', details)).toHaveTextContent('Customer')
    expect(pair('Job title', details)).toHaveTextContent('Operations Director')
    expect(details.getByRole('link', { name: 'Meridian Logistics' })).toHaveAttribute('href', '/organizations/1')
    expect(details.getByRole('link', { name: 'dana@meridian.example' })).toHaveAttribute(
      'href',
      'mailto:dana@meridian.example',
    )
    expect(pair('Phone', details)).toHaveTextContent('+1 555 0100')
  })

  it('shows their open deals, open pipeline and revenue won in the band', () => {
    renderApp('/contacts/10', { seed })
    expect(pair('Open deals', band())).toHaveTextContent('1')
    expect(pair('Open pipeline', band())).toHaveTextContent('$48,000')
    expect(pair('Revenue won', band())).toHaveTextContent('$20,000')
  })

  it('lists the deals where they’re the main contact', () => {
    renderApp('/contacts/10', { seed })
    const deals = region('Deals')
    const open = deals.getByRole('link', { name: 'Platform subscription' })
    expect(open).toHaveAttribute('href', '/deals/30')
    expect(open.closest('li')).toHaveTextContent('Negotiation')
    expect(open.closest('li')).toHaveTextContent('$48,000')
    expect(open.closest('li')).toHaveTextContent('Dec 20, 2026')
    expect(deals.getByRole('link', { name: 'Route planning' })).toBeInTheDocument()
    expect(deals.getByRole('link', { name: 'Pilot' })).toBeInTheDocument()
    expect(deals.queryByText('Fleet tracking')).not.toBeInTheDocument()
  })

  it('shows their timeline, saying what each entry is on', async () => {
    renderApp('/contacts/10', {
      seed,
      routes: {
        'GET /api/contacts/10/timeline': [
          activity(1, {
            kind: 'email',
            description: 'Sent the proposal',
            deal_id: 30,
            deal_name: 'Platform subscription',
          }),
        ],
      },
    })
    const timeline = region('Timeline')
    expect(await timeline.findByText('Sent the proposal')).toBeInTheDocument()
    expect(timeline.getByRole('link', { name: 'Platform subscription' })).toHaveAttribute('href', '/deals/30')
  })

  it('shows dashes and no deals for a contact with little on record', () => {
    renderApp('/contacts/11', { seed: { ...seed, deals: [] } })
    expect(band().getByText('Meridian Logistics')).toBeInTheDocument()
    const details = region('Details')
    expect(pair('Status', details)).toHaveTextContent('Lead')
    expect(pair('Job title', details)).toHaveTextContent('–')
    expect(pair('Email', details)).toHaveTextContent('–')
    expect(pair('Phone', details)).toHaveTextContent('–')
    expect(region('Deals').getByText('Not the main contact on any deal.')).toBeInTheDocument()
    expect(pair('Open deals', band())).toHaveTextContent('0')
  })

  it('opens their form, filled in, from Edit', async () => {
    renderApp('/contacts/10', { seed })
    await user().click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Dana Whitfield')
    expect(within(dialog).getByLabelText('Status')).toHaveValue('customer')
  })

  it('adds a deal with their organization and them as the main contact', async () => {
    renderApp('/contacts/10', { seed })
    await user().click(region('Deals').getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByLabelText('Organization')).toHaveValue('1')
    expect(within(dialog).getByLabelText('Main contact')).toHaveValue('10')
  })

  it('logs an activity on them', async () => {
    const { sent } = renderApp('/contacts/10', {
      seed,
      routes: { 'POST /api/activities': activity(5, { description: 'Called about renewal' }) },
    })
    await user().click(screen.getByRole('button', { name: 'Log activity' }))
    const dialog = screen.getByRole('dialog', { name: 'Log activity' })
    expect(dialog).toHaveAccessibleDescription('On Dana Whitfield')
    await user().type(within(dialog).getByLabelText('Description'), 'Called about renewal')
    await user().click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Activity logged')).toBeInTheDocument()
    expect(writes(sent)).toMatchObject([
      {
        method: 'POST',
        path: '/api/activities',
        body: { kind: 'note', description: 'Called about renewal', contact_id: 10, deal_id: null },
      },
    ])
  })

  it('deletes them after asking, then goes to the Contacts table', async () => {
    const { address, sent } = renderApp('/contacts/11', {
      seed: { ...seed, deals: [] },
      routes: {
        'GET /api/contacts/11/delete-check': { activities: 0, blocking_deals: [] },
        'DELETE /api/contacts/11': {},
        'GET /api/contacts': [dana],
      },
    })
    await user().click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Raj Mehta?' })
    expect(await within(dialog).findByText("Delete Raj Mehta? This can't be undone.")).toBeInTheDocument()
    await user().click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Contact deleted')).toBeInTheDocument()
    expect(address()).toBe('/contacts')
    expect(await screen.findByRole('heading', { level: 1, name: 'Contacts' })).toBeInTheDocument()
    expect(writes(sent)).toEqual([{ method: 'DELETE', path: '/api/contacts/11', body: undefined }])
  })

  it('says when the contact doesn’t exist any more', async () => {
    const { address, sent } = renderApp('/contacts/99', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Contact not found' })).toBeInTheDocument()
    expect(screen.getByText("This contact doesn't exist any more.")).toBeInTheDocument()
    expect(sent).toEqual([])
    await user().click(screen.getByRole('link', { name: 'Go to Contacts' }))
    expect(address()).toBe('/contacts')
  })

  it('shows that it’s loading until the contacts arrive', async () => {
    renderApp('/contacts/11', { routes: { 'GET /api/contacts': [raj], 'GET /api/deals': [theirs] } })
    expect(screen.getByRole('heading', { level: 1, name: 'Loading…' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Raj Mehta' })).toBeInTheDocument()
    expect(await region('Deals').findByRole('link', { name: 'Fleet tracking' })).toBeInTheDocument()
  })

  it('shows the contact while the deals are still loading', () => {
    renderApp('/contacts/10', {
      seed: { organizations: [meridian], contacts: [dana, raj] },
      routes: { 'GET /api/deals': () => new Promise(() => {}) },
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Dana Whitfield' })).toBeInTheDocument()
    expect(pair('Status', region('Details'))).toHaveTextContent('Customer')
  })
})

describe('who added it', () => {
  it('says who added it, and nothing more until it has changed', () => {
    renderApp('/contacts/10', { seed })
    expect(screen.getByTestId('added-by')).toHaveTextContent(/^Added by Maya Ito on Nov 1, 2026\.$/)
  })

  it('says who changed it last, once someone has', () => {
    const changed = { ...dana, updated_at: '2026-11-27T09:30:00Z', updated_by: { id: 'user-leo', name: 'Leo Martins' } }
    renderApp('/contacts/10', {
      seed: { ...seed, contacts: seed.contacts.map((r) => (r.id === changed.id ? changed : r)) },
    })
    expect(screen.getByTestId('added-by')).toHaveTextContent(
      'Added by Maya Ito on Nov 1, 2026. Last changed by Leo Martins on Nov 27, 2026.',
    )
  })
})
