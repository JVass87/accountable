import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster, toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Activity } from '../../api/types'
import { todayDay } from '../../lib/dates'
import { activity, renderWithData } from '../../test-utils'
import { type ActivityTarget, ActivityForm } from './ActivityForm'

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss() // so the next test's Toaster doesn't show this one's messages
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** Answers requests by method and path, such as "POST /api/activities", and keeps each one. */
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

const followUpEmail = activity(5, {
  kind: 'email',
  description: 'Sent the revised quote.',
  occurred_at: '2026-11-20T14:30:00Z',
  contact_id: null,
  contact_name: null,
  deal_id: 7,
  deal_name: 'Store rollout',
  follow_up_date: '2099-12-02',
  follow_up_done: true,
})

type PageProps = { editing?: Activity; on?: ActivityTarget }

/** A page with a button that opens the form, as a record page has. */
function Page({ editing, on }: PageProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open the form</button>
      <ActivityForm open={open} onOpenChange={setOpen} activity={editing} on={on} />
      <Toaster />
    </>
  )
}

async function openForm(props: PageProps) {
  renderWithData(<Page {...props} />)
  await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))
  return screen.getByRole('dialog')
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))

async function setWhen(local: string) {
  await userEvent.clear(field('When'))
  await userEvent.type(field('When'), local)
}

describe('ActivityForm', () => {
  it('logs a call on a contact', async () => {
    const { bodyOf } = serve({ 'POST /api/activities': () => json(200, activity(9, {})) })
    const dialog = await openForm({ on: { contactId: 3, name: 'Dana Whitfield' } })
    expect(dialog).toHaveAccessibleName('Log activity')
    expect(dialog).toHaveAccessibleDescription('On Dana Whitfield')
    expect(screen.getByRole('radio', { name: 'Note' })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: 'Call' }))
    await userEvent.type(field('Description'), ' Walked the COO through the plan. ')
    await setWhen('2026-11-20T14:30')
    await save()

    expect(await screen.findByText('Activity logged')).toBeInTheDocument()
    expect(bodyOf('POST /api/activities')).toEqual({
      kind: 'call',
      description: 'Walked the COO through the plan.',
      occurred_at: new Date('2026-11-20T14:30').toISOString(),
      follow_up_date: null,
      follow_up_done: false,
      contact_id: 3,
      deal_id: null,
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('starts at now', async () => {
    await openForm({ on: { contactId: 3, name: 'Dana Whitfield' } })
    expect(field('When').value.startsWith(todayDay())).toBe(true)
  })

  it('logs a note on a deal, with a follow-up that is already done', async () => {
    const { bodyOf } = serve({ 'POST /api/activities': () => json(200, activity(9, {})) })
    await openForm({ on: { dealId: 7, name: 'Store rollout' } })
    expect(screen.queryByRole('checkbox', { name: 'Done' })).not.toBeInTheDocument()

    await userEvent.type(field('Description'), 'Book the kickoff.')
    await userEvent.type(field('Follow-up date (optional)'), '2099-12-02')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Done' }))
    await save()

    expect(await screen.findByText('Activity logged')).toBeInTheDocument()
    expect(bodyOf('POST /api/activities')).toMatchObject({
      kind: 'note',
      follow_up_date: '2099-12-02',
      follow_up_done: true,
      contact_id: null,
      deal_id: 7,
    })
  })

  it('edits an activity, starting from its values, without changing what it is on', async () => {
    const { bodyOf } = serve({ 'PATCH /api/activities/5': () => json(200, followUpEmail) })
    const dialog = await openForm({ editing: followUpEmail })
    expect(dialog).toHaveAccessibleName('Edit activity')
    expect(dialog).toHaveAccessibleDescription('On Store rollout')
    expect(screen.getByRole('radio', { name: 'Email' })).toBeChecked()
    expect(field('Description')).toHaveValue('Sent the revised quote.')
    expect(field('Follow-up date (optional)')).toHaveValue('2099-12-02')
    expect(screen.getByRole('checkbox', { name: 'Done' })).toBeChecked()

    await userEvent.clear(field('Follow-up date (optional)'))
    expect(screen.queryByRole('checkbox', { name: 'Done' })).not.toBeInTheDocument()
    await save()

    expect(await screen.findByText('Activity saved')).toBeInTheDocument()
    expect(bodyOf('PATCH /api/activities/5')).toEqual({
      kind: 'email',
      description: 'Sent the revised quote.',
      occurred_at: '2026-11-20T14:30:00.000Z',
      follow_up_date: null,
      follow_up_done: false,
    })
  })

  it('names the contact of an activity on no deal', async () => {
    const dialog = await openForm({ editing: activity(6, { contact_name: 'Sam Okafor' }) })
    expect(dialog).toHaveAccessibleDescription('On Sam Okafor')
  })

  it('has no description when there is nothing to name', async () => {
    renderWithData(<ActivityForm open onOpenChange={vi.fn()} />)
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('')
  })

  it('asks for a description and a time before sending anything', async () => {
    const { requests } = serve({})
    await openForm({ on: { contactId: 3, name: 'Dana Whitfield' } })
    await userEvent.clear(field('When'))
    await save()
    expect(await screen.findByText('Enter a description.')).toBeInTheDocument()
    expect(screen.getByText('Choose a date and time.')).toBeInTheDocument()
    expect(requests()).toEqual([])
  })

  it("shows the backend's message for the type under the type", async () => {
    serve({
      'POST /api/activities': () => json(422, { detail: 'Check the form.', fields: { kind: 'Choose a type.' } }),
    })
    await openForm({ on: { contactId: 3, name: 'Dana Whitfield' } })
    await userEvent.type(field('Description'), 'Intro call')
    await save()
    const type = screen.getByRole('group', { name: 'Type' })
    expect(await within(type).findByText('Choose a type.')).toBeInTheDocument()
  })

  it("shows the backend's other refusals at the top of the form", async () => {
    serve({ 'PATCH /api/activities/5': () => json(409, { detail: "A stage change can't be edited." }) })
    await openForm({ editing: followUpEmail })
    await save()
    expect(await screen.findByRole('alert')).toHaveTextContent("A stage change can't be edited.")
  })

  it('starts afresh each time it opens, with no old errors', async () => {
    serve({ 'PATCH /api/activities/5': () => json(404, { detail: "That activity doesn't exist any more." }) })
    await openForm({ editing: followUpEmail })
    await userEvent.clear(field('Description'))
    await userEvent.type(field('Description'), 'Changed my mind')
    await save()
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(screen.getByRole('button', { name: 'Open the form' }))

    expect(field('Description')).toHaveValue('Sent the revised quote.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
