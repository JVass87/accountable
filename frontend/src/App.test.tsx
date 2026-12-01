import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STAGES } from './lib/stages'
import { deal, renderApp } from './pages/pages-test-helpers'
import { contact, organization, user } from './test-utils'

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
    await user().click(screen.getByRole('link', { name: 'Go to the dashboard' }))
    expect(address()).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })
})

describe('signed out', () => {
  it.each(['/', '/organizations', '/contacts/10', '/deals/7', '/pipeline', '/nowhere'])(
    'shows the sign-in screen at %s, and keeps the address',
    (url) => {
      const { address } = renderApp(url, { seed, signedIn: false })
      expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument()
      expect(address()).toBe(url)
    },
  )

  it('opens the page at that address after signing in', async () => {
    const token = { access_token: 'token-for-maya', expires_in: 86_400 }
    const { sent } = renderApp('/deals/7', { seed, signedIn: false, routes: { 'POST /api/testing/sign-in': token } })
    const form = within(screen.getByRole('form', { name: 'Sign in' }))
    await user().type(form.getByLabelText('Email'), 'maya.ito@example.com')
    await user().type(form.getByLabelText('Password'), 'teammate')
    await user().click(form.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Platform subscription, 3 years' })).toBeInTheDocument()
    expect(sent.find((request) => request.path === '/api/testing/sign-in')?.body).toEqual({
      email: 'maya.ito@example.com',
      password: 'teammate',
    })
  })
})
