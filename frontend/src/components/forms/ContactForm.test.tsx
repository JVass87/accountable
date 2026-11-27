import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster, toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact, Deal } from '../../api/types'
import { contact, organization, renderWithData } from '../../test-utils'
import { ContactForm } from './ContactForm'

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss() // so the next test's Toaster doesn't show this one's messages
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** Answers requests by method and path, such as "POST /api/contacts", and keeps each one. */
function serve(routes: Record<string, () => Response>) {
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
const dana: Contact = {
  ...contact(10, 'Dana Whitfield', meridian),
  email: 'dana@meridian.com',
  job_title: 'COO',
  status: 'qualified',
}
const raj = contact(11, 'Raj Mehta', meridian)

/** A deal at Meridian whose main contact is Dana. */
const danasDeal = (id: number, name: string) => ({ id, name, contact_id: dana.id }) as Deal

type PageProps = {
  editing?: Contact
  organizationId?: number
  deals?: Deal[]
  onSaved?: (saved: Contact) => void
}

/** A page with a button that opens the form, as the Contacts page has. */
function Page({ editing, organizationId, onSaved }: PageProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open the form</button>
      <ContactForm
        open={open}
        onOpenChange={setOpen}
        contact={editing}
        organizationId={organizationId}
        onSaved={onSaved}
      />
      <Toaster />
    </>
  )
}

async function openForm({ deals = [], ...props }: PageProps = {}) {
  renderWithData(<Page {...props} />, { organizations: [meridian, cobalt], contacts: [dana, raj], deals })
  await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))
  return screen.getByRole('dialog')
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement | HTMLSelectElement
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))

describe('ContactForm', () => {
  it('adds a contact to the organization it starts with, as a lead', async () => {
    const saved = contact(12, 'Nina Larsen', meridian)
    const { bodyOf } = serve({ 'POST /api/contacts': () => json(200, saved) })
    const onSaved = vi.fn()
    const dialog = await openForm({ organizationId: meridian.id, onSaved })
    expect(dialog).toHaveAccessibleName('Add contact')
    expect(field('Organization')).toHaveValue(String(meridian.id))
    expect(field('Status')).toHaveValue('lead')

    await userEvent.type(field('Name'), 'Nina Larsen ')
    await userEvent.type(field('Email'), 'nina@meridian.com')
    await save()

    expect(await screen.findByText('Contact saved')).toBeInTheDocument()
    expect(bodyOf('POST /api/contacts')).toEqual({
      name: 'Nina Larsen',
      organization_id: meridian.id,
      email: 'nina@meridian.com',
      phone: null,
      job_title: null,
      status: 'lead',
    })
    expect(onSaved).toHaveBeenCalledWith(saved)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks for a name and an organization before sending anything', async () => {
    const { requests } = serve({})
    await openForm()
    expect(
      within(field('Organization') as HTMLSelectElement)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose an organization', 'Meridian Logistics', 'Cobalt Freight'])
    await save()
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument()
    expect(screen.getByText('Choose an organization.')).toBeInTheDocument()
    expect(requests()).toEqual([])
  })

  it('checks that an email looks like one', async () => {
    serve({})
    await openForm({ organizationId: meridian.id })
    await userEvent.type(field('Name'), 'Nina Larsen')
    await userEvent.type(field('Email'), 'nina at meridian')
    await save()
    expect(await screen.findByText('Enter an email address like name@example.com.')).toBeInTheDocument()
  })

  it('edits a contact, starting from their values', async () => {
    const { bodyOf } = serve({ 'PATCH /api/contacts/10': () => json(200, dana) })
    const dialog = await openForm({ editing: dana })
    expect(dialog).toHaveAccessibleName('Edit contact')
    expect(field('Name')).toHaveValue('Dana Whitfield')
    expect(field('Job title')).toHaveValue('COO')
    expect(field('Status')).toHaveValue('qualified')

    await userEvent.selectOptions(field('Status'), 'customer')
    await save()

    expect(await screen.findByText('Contact saved')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/contacts/10')).toMatchObject({ organization_id: meridian.id, status: 'customer' })
  })

  it("won't move a main contact to another organization, and links to their deal", async () => {
    const { requests } = serve({})
    await openForm({ editing: dana, deals: [danasDeal(7, 'Store rollout')] })
    await userEvent.selectOptions(field('Organization'), String(cobalt.id))
    await save()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      "Dana Whitfield is the main contact on 1 deal, so can't move to another organization yet.",
    )
    expect(within(alert).getByRole('link', { name: 'Store rollout' })).toHaveAttribute('href', '/deals/7')
    expect(requests()).toEqual([])
  })

  it('counts the deals that stop a main contact moving', async () => {
    serve({})
    await openForm({ editing: dana, deals: [danasDeal(7, 'Store rollout'), danasDeal(8, 'Route planning')] })
    await userEvent.selectOptions(field('Organization'), String(cobalt.id))
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Dana Whitfield is the main contact on 2 deals')
  })

  it('lets a contact with no deals move organization', async () => {
    const { bodyOf } = serve({ 'PATCH /api/contacts/11': () => json(200, raj) })
    await openForm({ editing: raj, deals: [danasDeal(7, 'Store rollout')] })
    await userEvent.selectOptions(field('Organization'), String(cobalt.id))
    await save()
    expect(await screen.findByText('Contact saved')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/contacts/11')).toMatchObject({ organization_id: cobalt.id })
  })

  it('lists the deals the backend says stop a move', async () => {
    serve({
      'PATCH /api/contacts/10': () =>
        json(409, { detail: 'Blocked.', fields: {}, deals: [{ id: 9, name: 'Fleet telematics' }] }),
    })
    await openForm({ editing: dana })
    await userEvent.selectOptions(field('Organization'), String(cobalt.id))
    await save()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Dana Whitfield is the main contact on 1 deal')
    expect(within(alert).getByRole('link', { name: 'Fleet telematics' })).toHaveAttribute('href', '/deals/9')
  })

  it("shows the backend's message for a field under that field", async () => {
    serve({
      'POST /api/contacts': () =>
        json(422, { detail: 'Check the form.', fields: { phone: 'Keep this to 200 characters or fewer.' } }),
    })
    await openForm({ organizationId: meridian.id })
    await userEvent.type(field('Name'), 'Nina Larsen')
    await save()
    expect(await screen.findByText('Keep this to 200 characters or fewer.')).toBeInTheDocument()
    expect(field('Phone')).toHaveAttribute('aria-invalid', 'true')
  })

  it("shows the backend's other refusals at the top of the form", async () => {
    serve({ 'POST /api/contacts': () => json(404, { detail: "That organization doesn't exist any more." }) })
    await openForm({ organizationId: meridian.id })
    await userEvent.type(field('Name'), 'Nina Larsen')
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent("That organization doesn't exist any more.")
  })

  it('starts afresh each time it opens, with no old errors', async () => {
    serve({})
    await openForm({ editing: dana, deals: [danasDeal(7, 'Store rollout')] })
    await userEvent.clear(field('Name'))
    await userEvent.selectOptions(field('Organization'), String(cobalt.id))
    await save()
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument()
    await userEvent.type(field('Name'), 'Dana W')
    await save()
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))

    expect(field('Name')).toHaveValue('Dana Whitfield')
    expect(field('Organization')).toHaveValue(String(meridian.id))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
