import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { format } from 'date-fns'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../pages/pages-test-helpers'
import { contact, organization } from '../test-utils'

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
    await userEvent.click(sections().getByRole('link', { name: 'Organizations' }))
    expect(address()).toBe('/organizations')
    expect(screen.getByRole('heading', { level: 1, name: 'Organizations' })).toBeInTheDocument()
    expect(sections().getByRole('link', { name: 'Organizations' })).toHaveAttribute('aria-current', 'page')
    expect(sections().getByRole('link', { name: 'Contacts' })).not.toHaveAttribute('aria-current')
  })

  it('goes to the dashboard from the logo', async () => {
    const { address } = renderApp('/contacts', { seed })
    await userEvent.click(screen.getByRole('link', { name: 'Accountable, go to the dashboard' }))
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

  it('shows today’s date in the band', () => {
    renderApp('/contacts', { seed })
    const today = new Date()
    const date = within(screen.getByRole('banner')).getByText(format(today, 'EEE, MMM d, yyyy'))
    expect(date).toHaveAttribute('datetime', format(today, 'yyyy-MM-dd'))
  })

  it('has the Dark mode button in the band on every page', async () => {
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
      expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Dark mode' })).toBeInTheDocument()
    }
  })

  it('opens an empty deal form from the band’s Add deal', async () => {
    renderApp('/contacts', { seed })
    await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'Add deal' })
    expect(within(dialog).getByLabelText('Organization')).toHaveValue('')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
