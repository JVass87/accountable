import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deal, renderApp } from '../pages/pages-test-helpers'
import { contact, organization, user } from '../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
})

const larkspur = organization(1, 'Larkspur Learning')
const meridian = organization(2, 'Meridian Logistics')
const dana = contact(10, 'Dana Whitfield', meridian)
const platform = deal(7, 'Platform subscription', meridian, dana, { stage: 'proposal' })
const many = Array.from({ length: 7 }, (_, i) => contact(20 + i, `Sam ${String.fromCharCode(65 + i)}`, larkspur))
const lists = { organizations: [larkspur, meridian], contacts: [dana, ...many], deals: [platform] }

/** The app on the dashboard, with the three lists answered by the fake backend. */
function renderSearch() {
  return renderApp('/', {
    routes: {
      'GET /api/organizations': lists.organizations,
      'GET /api/contacts': lists.contacts,
      'GET /api/deals': lists.deals,
    },
  })
}

const field = () => screen.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
const options = () => within(screen.getByRole('listbox', { name: 'Matches' })).getAllByRole('option')

describe('SearchField', () => {
  it('is a combo box named for what it searches, with "Search" as its placeholder', () => {
    renderSearch()
    expect(field()).toHaveAttribute('placeholder', 'Search')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows matches from the first character, grouped, with each one’s organization and stage', async () => {
    renderSearch()
    await user().type(field(), 'm')
    const groups = await screen.findAllByRole('group')
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Organizations', 'Contacts', 'Deals'])
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    expect(within(groups[0]!).getByRole('option')).toHaveTextContent('Meridian Logistics')
    expect(within(groups[2]!).getByRole('option')).toHaveTextContent(
      'Platform subscriptionMeridian Logistics · Proposal',
    )
  })

  it('announces how many there are', async () => {
    renderSearch()
    await user().type(field(), 'dana')
    expect(await screen.findByRole('status')).toHaveTextContent('1 match')
  })

  it('opens a match when it’s clicked, and empties the field', async () => {
    const { address } = renderSearch()
    await user().type(field(), 'WHITF')
    await user().click(await screen.findByRole('option', { name: /Dana Whitfield/ }))
    expect(address()).toBe('/contacts/10')
    expect(field()).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('moves through the matches with Up and Down, and opens one with Enter', async () => {
    const { address } = renderSearch()
    await user().type(field(), 'i')
    await screen.findByRole('listbox')
    // Larkspur Learning and Meridian Logistics, then Dana Whitfield, then Platform subscription.
    await user().keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}')
    expect(options()[2]).toHaveTextContent('Dana Whitfield')
    expect(options()[2]).toHaveAttribute('aria-selected', 'true')
    expect(field()).toHaveAttribute('aria-activedescendant', options()[2]!.id)
    await user().keyboard('{Enter}')
    expect(address()).toBe('/contacts/10')
  })

  it('closes the matches on the first Escape, and empties the field on the second', async () => {
    renderSearch()
    await user().type(field(), 'dana')
    await screen.findByRole('listbox')
    await user().keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(field()).toHaveValue('dana')
    await user().keyboard('{Escape}')
    expect(field()).toHaveValue('')
  })

  it('ends a long group with "See all", which opens the table searched', async () => {
    const { address } = renderSearch()
    await user().type(field(), 'sam')
    const contacts = within(await screen.findByRole('group', { name: 'Contacts' }))
    expect(contacts.getAllByRole('option')).toHaveLength(6)
    await user().click(contacts.getByRole('option', { name: 'See all 7 contacts' }))
    expect(address()).toBe('/contacts?q=sam')
  })

  it('says when nothing matches', async () => {
    renderSearch()
    await user().type(field(), 'acme')
    expect(await screen.findByText('No matches for "acme".', { selector: 'p' })).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('No matches for "acme".')
  })

  it('fetches the three lists again each time it gets the focus', async () => {
    const { sent, queryClient } = renderSearch()
    const fetched = (list: string) => sent.filter((request) => request.path === `/api/${list}`).length
    // What the page loads when it opens has arrived, as it has long since when someone searches.
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    const before = ['organizations', 'contacts', 'deals'].map(fetched)
    await user().type(field(), 'dana')
    await screen.findByRole('option', { name: /Dana Whitfield/ })
    await waitFor(() => expect(['organizations', 'contacts', 'deals'].map(fetched)).toEqual(before.map((n) => n + 1)))

    await user().keyboard('{Escape}{Escape}')
    field().blur()
    await user().type(field(), 'dana')
    await screen.findByRole('option', { name: /Dana Whitfield/ })
    await waitFor(() => expect(['organizations', 'contacts', 'deals'].map(fetched)).toEqual(before.map((n) => n + 2)))
  })
})
