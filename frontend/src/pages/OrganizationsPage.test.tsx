import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Organization } from '../api/types'
import { organization, user } from '../test-utils'
import { renderApp, writes } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const larkspur: Organization = {
  ...organization(1, 'Larkspur Learning'),
  industry: 'Education',
  website: 'https://larkspur.example/',
  contact_count: 4,
  open_deal_count: 3,
  open_pipeline: 120000,
}
const meridian: Organization = {
  ...organization(2, 'Meridian Logistics'),
  industry: 'Logistics',
  contact_count: 2,
  open_deal_count: 1,
  open_pipeline: 48000,
}
const cobalt: Organization = { ...organization(3, 'Cobalt Freight'), contact_count: 1, open_pipeline: 9500 }
const all = [larkspur, meridian, cobalt]

const renderPage = (url = '/organizations', organizations = all, routes = {}) =>
  renderApp(url, { seed: { organizations }, routes })

/** The organizations' names, in the order the table shows them, read from the page: role queries over 50 rows are slow. */
const names = () => Array.from(document.querySelectorAll('tbody tr'), (row) => row.querySelector('td')?.textContent)

const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) })

/** Previous and Next, found beside the row count rather than among a 50-row page's own buttons, which is slow. */
const pager = () => within(screen.getByText(/^\d+–\d+ of \d+$/).parentElement!)

describe('OrganizationsPage', () => {
  it('lists the organizations by name, with their figures', () => {
    renderPage()
    expect(screen.getByText('3 organizations')).toBeInTheDocument()
    expect(names()).toEqual(['Cobalt Freight', 'Larkspur Learning', 'Meridian Logistics'])
    const lark = within(row('Larkspur Learning'))
    expect(lark.getByRole('cell', { name: 'Education' })).toBeInTheDocument()
    expect(lark.getByRole('cell', { name: '4' })).toBeInTheDocument()
    expect(lark.getByRole('cell', { name: '3' })).toBeInTheDocument()
    expect(lark.getByRole('cell', { name: '$120,000' })).toBeInTheDocument()
    expect(within(row('Cobalt Freight')).getAllByRole('cell', { name: '–' })).toHaveLength(2)
  })

  it('shows a website as its name, linking to the site in a new tab', () => {
    renderPage()
    const link = screen.getByRole('link', { name: 'larkspur.example' })
    expect(link).toHaveAttribute('href', 'https://larkspur.example/')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('opens an organization’s page when its row is clicked', async () => {
    const { address } = renderPage()
    await user().click(within(row('Meridian Logistics')).getByRole('cell', { name: 'Logistics' }))
    expect(address()).toBe('/organizations/2')
    expect(screen.getByRole('heading', { level: 1, name: 'Meridian Logistics' })).toBeInTheDocument()
  })

  it('searches as you type, and keeps the search in the address', async () => {
    const { address } = renderPage()
    await user().type(screen.getByRole('searchbox', { name: 'Search organizations' }), 'EDUC')
    expect(names()).toEqual(['Larkspur Learning'])
    expect(address()).toBe('/organizations?q=EDUC')
  })

  it('says when nothing matches the search', async () => {
    renderPage()
    await user().type(screen.getByRole('searchbox', { name: 'Search organizations' }), 'acme')
    expect(screen.getByText('No organizations match "acme".')).toBeInTheDocument()
  })

  it('sorts by a heading, reverses on a second click, and keeps the sort in the address', async () => {
    const { address } = renderPage()
    await user().click(screen.getByRole('button', { name: 'Open pipeline' }))
    expect(names()).toEqual(['Larkspur Learning', 'Meridian Logistics', 'Cobalt Freight'])
    expect(address()).toBe('/organizations?sort=-open_pipeline')
    await user().click(screen.getByRole('button', { name: 'Open pipeline' }))
    expect(names()).toEqual(['Cobalt Freight', 'Meridian Logistics', 'Larkspur Learning'])
    expect(address()).toBe('/organizations?sort=open_pipeline')
  })

  it('puts organizations without an industry last when sorting by it', async () => {
    renderPage()
    await user().click(screen.getByRole('button', { name: 'Industry' }))
    expect(names()).toEqual(['Larkspur Learning', 'Meridian Logistics', 'Cobalt Freight'])
  })

  it('comes back to the same view from the address, and after going Back', async () => {
    const { address, router } = renderPage('/organizations?q=i&sort=-name')
    expect(screen.getByRole('searchbox', { name: 'Search organizations' })).toHaveValue('i')
    expect(names()).toEqual(['Meridian Logistics', 'Larkspur Learning', 'Cobalt Freight'])
    await user().click(screen.getByRole('link', { name: 'Cobalt Freight' }))
    expect(address()).toBe('/organizations/3')
    await act(() => router.navigate(-1))
    expect(address()).toBe('/organizations?q=i&sort=-name')
    expect(names()).toEqual(['Meridian Logistics', 'Larkspur Learning', 'Cobalt Freight'])
  })

  it('shows 50 rows a page, with Previous and Next, keeping the page in the address', async () => {
    const many = Array.from({ length: 60 }, (_, i) => organization(i + 1, `Org ${String(i + 1).padStart(2, '0')}`))
    // It starts on the short second page, so only one of its three pages has 50 rows to draw.
    const { address } = renderPage('/organizations?page=2', many)
    expect(screen.getByText('51–60 of 60')).toBeInTheDocument()
    expect(names()[0]).toBe('Org 51')
    expect(pager().getByRole('button', { name: 'Next' })).toBeDisabled()

    await user().click(pager().getByRole('button', { name: 'Previous' }))
    expect(address()).toBe('/organizations')
    expect(names()).toHaveLength(50)
    expect(names()[0]).toBe('Org 01')
    expect(pager().getByRole('button', { name: 'Previous' })).toBeDisabled()

    await user().click(pager().getByRole('button', { name: 'Next' }))
    expect(address()).toBe('/organizations?page=2')
  })

  it('says when there are no organizations yet', () => {
    renderPage('/organizations', [])
    expect(screen.getByText('0 organizations')).toBeInTheDocument()
    expect(screen.getByText('No organizations yet. Add the first one.')).toBeInTheDocument()
  })

  it('counts a single organization in the singular', () => {
    renderPage('/organizations', [larkspur])
    expect(screen.getByText('1 organization')).toBeInTheDocument()
  })

  it('waits for the organizations before saying there are none', async () => {
    renderApp('/organizations', { routes: { 'GET /api/organizations': [] } })
    expect(screen.queryByText('No organizations yet. Add the first one.')).not.toBeInTheDocument()
    expect(await screen.findByText('No organizations yet. Add the first one.')).toBeInTheDocument()
    expect(screen.getByText('0 organizations')).toBeInTheDocument()
  })

  it('opens an empty form from Add organization, which Cancel closes', async () => {
    renderPage()
    await user().click(screen.getByRole('button', { name: 'Add organization' }))
    const dialog = screen.getByRole('dialog', { name: 'Add organization' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('')
    await user().click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('edits an organization from its row', async () => {
    const { sent } = renderPage('/organizations', all, {
      'PATCH /api/organizations/1': { ...larkspur, name: 'Larkspur Academy' },
    })
    await user().click(screen.getByRole('button', { name: 'Edit Larkspur Learning' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' })
    const name = within(dialog).getByLabelText('Name')
    expect(name).toHaveValue('Larkspur Learning')
    await user().clear(name)
    await user().type(name, 'Larkspur Academy')
    await user().click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Organization saved')).toBeInTheDocument()
    expect(writes(sent)).toEqual([
      {
        method: 'PATCH',
        path: '/api/organizations/1',
        body: { name: 'Larkspur Academy', website: 'https://larkspur.example/', industry: 'Education', notes: null },
      },
    ])
  })

  it('deletes an organization from its row, after saying what else goes with it', async () => {
    const { sent } = renderPage('/organizations', all, {
      'GET /api/organizations/1/delete-check': { contacts: 4, deals: 3, activities: 27 },
      'DELETE /api/organizations/1': {},
      'GET /api/organizations': [meridian, cobalt],
    })
    await user().click(screen.getByRole('button', { name: 'Delete Larkspur Learning' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Larkspur Learning?' })
    expect(
      await within(dialog).findByText(
        "Delete Larkspur Learning? This also deletes 4 contacts, 3 deals and 27 activities. This can't be undone.",
      ),
    ).toBeInTheDocument()
    await user().click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Organization deleted')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(names()).toEqual(['Cobalt Freight', 'Meridian Logistics'])
    expect(writes(sent)).toEqual([{ method: 'DELETE', path: '/api/organizations/1', body: undefined }])
  })
})
