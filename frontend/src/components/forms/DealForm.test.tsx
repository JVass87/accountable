import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster, toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Deal, DealSaved } from '../../api/types'
import { addDays, todayDay } from '../../lib/dates'
import { contact, organization, renderWithData } from '../../test-utils'
import { type DealDefaults, DealForm } from './DealForm'

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss() // so the next test's Toaster doesn't show this one's messages
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** Answers requests by method and path, such as "POST /api/deals", and keeps each one. */
function serve(routes: Record<string, () => Response | Promise<Response>>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${String(input)}`]
    return route ? route() : json(404, { detail: 'Not found.', fields: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    requests: () => fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`),
    bodyOf: (request: string) => {
      const call = fetchMock.mock.calls.find(([input, init]) => `${init?.method} ${String(input)}` === request)
      return call ? JSON.parse(String(call[1]?.body)) : undefined
    },
  }
}

const meridian = organization(1, 'Meridian Logistics')
const cobalt = organization(2, 'Cobalt Freight')
const quiet = organization(3, 'Kestrel Foods')
const dana = contact(10, 'Dana Whitfield', meridian)
const raj = contact(11, 'Raj Mehta', meridian)
const marcus = contact(12, 'Marcus Bell', cobalt)
const today = todayDay()

function renderForm() {
  return renderWithData(<DealForm open onOpenChange={vi.fn()} />, {
    organizations: [meridian, cobalt, quiet],
    contacts: [dana, raj, marcus],
  })
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement | HTMLSelectElement
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))

const storeRollout: Deal = {
  id: 7,
  name: 'Store rollout',
  organization_id: meridian.id,
  organization_name: meridian.name,
  contact_id: raj.id,
  contact_name: raj.name,
  stage: 'proposal',
  value_usd: 210000,
  probability: 60,
  expected_revenue: 126000,
  close_date: '2099-03-01',
  is_late: false,
  board_position: 0,
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-01T10:00:00Z',
}
const saved = (fields: Partial<DealSaved> = {}): DealSaved => ({ ...storeRollout, new_customer_name: null, ...fields })

type PageProps = { editing?: Deal; defaults?: DealDefaults; onSaved?: (deal: DealSaved) => void }

/** A page with a button that opens the form, as the Deals page has. */
function Page({ editing, defaults, onSaved }: PageProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open the form</button>
      <DealForm open={open} onOpenChange={setOpen} deal={editing} defaults={defaults} onSaved={onSaved} />
      <Toaster />
    </>
  )
}

const everyone = { organizations: [meridian, cobalt, quiet], contacts: [dana, raj, marcus] }

async function openForm(props: PageProps = {}, seed: Parameters<typeof renderWithData>[1] = everyone) {
  renderWithData(<Page {...props} />, seed)
  await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))
  return screen.getByRole('dialog')
}

/** Fills in everything a new deal needs at Meridian, with Dana as its main contact. */
async function fillNewDeal() {
  await userEvent.type(field('Name'), ' Route planning licences ')
  await userEvent.selectOptions(field('Organization'), String(meridian.id))
  await userEvent.selectOptions(field('Main contact'), String(dana.id))
  await userEvent.type(field('Value (USD)'), '$96,000')
}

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

  it('adds a deal, with the value in whole dollars', async () => {
    const { bodyOf } = serve({ 'POST /api/deals': () => json(200, saved()) })
    const onSaved = vi.fn()
    const dialog = await openForm({ onSaved })
    expect(dialog).toHaveAccessibleName('Add deal')
    await fillNewDeal()
    await save()

    expect(await screen.findByText('Deal saved')).toBeInTheDocument()
    expect(bodyOf('POST /api/deals')).toEqual({
      name: 'Route planning licences',
      organization_id: meridian.id,
      contact_id: dana.id,
      stage: 'new',
      value_usd: 96000,
      probability: 5,
      close_date: addDays(today, 30),
    })
    expect(onSaved).toHaveBeenCalledWith(saved())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('says when winning a deal makes its main contact a customer', async () => {
    serve({ 'POST /api/deals': () => json(200, saved({ stage: 'won', new_customer_name: 'Dana Whitfield' })) })
    await openForm()
    await fillNewDeal()
    await userEvent.selectOptions(field('Stage'), 'won')
    await save()
    expect(await screen.findByText('Marked as won. Dana Whitfield is now a customer.')).toBeInTheDocument()
  })

  it('edits a deal, starting from its values', async () => {
    const { bodyOf } = serve({ 'PATCH /api/deals/7': () => json(200, saved()) })
    const dialog = await openForm({ editing: storeRollout })
    expect(dialog).toHaveAccessibleName('Edit deal')
    expect(field('Name')).toHaveValue('Store rollout')
    expect(field('Main contact')).toHaveValue(String(raj.id))
    expect(field('Stage')).toHaveValue('proposal')
    expect(field('Value (USD)')).toHaveValue('210000')
    expect(field('Probability (%)')).toHaveValue('60')
    expect(field('Expected close date')).toHaveValue('2099-03-01')

    await userEvent.clear(field('Probability (%)'))
    await userEvent.type(field('Probability (%)'), '65')
    await save()

    expect(await screen.findByText('Deal saved')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/deals/7')).toMatchObject({ probability: 65, value_usd: 210000, contact_id: raj.id })
  })

  it('starts from the organization, contact and stage it is given', async () => {
    await openForm({ defaults: { organizationId: meridian.id, contactId: dana.id, stage: 'lost' } })
    expect(field('Organization')).toHaveValue(String(meridian.id))
    expect(field('Main contact')).toHaveValue(String(dana.id))
    expect(field('Probability (%)')).toHaveValue('0')
    expect(field('Close date')).toHaveValue(today)
    expect(screen.getByText('Always 0% when lost')).toBeInTheDocument()
  })

  it('asks to choose an organization before a main contact', async () => {
    await openForm()
    expect(within(field('Main contact') as HTMLSelectElement).getByRole('option')).toHaveTextContent(
      'Choose an organization first',
    )
  })

  it('waits for the contacts before saying an organization has none', async () => {
    serve({ 'GET /api/contacts': () => new Promise<Response>(() => {}) })
    await openForm({}, { organizations: everyone.organizations })
    await userEvent.selectOptions(field('Organization'), String(quiet.id))
    expect(screen.queryByText('Add a contact to this organization first.')).not.toBeInTheDocument()
    expect(field('Main contact')).toHaveValue('')
  })

  it('checks the value and the probability', async () => {
    const { requests } = serve({})
    await openForm()
    await fillNewDeal()
    await userEvent.clear(field('Value (USD)'))
    await userEvent.type(field('Value (USD)'), '200,000,000')
    await userEvent.clear(field('Probability (%)'))
    await userEvent.type(field('Probability (%)'), '150')
    await save()
    expect(await screen.findByText('Enter a value from $0 to $100,000,000.')).toBeInTheDocument()
    expect(screen.getByText('Enter a probability from 0 to 100.')).toBeInTheDocument()
    expect(requests()).toEqual([])
  })

  it("won't let a won deal close in the future", async () => {
    serve({})
    await openForm()
    await fillNewDeal()
    await userEvent.selectOptions(field('Stage'), 'won')
    expect(screen.getByText('Always 100% when won')).toBeInTheDocument()
    await userEvent.clear(field('Close date'))
    await userEvent.type(field('Close date'), addDays(today, 3))
    await save()
    expect(await screen.findByText("A won or lost deal can't close in the future.")).toBeInTheDocument()
  })

  it('clears an error once a new stage fixes it', async () => {
    serve({})
    await openForm()
    await fillNewDeal()
    await userEvent.clear(field('Probability (%)'))
    await userEvent.type(field('Probability (%)'), '150')
    await save()
    expect(await screen.findByText('Enter a probability from 0 to 100.')).toBeInTheDocument()
    await userEvent.selectOptions(field('Stage'), 'qualified')
    expect(field('Probability (%)')).toHaveValue('20')
    expect(screen.queryByText('Enter a probability from 0 to 100.')).not.toBeInTheDocument()
  })

  it("shows the backend's message for a field under that field", async () => {
    serve({
      'POST /api/deals': () =>
        json(422, { detail: 'Check the form.', fields: { contact_id: "That contact isn't at Meridian." } }),
    })
    await openForm()
    await fillNewDeal()
    await save()
    expect(await screen.findByText("That contact isn't at Meridian.")).toBeInTheDocument()
    expect(field('Main contact')).toHaveAttribute('aria-invalid', 'true')
  })

  it("shows the backend's other refusals at the top of the form", async () => {
    serve({ 'PATCH /api/deals/7': () => json(404, { detail: "That deal doesn't exist any more." }) })
    await openForm({ editing: storeRollout })
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent("That deal doesn't exist any more.")
  })

  it('starts afresh each time it opens, with no old errors', async () => {
    serve({ 'PATCH /api/deals/7': () => json(409, { detail: 'That deal has changed.' }) })
    await openForm({ editing: storeRollout })
    await userEvent.selectOptions(field('Stage'), 'negotiation')
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent('That deal has changed.')

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))

    expect(field('Stage')).toHaveValue('proposal')
    expect(field('Probability (%)')).toHaveValue('60')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
