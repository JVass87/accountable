import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { StageKey } from '../api/types'
import { stageName, stageOrder } from '../lib/stages'
import { type Column, DataTable } from './DataTable'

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
  { id: 'value', accessorKey: 'value', header: 'Value', sortFn: 'basic' },
]

const rows: Row[] = [
  { id: 1, name: 'Store rollout', stage: 'negotiation', value: 210000 },
  { id: 2, name: 'Data migration', stage: 'new', value: 9500 },
  { id: 3, name: 'Mobile banking', stage: 'won', value: 86000 },
  { id: 4, name: 'Analytics add-on', stage: 'proposal', value: 21500 },
]

function renderTable(data: Row[] = rows, url = '/deals') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <DataTable
        data={data}
        columns={columns}
        searchColumns={['name']}
        searchLabel="Search deals"
        defaultSort={[{ id: 'name', desc: false }]}
        rowHref={(row) => `/deals/${row.id}`}
        rowName={(row) => row.name}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        emptyMessage="No deals yet. Add the first one."
        noMatchMessage={(q) => `No deals match "${q}".`}
      />
    </MemoryRouter>,
  )
}

function names() {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]!.textContent)
}

describe('DataTable', () => {
  it('starts with its default sort', () => {
    renderTable()
    expect(names()).toEqual(['Analytics add-on', 'Data migration', 'Mobile banking', 'Store rollout'])
  })

  it('searches ignoring capital letters', async () => {
    renderTable()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search deals' }), 'MOBILE')
    expect(names()).toEqual(['Mobile banking'])
  })

  it('sorts on a heading click and reverses on a second', async () => {
    renderTable()
    const heading = screen.getByRole('button', { name: 'Value' })
    await userEvent.click(heading)
    const first = names()
    await userEvent.click(heading)
    expect(names()).toEqual([...first].reverse())
    expect(new Set(first)).toEqual(new Set(rows.map((r) => r.name)))
    expect(screen.getByRole('columnheader', { name: /Value/ })).toHaveAttribute('aria-sort')
  })

  it('sorts stage in pipeline order', async () => {
    renderTable()
    await userEvent.click(screen.getByRole('button', { name: 'Stage' }))
    const order = names()
    const ascending = ['Data migration', 'Analytics add-on', 'Store rollout', 'Mobile banking']
    expect([ascending, [...ascending].reverse()]).toContainEqual(order)
  })

  it('reads its search and sort from the address', () => {
    renderTable(rows, '/deals?q=data&sort=-value')
    expect(screen.getByRole('searchbox')).toHaveValue('data')
    expect(names()).toEqual(['Data migration'])
  })

  it('says when there is nothing yet', () => {
    renderTable([])
    expect(screen.getByText('No deals yet. Add the first one.')).toBeInTheDocument()
  })

  it('says when nothing matches', async () => {
    renderTable()
    await userEvent.type(screen.getByRole('searchbox'), 'acme')
    expect(screen.getByText('No deals match "acme".')).toBeInTheDocument()
  })

  it('names each row action', () => {
    renderTable()
    expect(screen.getByRole('button', { name: 'Edit Store rollout' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Store rollout' })).toBeInTheDocument()
  })
})
