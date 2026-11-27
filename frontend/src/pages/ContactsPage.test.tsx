import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact } from '../api/types'
import { contact, organization } from '../test-utils'
import { renderApp } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const meridian = organization(1, 'Meridian Logistics')
const cobalt = organization(2, 'Cobalt Freight')
const dana: Contact = {
  ...contact(10, 'Dana Whitfield', meridian),
  job_title: 'Operations Director',
  email: 'dana@meridian.example',
  phone: '+1 555 0100',
  status: 'customer',
}
const raj: Contact = { ...contact(11, 'Raj Mehta', meridian), status: 'qualified' }
const marcus: Contact = { ...contact(12, 'Marcus Bell', cobalt), job_title: 'Buyer' }
const priya: Contact = { ...contact(13, 'Priya Raman', cobalt), email: 'priya@cobalt.example' }
const all = [dana, raj, marcus, priya]

const renderPage = (url = '/contacts', contacts = all) =>
  renderApp(url, { seed: { organizations: [meridian, cobalt], contacts, deals: [] } })

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent)

const row = (name: string) => within(screen.getByRole('row', { name: new RegExp(name) }))
const filter = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Filter by status' })).getByRole('button', { name })

describe('ContactsPage', () => {
  it('lists the contacts by name, with their details', () => {
    renderPage()
    expect(screen.getByText('4 contacts')).toBeInTheDocument()
    expect(names()).toEqual(['Dana Whitfield', 'Marcus Bell', 'Priya Raman', 'Raj Mehta'])
    const danaRow = row('Dana Whitfield')
    expect(danaRow.getByRole('cell', { name: 'Operations Director' })).toBeInTheDocument()
    expect(danaRow.getByRole('link', { name: 'Meridian Logistics' })).toHaveAttribute('href', '/organizations/1')
    expect(danaRow.getByRole('link', { name: 'dana@meridian.example' })).toHaveAttribute(
      'href',
      'mailto:dana@meridian.example',
    )
    expect(danaRow.getByRole('cell', { name: '+1 555 0100' })).toBeInTheDocument()
    expect(danaRow.getByRole('cell', { name: 'Customer' })).toBeInTheDocument()
    expect(row('Raj Mehta').getAllByRole('cell', { name: '–' })).toHaveLength(3)
  })

  it('filters by status, with each status’s count, and keeps the filter in the address', async () => {
    const { address } = renderPage('/contacts?page=2')
    expect(filter(/^All/)).toHaveTextContent('All4')
    expect(filter(/^Leads/)).toHaveTextContent('Leads2')
    expect(filter(/^Qualified/)).toHaveTextContent('Qualified1')
    expect(filter(/^Customers/)).toHaveTextContent('Customers1')
    expect(filter(/^All/)).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(filter(/^Leads/))
    expect(address()).toBe('/contacts?status=lead')
    expect(names()).toEqual(['Marcus Bell', 'Priya Raman'])
    expect(filter(/^Leads/)).toHaveAttribute('aria-pressed', 'true')
    expect(filter(/^All/)).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(filter(/^All/))
    expect(address()).toBe('/contacts')
    expect(names()).toHaveLength(4)
  })

  it('reads the status filter from the address', () => {
    renderPage('/contacts?status=qualified')
    expect(names()).toEqual(['Raj Mehta'])
    expect(filter(/^Qualified/)).toHaveAttribute('aria-pressed', 'true')
  })

  it('says when no contact has the chosen status yet', async () => {
    renderPage('/contacts', [raj, marcus])
    expect(filter(/^Customers/)).toHaveTextContent('Customers0')
    await userEvent.click(filter(/^Customers/))
    expect(screen.getByText('No contacts with this status yet.')).toBeInTheDocument()
  })

  it('sorts status in the order Lead, Qualified, Customer', async () => {
    const { address } = renderPage()
    const statuses = () => names().map((name) => all.find((c) => c.name === name)!.status)
    const leadFirst = ['lead', 'lead', 'qualified', 'customer']
    await userEvent.click(screen.getByRole('button', { name: 'Status' }))
    const order = statuses()
    expect([leadFirst, [...leadFirst].reverse()]).toContainEqual(order)
    await userEvent.click(screen.getByRole('button', { name: 'Status' }))
    expect(statuses()).toEqual([...order].reverse())
    expect(address()).toMatch(/sort=-?status/)
  })

  it('searches the organization and email too', async () => {
    const { address } = renderPage()
    const search = screen.getByRole('searchbox', { name: 'Search contacts' })
    await userEvent.type(search, 'cobalt')
    expect(names()).toEqual(['Marcus Bell', 'Priya Raman'])
    await userEvent.clear(search)
    await userEvent.type(search, 'dana@')
    expect(names()).toEqual(['Dana Whitfield'])
    expect(address()).toBe('/contacts?q=dana%40')
  })

  it('says when nothing matches the search', async () => {
    renderPage()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'acme')
    expect(screen.getByText('No contacts match "acme".')).toBeInTheDocument()
  })

  it('opens a contact’s page when its row is clicked', async () => {
    const { address } = renderPage()
    await userEvent.click(row('Marcus Bell').getByRole('cell', { name: 'Buyer' }))
    expect(address()).toBe('/contacts/12')
  })

  it('says when there are no contacts yet', () => {
    renderPage('/contacts', [])
    expect(screen.getByText('0 contacts')).toBeInTheDocument()
    expect(screen.getByText('No contacts yet. Add the first one.')).toBeInTheDocument()
  })

  it('counts a single contact in the singular', () => {
    renderPage('/contacts', [raj])
    expect(screen.getByText('1 contact')).toBeInTheDocument()
  })

  it('waits for the contacts before counting them', async () => {
    renderApp('/contacts', { routes: { 'GET /api/contacts': [raj] } })
    expect(screen.queryByText('1 contact')).not.toBeInTheDocument()
    expect(await screen.findByText('1 contact')).toBeInTheDocument()
    expect(names()).toEqual(['Raj Mehta'])
  })

  it('opens an empty form from Add contact', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Add contact' }))
    const dialog = screen.getByRole('dialog', { name: 'Add contact' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('')
    expect(within(dialog).getByLabelText('Status')).toHaveValue('lead')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens a contact’s form from Edit on its row', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Dana Whitfield' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Dana Whitfield')
    expect(within(dialog).getByLabelText('Email')).toHaveValue('dana@meridian.example')
  })

  it('asks before deleting a contact from its row, and Cancel keeps them', async () => {
    renderApp('/contacts', {
      seed: { organizations: [meridian, cobalt], contacts: all, deals: [] },
      routes: { 'GET /api/contacts/11/delete-check': { activities: 2, blocking_deals: [] } },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Delete Raj Mehta' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Raj Mehta?' })
    expect(
      await within(dialog).findByText("Delete Raj Mehta? This also deletes 2 activities. This can't be undone."),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(names()).toContain('Raj Mehta')
  })
})
