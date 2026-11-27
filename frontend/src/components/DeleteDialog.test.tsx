import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithData, stubFetch } from '../test-utils'
import { DeleteDialog } from './DeleteDialog'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('DeleteDialog', () => {
  it('says what else will be deleted, with the counts from the backend', async () => {
    stubFetch({ '/api/organizations/5/delete-check': { contacts: 4, deals: 3, activities: 27 } })
    renderWithData(<DeleteDialog target={{ kind: 'organizations', id: 5, name: 'Larkspur Learning' }} onClose={vi.fn()} />)
    expect(
      await screen.findByText("Delete Larkspur Learning? This also deletes 4 contacts, 3 deals and 27 activities. This can't be undone."),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('leaves out what there is none of', async () => {
    stubFetch({ '/api/deals/8/delete-check': { activities: 0 } })
    renderWithData(<DeleteDialog target={{ kind: 'deals', id: 8, name: 'Data migration' }} onClose={vi.fn()} />)
    expect(await screen.findByText("Delete Data migration? This can't be undone.")).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'Platform subscription, 3 years' })).toHaveAttribute('href', '/deals/7')
    expect(screen.getByRole('link', { name: 'Route planning licences' })).toHaveAttribute('href', '/deals/9')
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Close' }).length).toBeGreaterThan(0)
  })
})
