import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../pages/pages-test-helpers'
import { contact, organization, user } from '../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
})

const meridian = organization(1, 'Meridian Logistics')
const seed = { organizations: [meridian], contacts: [contact(10, 'Dana Whitfield', meridian)], deals: [] }

const sections = () => within(screen.getByRole('navigation', { name: 'Sections' }))

describe('Layout', () => {
  it('shows the five sections in order', () => {
    renderApp('/contacts', { seed })
    expect(
      sections()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline'])
  })

  it('marks the section you’re in, including on a record’s page', () => {
    renderApp('/contacts/10', { seed })
    expect(sections().getByRole('link', { name: 'Contacts' })).toHaveAttribute('aria-current', 'page')
    expect(sections().getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })

  it('goes to a section when its tab is clicked', async () => {
    const { address } = renderApp('/contacts', { seed })
    await user().click(sections().getByRole('link', { name: 'Organizations' }))
    expect(address()).toBe('/organizations')
    expect(screen.getByRole('heading', { level: 1, name: 'Organizations' })).toBeInTheDocument()
    expect(sections().getByRole('link', { name: 'Organizations' })).toHaveAttribute('aria-current', 'page')
    expect(sections().getByRole('link', { name: 'Contacts' })).not.toHaveAttribute('aria-current')
  })

  it('goes to the dashboard from the logo', async () => {
    const { address } = renderApp('/contacts', { seed })
    await user().click(screen.getByRole('link', { name: 'Accountable, go to the dashboard' }))
    expect(address()).toBe('/')
    expect(sections().getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows how many follow-ups are overdue on the Dashboard tab', async () => {
    renderApp('/contacts', { seed, routes: { 'GET /api/dashboard': { overdue_count: 3 } } })
    const dashboard = sections().getByRole('link', { name: /^Dashboard/ })
    await waitFor(() => expect(dashboard).toHaveAccessibleName('Dashboard 3 overdue follow-ups'))
  })

  it('says “follow-up” for a single overdue one', async () => {
    renderApp('/contacts', { seed, routes: { 'GET /api/dashboard': { overdue_count: 1 } } })
    const dashboard = sections().getByRole('link', { name: /^Dashboard/ })
    await waitFor(() => expect(dashboard).toHaveTextContent(/1 overdue follow-up$/))
  })

  it('shows the team’s date in the band, wherever this computer is', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    vi.useFakeTimers({ toFake: ['Date'] })
    // 3:30 PM on Friday in Los Angeles is already half past midnight on Saturday in Paris.
    vi.setSystemTime(new Date('2026-11-27T23:30:00Z'))
    renderApp('/contacts', { seed })
    const date = within(screen.getByRole('banner')).getByText('Sat, Nov 28, 2026')
    expect(date).toHaveAttribute('datetime', '2026-11-28')
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('has the search field and the menu button in the band on every page, and no dark mode button', async () => {
    const { router } = renderApp('/', { seed })
    for (const path of [
      '/',
      '/organizations',
      '/organizations/1',
      '/contacts',
      '/contacts/10',
      '/deals',
      '/pipeline',
      '/nowhere',
    ]) {
      await act(() => router.navigate(path))
      const band = within(screen.getByRole('banner'))
      expect(band.getByRole('combobox', { name: 'Search organizations, contacts and deals' })).toBeInTheDocument()
      expect(band.getByRole('button', { name: 'Menu for Maya Ito' })).toHaveTextContent('MI')
      expect(band.queryByRole('button', { name: 'Dark mode' })).not.toBeInTheDocument()
    }
  })

  it('opens an empty deal form from the band’s Add deal', async () => {
    renderApp('/contacts', { seed })
    await user().click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByLabelText('Organization')).toHaveValue('')
    await user().click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
