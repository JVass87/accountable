import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact, Organization } from '../api/types'
import { activity, contact, organization, user } from '../test-utils'
import { deal, renderApp, writes } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const larkspur: Organization = {
  ...organization(1, 'Larkspur Learning'),
  industry: 'Education',
  website: 'https://larkspur.example/',
  notes: 'Renewal in spring.\nPrefers email.',
  open_pipeline: 80000,
}
const meridian = organization(2, 'Meridian Logistics')
const cobalt = organization(3, 'Cobalt Freight')
const hana: Contact = { ...contact(20, 'Hana Sato', larkspur), job_title: 'Head of IT', status: 'qualified' }
const omar = contact(21, 'Omar Haddad', larkspur)
const dana = contact(10, 'Dana Whitfield', meridian)
const lms = deal(30, 'Learning platform', larkspur, hana, {
  stage: 'proposal',
  value_usd: 80000,
  expected_revenue: 40000,
  close_date: '2026-11-20',
  is_late: true,
})
const renewal = deal(31, 'Support renewal', larkspur, omar, { stage: 'won', value_usd: 30000, expected_revenue: 30000 })
const routing = deal(32, 'Route planning', meridian, dana)

const seed = {
  organizations: [larkspur, meridian, cobalt],
  contacts: [hana, omar, dana],
  deals: [lms, renewal, routing],
}

const region = (name: string) => within(screen.getByRole('region', { name }))
/** A label and its value, as they read together in the band or the details. */
const pair = (label: string, inside: ReturnType<typeof within>) => inside.getByText(label).parentElement!

describe('OrganizationPage', () => {
  it('shows its details', () => {
    renderApp('/organizations/1', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Larkspur Learning' })).toBeInTheDocument()
    const details = region('Details')
    expect(pair('Industry', details)).toHaveTextContent('Education')
    const website = details.getByRole('link', { name: 'larkspur.example' })
    expect(website).toHaveAttribute('href', 'https://larkspur.example/')
    expect(website).toHaveAttribute('target', '_blank')
    expect(pair('Notes', details)).toHaveTextContent('Renewal in spring. Prefers email.')
  })

  it('shows its open pipeline, expected revenue and revenue won in the band', () => {
    renderApp('/organizations/1', { seed })
    const band = within(screen.getByRole('banner'))
    expect(pair('Open pipeline', band)).toHaveTextContent('$80,000')
    expect(pair('Expected revenue', band)).toHaveTextContent('$40,000')
    expect(pair('Revenue won', band)).toHaveTextContent('$30,000')
  })

  it('lists its contacts and its deals, each linking to its page', () => {
    renderApp('/organizations/1', { seed })
    const contacts = region('Contacts')
    expect(contacts.getByText('2 contacts')).toBeInTheDocument()
    expect(contacts.getByRole('link', { name: 'Hana Sato' })).toHaveAttribute('href', '/contacts/20')
    expect(contacts.getByText('Head of IT')).toBeInTheDocument()
    expect(contacts.getByRole('link', { name: 'Omar Haddad' })).toHaveAttribute('href', '/contacts/21')
    expect(contacts.queryByText('Dana Whitfield')).not.toBeInTheDocument()

    const deals = region('Deals')
    expect(deals.getByText('2 deals')).toBeInTheDocument()
    const late = deals.getByRole('link', { name: 'Learning platform' }).closest('li')!
    expect(late).toHaveTextContent('Hana Sato · Nov 20, 2026')
    expect(late).toHaveTextContent('$80,000')
    expect(late).toHaveTextContent('Proposal')
    expect(late).toHaveTextContent('Late')
    const won = deals.getByRole('link', { name: 'Support renewal' }).closest('li')!
    expect(won).toHaveTextContent('Won')
    expect(won).not.toHaveTextContent('Late')
    expect(deals.queryByText('Route planning')).not.toBeInTheDocument()
  })

  it('shows its timeline, saying what each entry is on', async () => {
    renderApp('/organizations/1', {
      seed,
      routes: {
        'GET /api/organizations/1/timeline': [
          activity(1, {
            kind: 'call',
            description: 'Walked through pricing',
            contact_id: 20,
            contact_name: 'Hana Sato',
          }),
        ],
      },
    })
    const timeline = region('Timeline')
    expect(timeline.getByText('Loading the timeline…')).toBeInTheDocument()
    expect(await timeline.findByText('Walked through pricing')).toBeInTheDocument()
    expect(timeline.getByRole('link', { name: 'Hana Sato' })).toHaveAttribute('href', '/contacts/20')
  })

  it('shows dashes and empty lists for an organization with nothing yet', () => {
    renderApp('/organizations/3', { seed })
    const details = region('Details')
    expect(pair('Industry', details)).toHaveTextContent('–')
    expect(pair('Website', details)).toHaveTextContent('–')
    expect(pair('Notes', details)).toHaveTextContent('–')
    expect(region('Contacts').getByText('0 contacts')).toBeInTheDocument()
    expect(region('Contacts').getByText('No contacts yet.')).toBeInTheDocument()
    expect(region('Deals').getByText('0 deals')).toBeInTheDocument()
    expect(region('Deals').getByText('No deals yet.')).toBeInTheDocument()
    expect(pair('Revenue won', within(screen.getByRole('banner')))).toHaveTextContent('$0')
  })

  it('counts a single contact and deal in the singular', () => {
    renderApp('/organizations/2', { seed })
    expect(region('Contacts').getByText('1 contact')).toBeInTheDocument()
    expect(region('Deals').getByText('1 deal')).toBeInTheDocument()
  })

  it('opens its form, filled in, from Edit', async () => {
    renderApp('/organizations/1', { seed })
    await user().click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Larkspur Learning')
    expect(within(dialog).getByLabelText('Website')).toHaveValue('https://larkspur.example/')
  })

  it('adds a contact with the organization filled in', async () => {
    renderApp('/organizations/1', { seed })
    await user().click(region('Contacts').getByRole('button', { name: 'Add contact' }))
    const dialog = screen.getByRole('dialog', { name: 'Add contact' })
    expect(within(dialog).getByLabelText('Organization')).toHaveValue('1')
    expect(within(dialog).getByLabelText('Name')).toHaveValue('')
  })

  it('adds a deal with the organization filled in', async () => {
    renderApp('/organizations/1', { seed })
    await user().click(region('Deals').getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByLabelText('Organization')).toHaveValue('1')
  })

  it('deletes it after asking, then goes to the Organizations table', async () => {
    const { address, sent } = renderApp('/organizations/1', {
      seed,
      routes: {
        'GET /api/organizations/1/delete-check': { contacts: 2, deals: 2, activities: 5 },
        'DELETE /api/organizations/1': {},
        'GET /api/organizations': [meridian, cobalt],
      },
    })
    await user().click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Larkspur Learning?' })
    expect(
      await within(dialog).findByText(
        "Delete Larkspur Learning? This also deletes 2 contacts, 2 deals and 5 activities. This can't be undone.",
      ),
    ).toBeInTheDocument()
    await user().click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Organization deleted')).toBeInTheDocument()
    expect(address()).toBe('/organizations')
    expect(await screen.findByRole('heading', { level: 1, name: 'Organizations' })).toBeInTheDocument()
    expect(writes(sent)).toEqual([{ method: 'DELETE', path: '/api/organizations/1', body: undefined }])
  })

  it('says when the organization doesn’t exist any more, without asking for its timeline', async () => {
    const { address, sent } = renderApp('/organizations/99', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Organization not found' })).toBeInTheDocument()
    expect(screen.getByText("This organization doesn't exist any more.")).toBeInTheDocument()
    expect(sent).toEqual([])
    await user().click(screen.getByRole('link', { name: 'Go to Organizations' }))
    expect(address()).toBe('/organizations')
  })

  it('shows that it’s loading until the organizations arrive', async () => {
    renderApp('/organizations/1', {
      routes: {
        'GET /api/organizations': [larkspur],
        'GET /api/contacts': [hana],
        'GET /api/deals': [],
      },
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Loading…' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Larkspur Learning' })).toBeInTheDocument()
    expect(await region('Contacts').findByText('1 contact')).toBeInTheDocument()
  })
})

describe('who added it', () => {
  it('says who added it, and nothing more until it has changed', () => {
    renderApp('/organizations/1', { seed })
    expect(screen.getByTestId('added-by')).toHaveTextContent(/^Added by Maya Ito on Nov 1, 2026\.$/)
  })

  it('says who changed it last, once someone has', () => {
    const changed = {
      ...larkspur,
      updated_at: '2026-11-27T09:30:00Z',
      updated_by: { id: 'user-leo', name: 'Leo Martins' },
    }
    renderApp('/organizations/1', {
      seed: { ...seed, organizations: seed.organizations.map((r) => (r.id === changed.id ? changed : r)) },
    })
    expect(screen.getByTestId('added-by')).toHaveTextContent(
      'Added by Maya Ito on Nov 1, 2026. Last changed by Leo Martins on Nov 27, 2026.',
    )
  })
})
