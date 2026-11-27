import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { contact, organization } from '../test-utils'
import { deal, renderApp } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const meridian = organization(1, 'Meridian Logistics')
const cobalt = organization(2, 'Cobalt Freight')
const dana = contact(10, 'Dana Whitfield', meridian)
const marcus = contact(12, 'Marcus Bell', cobalt)

const platform = deal(1, 'Platform subscription', meridian, dana, {
  stage: 'proposal',
  value_usd: 48000,
  probability: 50,
  expected_revenue: 24000,
  close_date: '2026-11-20',
  is_late: true,
})
const routes = deal(2, 'Route planning', meridian, dana, { stage: 'new', close_date: '2027-01-15' })
const fleet = deal(3, 'Fleet tracking', cobalt, marcus, { stage: 'new', close_date: '2026-12-10', value_usd: 96000 })
const renewal = deal(4, 'Renewal', cobalt, marcus, { stage: 'won', close_date: '2026-11-02', value_usd: 30000 })
const all = [platform, routes, fleet, renewal]

const renderPage = (url = '/deals', deals = all) =>
  renderApp(url, { seed: { organizations: [meridian, cobalt], contacts: [dana, marcus], deals } })

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent)

const row = (name: string) => within(screen.getByRole('row', { name: new RegExp(name) }))

describe('DealsPage', () => {
  it('starts sorted by stage, then close date', () => {
    renderPage()
    expect(screen.getByText('4 deals')).toBeInTheDocument()
    expect(names()).toEqual(['Fleet tracking', 'Route planning', 'Platform subscription', 'Renewal'])
  })

  it('shows each deal’s figures, links and stage', () => {
    renderPage()
    const platformRow = row('Platform subscription')
    expect(platformRow.getByRole('link', { name: 'Meridian Logistics' })).toHaveAttribute('href', '/organizations/1')
    expect(platformRow.getByRole('link', { name: 'Dana Whitfield' })).toHaveAttribute('href', '/contacts/10')
    expect(platformRow.getByRole('cell', { name: 'Proposal' })).toBeInTheDocument()
    expect(platformRow.getByRole('cell', { name: '$48,000' })).toBeInTheDocument()
    expect(platformRow.getByRole('cell', { name: '50%' })).toBeInTheDocument()
    expect(platformRow.getByRole('cell', { name: '$24,000' })).toBeInTheDocument()
  })

  it('marks a late deal’s close date with a Late pill', () => {
    renderPage()
    expect(row('Platform subscription').getByRole('cell', { name: /^Nov 20, 2026/ })).toHaveTextContent('Late')
    expect(row('Route planning').getByRole('cell', { name: /^Jan 15, 2027/ })).not.toHaveTextContent('Late')
  })

  it('sorts by a heading, reverses on a second click, and keeps the sort in the address', async () => {
    const { address } = renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Value' }))
    expect(names()).toEqual(['Fleet tracking', 'Platform subscription', 'Renewal', 'Route planning'])
    expect(address()).toBe('/deals?sort=-value')
    await userEvent.click(screen.getByRole('button', { name: 'Value' }))
    expect(names()).toEqual(['Route planning', 'Renewal', 'Platform subscription', 'Fleet tracking'])
    expect(address()).toBe('/deals?sort=value')
  })

  it('reverses the stage order on a click of Stage', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Stage' }))
    expect(names()[0]).toBe('Renewal')
  })

  it('searches the organization and main contact too', async () => {
    const { address } = renderPage()
    const search = screen.getByRole('searchbox', { name: 'Search deals' })
    await userEvent.type(search, 'cobalt')
    expect(names()).toEqual(['Fleet tracking', 'Renewal'])
    await userEvent.clear(search)
    await userEvent.type(search, 'dana')
    expect(names()).toEqual(['Route planning', 'Platform subscription'])
    expect(address()).toBe('/deals?q=dana')
  })

  it('says when nothing matches the search', async () => {
    renderPage()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search deals' }), 'acme')
    expect(screen.getByText('No deals match "acme".')).toBeInTheDocument()
  })

  it('opens a deal’s page when its row is clicked', async () => {
    const { address } = renderPage()
    await userEvent.click(row('Renewal').getByRole('cell', { name: 'Won' }))
    expect(address()).toBe('/deals/4')
    expect(screen.getByRole('heading', { level: 1, name: 'Renewal' })).toBeInTheDocument()
  })

  it('says when there are no deals yet', () => {
    renderPage('/deals', [])
    expect(screen.getByText('0 deals')).toBeInTheDocument()
    expect(screen.getByText('No deals yet. Add the first one.')).toBeInTheDocument()
  })

  it('counts a single deal in the singular', () => {
    renderPage('/deals', [renewal])
    expect(screen.getByText('1 deal')).toBeInTheDocument()
  })

  it('waits for the deals before counting them', async () => {
    renderApp('/deals', { routes: { 'GET /api/deals': [renewal] } })
    expect(screen.queryByText('1 deal')).not.toBeInTheDocument()
    expect(await screen.findByText('1 deal')).toBeInTheDocument()
  })

  it('opens an empty deal form from either Add deal button', async () => {
    renderPage()
    // The band's Add deal, on every page, and the table's own.
    const buttons = screen.getAllByRole('button', { name: 'Add deal' })
    expect(buttons).toHaveLength(2)
    for (const button of buttons) {
      await userEvent.click(button)
      const dialog = screen.getByRole('dialog', { name: 'Add deal' })
      expect(within(dialog).getByLabelText('Name')).toHaveValue('')
      expect(within(dialog).getByLabelText('Stage')).toHaveValue('new')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }
  })

  it('opens a deal’s form from Edit on its row', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Fleet tracking' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Fleet tracking')
    expect(within(dialog).getByLabelText('Value (USD)')).toHaveValue('96000')
  })

  it('asks before deleting a deal from its row', async () => {
    renderApp('/deals', {
      seed: { organizations: [meridian, cobalt], contacts: [dana, marcus], deals: all },
      routes: { 'GET /api/deals/3/delete-check': { activities: 1 } },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Delete Fleet tracking' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Fleet tracking?' })
    expect(
      await within(dialog).findByText("Delete Fleet tracking? This also deletes 1 activity. This can't be undone."),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
