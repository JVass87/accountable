import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster, toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UNREACHABLE } from '../../api/client'
import type { Organization } from '../../api/types'
import { organization, renderWithData } from '../../test-utils'
import { OrganizationForm } from './OrganizationForm'

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss() // so the next test's Toaster doesn't show this one's messages
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** Answers requests by method and path, such as "POST /api/organizations", and keeps each one. */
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

const meridian = { ...organization(1, 'Meridian Logistics'), industry: 'Logistics', website: 'https://meridian.com' }
const cobalt = { ...organization(2, 'Cobalt Freight'), industry: 'Logistics' }
const kestrel = { ...organization(3, 'Kestrel Foods'), industry: 'Food and drink' }
const larkspur = organization(4, 'Larkspur Learning')

/** A page with a button that opens the form, as the Organizations page has. */
function Page({ editing, onSaved }: { editing?: Organization; onSaved?: (saved: Organization) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open the form</button>
      <OrganizationForm open={open} onOpenChange={setOpen} organization={editing} onSaved={onSaved} />
      <Toaster />
    </>
  )
}

async function openForm(props: Parameters<typeof Page>[0] = {}) {
  renderWithData(<Page {...props} />, { organizations: [meridian, cobalt, kestrel] })
  await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))
  return screen.getByRole('dialog')
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))

describe('OrganizationForm', () => {
  it('adds an organization, leaving out what was left blank', async () => {
    const { bodyOf } = serve({ 'POST /api/organizations': () => json(200, larkspur) })
    const onSaved = vi.fn()
    const dialog = await openForm({ onSaved })
    expect(dialog).toHaveAccessibleName('Add organization')

    await userEvent.type(field('Name'), '  Larkspur Learning ')
    await userEvent.type(field('Website'), 'larkspurlearning.com')
    await save()

    expect(await screen.findByText('Organization saved')).toBeInTheDocument()
    expect(bodyOf('POST /api/organizations')).toEqual({
      name: 'Larkspur Learning',
      website: 'larkspurlearning.com',
      industry: null,
      notes: null,
    })
    expect(onSaved).toHaveBeenCalledWith(larkspur)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('edits an organization, starting from its values', async () => {
    const { bodyOf } = serve({ 'PATCH /api/organizations/1': () => json(200, meridian) })
    const dialog = await openForm({ editing: meridian })
    expect(dialog).toHaveAccessibleName('Edit organization')
    expect(field('Name')).toHaveValue('Meridian Logistics')
    expect(field('Website')).toHaveValue('https://meridian.com')
    expect(field('Industry')).toHaveValue('Logistics')

    await userEvent.type(field('Notes'), 'Renewal due in spring.')
    await save()

    expect(await screen.findByText('Organization saved')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/organizations/1')).toEqual({
      name: 'Meridian Logistics',
      website: 'https://meridian.com',
      industry: 'Logistics',
      notes: 'Renewal due in spring.',
    })
  })

  it('asks for a name before sending anything', async () => {
    const { requests } = serve({})
    await openForm()
    await save()
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument()
    expect(field('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(requests()).toEqual([])
  })

  it('refuses a name already in use, ignoring capital letters, without asking the backend', async () => {
    const { requests } = serve({})
    await openForm()
    await userEvent.type(field('Name'), 'cobalt FREIGHT')
    await save()
    expect(await screen.findByText("There's already an organization called Cobalt Freight.")).toBeInTheDocument()
    expect(requests()).toEqual([])
  })

  it('suggests the industries already in use, each once', async () => {
    await openForm()
    const suggestions = [...(field('Industry').list?.options ?? [])].map((option) => option.value)
    expect(suggestions).toEqual(['Food and drink', 'Logistics'])
  })

  it("shows the backend's message for a field under that field", async () => {
    serve({
      'POST /api/organizations': () =>
        json(422, { detail: 'Check the form.', fields: { website: 'Enter a website like example.com.' } }),
    })
    await openForm()
    await userEvent.type(field('Name'), 'Larkspur Learning')
    await userEvent.type(field('Website'), 'not a site')
    await save()
    expect(await screen.findByText('Enter a website like example.com.')).toBeInTheDocument()
    expect(field('Website')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says at the top of the form when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    await openForm()
    await userEvent.type(field('Name'), 'Larkspur Learning')
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent(UNREACHABLE)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows Saving… and stops a second save while the first is on its way', async () => {
    serve({ 'POST /api/organizations': () => new Promise<Response>(() => {}) })
    await openForm()
    await userEvent.type(field('Name'), 'Larkspur Learning')
    await save()
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled()
  })

  it('starts afresh each time it opens, with no old errors', async () => {
    serve({ 'PATCH /api/organizations/1': () => json(409, { detail: 'That organization has changed.' }) })
    await openForm({ editing: meridian })
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent('That organization has changed.')
    await userEvent.clear(field('Name'))
    await save()
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))

    const dialog = screen.getByRole('dialog')
    expect(field('Name')).toHaveValue('Meridian Logistics')
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Enter a name.')).not.toBeInTheDocument()
  })
})
