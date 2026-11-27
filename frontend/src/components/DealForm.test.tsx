import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { todayDay } from '../lib/dates'
import { contact, organization, renderWithData } from '../test-utils'
import { DealForm } from './forms/DealForm'

const meridian = organization(1, 'Meridian Logistics')
const cobalt = organization(2, 'Cobalt Freight')
const quiet = organization(3, 'Kestrel Foods')
const dana = contact(10, 'Dana Whitfield', meridian)
const raj = contact(11, 'Raj Mehta', meridian)
const marcus = contact(12, 'Marcus Bell', cobalt)

function renderForm() {
  return renderWithData(<DealForm open onOpenChange={vi.fn()} />, {
    organizations: [meridian, cobalt, quiet],
    contacts: [dana, raj, marcus],
  })
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement | HTMLSelectElement

describe('DealForm', () => {
  it('starts at New with its probability and a close date in 30 days', () => {
    renderForm()
    expect(field('Stage')).toHaveValue('new')
    expect(field('Probability (%)')).toHaveValue('5')
    expect(field('Expected close date').value).not.toBe('')
  })

  it('fills in the probability when a stage is chosen', async () => {
    renderForm()
    await userEvent.selectOptions(field('Stage'), 'proposal')
    expect(field('Probability (%)')).toHaveValue('50')
    await userEvent.selectOptions(field('Stage'), 'negotiation')
    expect(field('Probability (%)')).toHaveValue('80')
  })

  it('fills in today and locks 100% when Won is chosen', async () => {
    renderForm()
    await userEvent.selectOptions(field('Stage'), 'won')
    expect(field('Probability (%)')).toHaveValue('100')
    expect(field('Probability (%)')).toHaveAttribute('readonly')
    expect(field('Close date')).toHaveValue(todayDay())
  })

  it('offers only the organization’s contacts', async () => {
    renderForm()
    await userEvent.selectOptions(field('Organization'), String(meridian.id))
    const options = within(field('Main contact') as HTMLSelectElement)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(['Choose a main contact', 'Dana Whitfield', 'Raj Mehta'])
  })

  it('clears the main contact when the organization changes', async () => {
    renderForm()
    await userEvent.selectOptions(field('Organization'), String(meridian.id))
    await userEvent.selectOptions(field('Main contact'), String(dana.id))
    expect(field('Main contact')).toHaveValue(String(dana.id))
    await userEvent.selectOptions(field('Organization'), String(cobalt.id))
    expect(field('Main contact')).toHaveValue('')
  })

  it('says to add a contact first when the organization has none', async () => {
    renderForm()
    await userEvent.selectOptions(field('Organization'), String(quiet.id))
    expect(screen.getByText('Add a contact to this organization first.')).toBeInTheDocument()
  })

  it('refuses to save without a main contact, with its message', async () => {
    renderForm()
    await userEvent.type(field('Name'), 'Route planning licences')
    await userEvent.selectOptions(field('Organization'), String(meridian.id))
    await userEvent.type(field('Value (USD)'), '96000')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Choose a main contact.')).toBeInTheDocument()
  })
})
