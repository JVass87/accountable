import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STAGES } from './lib/stages'
import { deal, renderApp } from './pages/pages-test-helpers'
import { contact, organization } from './test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
})

const larkspur = organization(1, 'Larkspur Learning')
const dana = contact(10, 'Dana Whitfield', larkspur)
const platform = deal(7, 'Platform subscription, 3 years', larkspur, dana, { stage: 'proposal', probability: 50 })
const pipeline = { columns: STAGES.map((s) => ({ stage: s.key, deals: s.key === 'proposal' ? [platform] : [] })) }
const seed = { organizations: [larkspur], contacts: [dana], deals: [platform], pipeline }

describe('App', () => {
  it.each([
    ['/', 'Dashboard'],
    ['/organizations', 'Organizations'],
    ['/organizations/1', 'Larkspur Learning'],
    ['/contacts', 'Contacts'],
    ['/contacts/10', 'Dana Whitfield'],
    ['/deals', 'Deals'],
    ['/deals/7', 'Platform subscription, 3 years'],
    ['/pipeline', 'Pipeline'],
  ])('shows the page for %s', (url, title) => {
    renderApp(url, { seed })
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it('shows the pipeline’s cards with their probability and each column’s count', () => {
    renderApp('/pipeline', { seed })
    const column = screen.getByRole('region', { name: 'Proposal column' })
    expect(column).toHaveTextContent('Platform subscription, 3 years')
    expect(column).toHaveTextContent('50%')
    expect(column).toHaveTextContent('1 deal')
  })

  it('says when there is no page at an address, with a way back to the dashboard', async () => {
    const { address } = renderApp('/nowhere', { seed })
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText("There's no page at this address.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Go to the dashboard' }))
    expect(address()).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })
})
