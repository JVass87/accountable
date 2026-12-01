import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { StageKey } from '../api/types'
import { stageName, stageOrder } from '../lib/stages'
import { type Column, DataTable, parseSort, sortToText } from './DataTable'
import { user } from '../test-utils'

type Row = { id: number; name: string; stage: StageKey; value: number }

const columns: Column<Row>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name', sortFn: 'text' },
  {
    id: 'stage',
    accessorKey: 'stage',
    header: 'Stage',
    cell: ({ getValue }) => stageName(getValue() as StageKey),
    sortFn: (a, b, id) => stageOrder(a.getValue(id) as StageKey) - stageOrder(b.getValue(id) as StageKey),
  },
  { id: 'value', accessorKey: 'value', header: 'Value', sortFn: 'basic', meta: { align: 'right' } },
  { id: 'notes', header: 'Notes', cell: () => '–', enableSorting: false },
]

const rows: Row[] = [
  { id: 1, name: 'Store rollout', stage: 'negotiation', value: 210000 },
  { id: 2, name: 'Data migration', stage: 'new', value: 9500 },
  { id: 3, name: 'Mobile banking', stage: 'won', value: 86000 },
  { id: 4, name: 'Analytics add-on', stage: 'proposal', value: 21500 },
]

/** 120 deals, named so that they sort in number order. */
const many: Row[] = Array.from({ length: 120 }, (_, i) => ({
  id: i + 1,
  name: `Deal ${String(i + 1).padStart(3, '0')}`,
  stage: 'new',
  value: i,
}))

/** Where the table is, so a test can see the search, sort and page kept in the address. */
function Address() {
  const location = useLocation()
  return <p data-testid="address">{location.pathname + location.search}</p>
}

type Options = {
  data?: Row[]
  url?: string
  onEdit?: (row: Row) => void
  onDelete?: (row: Row) => void
  toolbar?: ReactNode
  loading?: boolean
}

function renderTable({ data = rows, url = '/deals', onEdit = vi.fn(), onDelete = vi.fn(), ...rest }: Options = {}) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/deals"
          element={
            <>
              <DataTable
                data={data}
                columns={columns}
                searchColumns={['name']}
                searchLabel="Search deals"
                defaultSort={[{ id: 'name', desc: false }]}
                rowHref={(row) => `/deals/${row.id}`}
                rowName={(row) => row.name}
                onEdit={onEdit}
                onDelete={onDelete}
                emptyMessage="No deals yet. Add the first one."
                noMatchMessage={(q) => `No deals match "${q}".`}
                {...rest}
              />
              <Address />
            </>
          }
        />
        <Route path="/deals/:id" element={<Address />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Each row's first cell, top to bottom. Read from the page itself: role queries over a 50-row page are slow. */
function names() {
  return Array.from(document.querySelectorAll('tbody tr'), (row) => row.querySelector('td')?.textContent)
}

const address = () => screen.getByTestId('address').textContent

/**
 * Previous and Next, found beside the row count. Looking for them among a 50-row page's
 * own buttons made each lookup slow enough to take a test past a second.
 */
const pager = () => within(screen.getByText(/^\d+–\d+ of \d+$/).parentElement!)

describe('DataTable', () => {
  it('starts with its default sort', () => {
    renderTable()
    expect(names()).toEqual(['Analytics add-on', 'Data migration', 'Mobile banking', 'Store rollout'])
  })

  it('searches ignoring capital letters', async () => {
    renderTable()
    await user().type(screen.getByRole('searchbox', { name: 'Search deals' }), 'MOBILE')
    expect(names()).toEqual(['Mobile banking'])
    expect(address()).toBe('/deals?q=MOBILE')
  })

  it('sorts on a heading click and reverses on a second', async () => {
    renderTable()
    const heading = screen.getByRole('button', { name: 'Value' })
    await user().click(heading)
    const first = names()
    await user().click(heading)
    expect(names()).toEqual([...first].reverse())
    expect(new Set(first)).toEqual(new Set(rows.map((r) => r.name)))
    expect(screen.getByRole('columnheader', { name: /Value/ })).toHaveAttribute('aria-sort')
  })

  it('says which way a column is sorted, and keeps it in the address', async () => {
    renderTable()
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
    await user().click(screen.getByRole('button', { name: 'Name' }))
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending')
    expect(address()).toBe('/deals?sort=-name')
  })

  it('sorts stage in pipeline order', async () => {
    renderTable()
    await user().click(screen.getByRole('button', { name: 'Stage' }))
    const order = names()
    const ascending = ['Data migration', 'Analytics add-on', 'Store rollout', 'Mobile banking']
    expect([ascending, [...ascending].reverse()]).toContainEqual(order)
  })

  it("doesn't offer to sort a column that can't be sorted", () => {
    renderTable()
    expect(screen.getByRole('columnheader', { name: 'Notes' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Notes' })).not.toBeInTheDocument()
  })

  it('reads its search and sort from the address', () => {
    renderTable({ url: '/deals?q=data&sort=-value' })
    expect(screen.getByRole('searchbox')).toHaveValue('data')
    expect(names()).toEqual(['Data migration'])
  })

  it('says when there is nothing yet', () => {
    renderTable({ data: [] })
    expect(screen.getByText('No deals yet. Add the first one.')).toBeInTheDocument()
  })

  it('says nothing about an empty table while it loads', () => {
    renderTable({ data: [], loading: true })
    expect(screen.queryByText('No deals yet. Add the first one.')).not.toBeInTheDocument()
  })

  it('says when nothing matches', async () => {
    renderTable()
    await user().type(screen.getByRole('searchbox'), 'acme')
    expect(screen.getByText('No deals match "acme".')).toBeInTheDocument()
  })

  it('shows its toolbar beside the search box', () => {
    renderTable({ toolbar: <button>All statuses</button> })
    expect(screen.getByRole('button', { name: 'All statuses' })).toBeInTheDocument()
  })

  it('names each row action, and runs it on that row', async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    renderTable({ onEdit, onDelete })
    await user().click(screen.getByRole('button', { name: 'Edit Store rollout' }))
    await user().click(screen.getByRole('button', { name: 'Delete Store rollout' }))
    expect(onEdit).toHaveBeenCalledWith(rows[0])
    expect(onDelete).toHaveBeenCalledWith(rows[0])
    expect(address()).toBe('/deals')
  })

  it("opens a record's page when its row is clicked", async () => {
    renderTable()
    await user().click(screen.getByRole('cell', { name: 'Won' }))
    expect(address()).toBe('/deals/3')
  })

  it("opens a record's page from the link in its first cell", async () => {
    renderTable()
    await user().click(screen.getByRole('link', { name: 'Data migration' }))
    expect(address()).toBe('/deals/2')
  })

  it('shows 50 rows a page, with Previous and Next', async () => {
    // It starts on the short second page, so only one of its three pages has 50 rows to draw.
    renderTable({ data: many.slice(0, 60), url: '/deals?page=2' })
    expect(screen.getByText('51–60 of 60')).toBeInTheDocument()
    expect(names()).toHaveLength(10)
    expect(names()[0]).toBe('Deal 051')
    expect(pager().getByRole('button', { name: 'Next' })).toBeDisabled()

    await user().click(pager().getByRole('button', { name: 'Previous' }))
    expect(screen.getByText('1–50 of 60')).toBeInTheDocument()
    expect(names()).toHaveLength(50)
    expect(address()).toBe('/deals')
    expect(pager().getByRole('button', { name: 'Previous' })).toBeDisabled()

    await user().click(pager().getByRole('button', { name: 'Next' }))
    expect(screen.getByText('51–60 of 60')).toBeInTheDocument()
    expect(address()).toBe('/deals?page=2')
  })

  it('has no pages for 50 rows or fewer', () => {
    renderTable({ data: many.slice(0, 50) })
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('reads its page from the address', () => {
    renderTable({ data: many, url: '/deals?page=3' })
    expect(screen.getByText('101–120 of 120')).toBeInTheDocument()
  })

  it('starts at the first page for a page it cannot read', () => {
    renderTable({ data: many, url: '/deals?page=last' })
    expect(screen.getByText('1–50 of 120')).toBeInTheDocument()
  })

  it('goes back to the first page when the search changes', async () => {
    renderTable({ data: many.slice(0, 60), url: '/deals?page=2' })
    await user().click(screen.getByRole('searchbox'))
    await user().paste('Deal 0')
    expect(screen.getByText('1–50 of 60')).toBeInTheDocument()
    expect(address()).toBe('/deals?q=Deal+0')
  })

  it('goes back to the first page when the sort changes', async () => {
    renderTable({ data: many.slice(0, 60), url: '/deals?page=2' })
    await user().click(within(screen.getByRole('columnheader', { name: /Value/ })).getByRole('button'))
    expect(screen.getByText('1–50 of 60')).toBeInTheDocument()
    expect(address()).not.toContain('page=')
  })
})

describe('the sort in the address', () => {
  it('reads one column or several, a minus meaning descending', () => {
    expect(parseSort('stage,-close_date', [])).toEqual([
      { id: 'stage', desc: false },
      { id: 'close_date', desc: true },
    ])
  })

  it('falls back to the default when there is none', () => {
    const fallback = [{ id: 'name', desc: false }]
    expect(parseSort(null, fallback)).toBe(fallback)
    expect(parseSort('', fallback)).toBe(fallback)
  })

  it('writes the same form it reads', () => {
    expect(
      sortToText([
        { id: 'stage', desc: false },
        { id: 'close_date', desc: true },
      ]),
    ).toBe('stage,-close_date')
  })
})
