import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster, toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithData, stubFetch } from '../test-utils'
import { type DeleteTarget, DeleteDialog } from './DeleteDialog'

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss() // so the next test's Toaster doesn't show this one's messages
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const noContent = () => new Response(null, { status: 204 })
const never = () => new Promise<Response>(() => {})

/** Answers requests by method and path, such as "DELETE /api/deals/8", and keeps each one. */
function serve(routes: Record<string, () => Response | Promise<Response>>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${String(input)}`]
    return route ? route() : json(404, { detail: 'Not found.', fields: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  return () => fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`)
}

const larkspur: DeleteTarget = { kind: 'organizations', id: 5, name: 'Larkspur Learning' }
const kestrel: DeleteTarget = { kind: 'organizations', id: 6, name: 'Kestrel Foods' }

/** A table page with a Delete button for each record, and the dialog they open. */
function Page({ targets, onDeleted }: { targets: DeleteTarget[]; onDeleted?: (target: DeleteTarget) => void }) {
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)
  return (
    <>
      {targets.map((target) => (
        <button key={target.id} onClick={() => setDeleting(target)}>
          Delete {target.name}
        </button>
      ))}
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />
      <Toaster />
    </>
  )
}

async function openDialog(target: DeleteTarget, onDeleted?: (target: DeleteTarget) => void) {
  renderWithData(<Page targets={[target]} onDeleted={onDeleted} />)
  await userEvent.click(screen.getByRole('button', { name: `Delete ${target.name}` }))
}

describe('DeleteDialog', () => {
  it('says what else will be deleted, with the counts from the backend', async () => {
    stubFetch({ '/api/organizations/5/delete-check': { contacts: 4, deals: 3, activities: 27 } })
    renderWithData(<DeleteDialog target={larkspur} onClose={vi.fn()} />)
    expect(
      await screen.findByText(
        "Delete Larkspur Learning? This also deletes 4 contacts, 3 deals and 27 activities. This can't be undone.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('leaves out what there is none of', async () => {
    stubFetch({ '/api/deals/8/delete-check': { activities: 0 } })
    renderWithData(<DeleteDialog target={{ kind: 'deals', id: 8, name: 'Data migration' }} onClose={vi.fn()} />)
    expect(await screen.findByText("Delete Data migration? This can't be undone.")).toBeInTheDocument()
  })

  it('counts one of a kind in the singular', async () => {
    stubFetch({ '/api/contacts/4/delete-check': { activities: 1, blocking_deals: [] } })
    renderWithData(<DeleteDialog target={{ kind: 'contacts', id: 4, name: 'Nina Larsen' }} onClose={vi.fn()} />)
    expect(
      await screen.findByText("Delete Nina Larsen? This also deletes 1 activity. This can't be undone."),
    ).toBeInTheDocument()
  })

  it("explains why a main contact can't be deleted, and links to their deals", async () => {
    stubFetch({
      '/api/contacts/3/delete-check': {
        activities: 5,
        blocking_deals: [
          { id: 7, name: 'Platform subscription, 3 years' },
          { id: 9, name: 'Route planning licences' },
        ],
      },
    })
    renderWithData(<DeleteDialog target={{ kind: 'contacts', id: 3, name: 'Dana Whitfield' }} onClose={vi.fn()} />)
    expect(
      await screen.findByText(
        "Dana Whitfield is the main contact on 2 deals, so can't be deleted yet. Give each deal another main contact first:",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveAccessibleName("Dana Whitfield can't be deleted yet")
    expect(screen.getByRole('link', { name: 'Platform subscription, 3 years' })).toHaveAttribute('href', '/deals/7')
    expect(screen.getByRole('link', { name: 'Route planning licences' })).toHaveAttribute('href', '/deals/9')
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Close' }).length).toBeGreaterThan(0)
  })

  it('closes a blocked delete with its Close button or by following a deal’s link', async () => {
    stubFetch({ '/api/contacts/3/delete-check': { activities: 0, blocking_deals: [{ id: 7, name: 'Store rollout' }] } })
    await openDialog({ kind: 'contacts', id: 3, name: 'Dana Whitfield' })
    expect(await screen.findByText(/is the main contact on 1 deal,/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: 'Store rollout' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete Dana Whitfield' }))
    const footerClose = (await screen.findAllByRole('button', { name: 'Close' })).at(-1)!
    await userEvent.click(footerClose)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete Dana Whitfield' }))
    await screen.findByText(/is the main contact on 1 deal,/)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deletes on Delete, says so and lets the page move on', async () => {
    const requests = serve({
      'GET /api/organizations/5/delete-check': () => json(200, { contacts: 0, deals: 0, activities: 2 }),
      'DELETE /api/organizations/5': noContent,
    })
    const onDeleted = vi.fn()
    await openDialog(larkspur, onDeleted)
    await screen.findByText(/This also deletes 2 activities/)

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Organization deleted')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onDeleted).toHaveBeenCalledWith(larkspur)
    expect(requests()).toContain('DELETE /api/organizations/5')
  })

  it('deletes nothing on Cancel', async () => {
    const requests = serve({
      'GET /api/organizations/5/delete-check': () => json(200, { contacts: 0, deals: 0, activities: 0 }),
    })
    await openDialog(larkspur)
    await screen.findByText("Delete Larkspur Learning? This can't be undone.")
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(requests()).toEqual(['GET /api/organizations/5/delete-check'])
  })

  it('asks before deleting an activity, with nothing to check', async () => {
    const requests = serve({ 'DELETE /api/activities/9': noContent })
    await openDialog({ kind: 'activities', id: 9, name: 'Intro call' })
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Delete this activity?')
    expect(screen.getByText("This can't be undone.")).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Activity deleted')).toBeInTheDocument()
    expect(requests()).toEqual(['DELETE /api/activities/9'])
  })

  it("can't delete until it knows what else goes", async () => {
    serve({ 'GET /api/organizations/5/delete-check': never })
    await openDialog(larkspur)
    expect(screen.getByText('Checking what else this deletes…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })

  it("says so when it can't find out what else goes", async () => {
    serve({
      'GET /api/organizations/5/delete-check': () => json(404, { detail: "That organization doesn't exist any more." }),
    })
    await openDialog(larkspur)
    expect(await screen.findByRole('alert')).toHaveTextContent("That organization doesn't exist any more.")
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })

  it('shows Deleting… while the delete is on its way', async () => {
    serve({ 'DELETE /api/activities/9': never })
    await openDialog({ kind: 'activities', id: 9, name: 'Intro call' })
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('button', { name: 'Deleting…' })).toBeDisabled()
  })

  it("shows the backend's refusal and stays open", async () => {
    serve({
      'GET /api/contacts/3/delete-check': () => json(200, { activities: 0, blocking_deals: [] }),
      'DELETE /api/contacts/3': () => json(409, { detail: 'Dana Whitfield just became a main contact.' }),
    })
    await openDialog({ kind: 'contacts', id: 3, name: 'Dana Whitfield' })
    await screen.findByText("Delete Dana Whitfield? This can't be undone.")
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Dana Whitfield just became a main contact.')
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('loads the counts again for the next record after a delete', async () => {
    serve({
      'GET /api/organizations/5/delete-check': () => json(200, { contacts: 1, deals: 0, activities: 0 }),
      'DELETE /api/organizations/5': noContent,
      'GET /api/organizations/6/delete-check': () => json(200, { contacts: 0, deals: 2, activities: 0 }),
    })
    renderWithData(<Page targets={[larkspur, kestrel]} />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete Larkspur Learning' }))
    await screen.findByText(/This also deletes 1 contact\./)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await screen.findByText('Organization deleted')

    await userEvent.click(screen.getByRole('button', { name: 'Delete Kestrel Foods' }))

    expect(await screen.findByText(/This also deletes 2 deals\./)).toBeInTheDocument()
  })

  it('shows no old error when it opens again', async () => {
    serve({
      'GET /api/organizations/5/delete-check': () => json(200, { contacts: 1, deals: 0, activities: 0 }),
      'DELETE /api/organizations/5': () => json(409, { detail: 'Try again.' }),
    })
    await openDialog(larkspur)
    await screen.findByText(/This also deletes 1 contact\./)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await screen.findByRole('alert')
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getByRole('button', { name: 'Delete Larkspur Learning' }))

    expect(await screen.findByText(/This also deletes 1 contact\./)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
