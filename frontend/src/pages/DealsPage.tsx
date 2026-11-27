import type { SortingState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useDeals } from '../api/queries'
import type { Deal, StageKey } from '../api/types'
import { Button } from '../components/Button'
import { type Column, DataTable } from '../components/DataTable'
import { type DeleteTarget, DeleteDialog } from '../components/DeleteDialog'
import { DealForm } from '../components/forms/DealForm'
import { Layout } from '../components/Layout'
import { Panel } from '../components/Panel'
import { LatePill, StagePill } from '../components/Pill'
import { formatDay, usd } from '../lib/format'
import { stageOrder } from '../lib/stages'

const DEFAULT_SORT: SortingState = [
  { id: 'stage', desc: false },
  { id: 'close_date', desc: false },
]
const SEARCH = ['name', 'organization', 'contact']

/** A deal's close date, in deep Raspberry with a Late pill when it's late. */
export function CloseDate({ deal }: { deal: Deal }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={`mono text-[13px] ${deal.is_late ? 'font-semibold text-alert-strong' : ''}`}>
        {formatDay(deal.close_date)}
      </span>
      {deal.is_late && <LatePill />}
    </span>
  )
}

export const dealColumns: Column<Deal>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name', sortFn: 'text' },
  {
    id: 'organization',
    accessorKey: 'organization_name',
    header: 'Organization',
    sortFn: 'text',
    cell: ({ row, getValue }) => (
      <Link to={`/organizations/${row.original.organization_id}`} className="text-primary-text hover:underline">
        {getValue() as string}
      </Link>
    ),
  },
  {
    id: 'contact',
    accessorKey: 'contact_name',
    header: 'Main contact',
    sortFn: 'text',
    cell: ({ row, getValue }) => (
      <Link to={`/contacts/${row.original.contact_id}`} className="text-primary-text hover:underline">
        {getValue() as string}
      </Link>
    ),
  },
  {
    id: 'stage',
    accessorKey: 'stage',
    header: 'Stage',
    sortFn: (a, b, id) => stageOrder(a.getValue(id) as StageKey) - stageOrder(b.getValue(id) as StageKey),
    cell: ({ getValue }) => <StagePill stage={getValue() as StageKey} />,
  },
  {
    id: 'value',
    accessorKey: 'value_usd',
    header: 'Value',
    sortFn: 'basic',
    meta: { align: 'right' },
    cell: ({ getValue }) => <span className="mono">{usd(getValue() as number)}</span>,
  },
  {
    id: 'probability',
    accessorKey: 'probability',
    header: 'Probability',
    sortFn: 'basic',
    meta: { align: 'right' },
    cell: ({ getValue }) => <span className="mono">{getValue() as number}%</span>,
  },
  {
    id: 'expected',
    accessorKey: 'expected_revenue',
    header: 'Expected revenue',
    sortFn: 'basic',
    meta: { align: 'right' },
    cell: ({ getValue }) => <span className="mono">{usd(getValue() as number)}</span>,
  },
  {
    id: 'close_date',
    accessorKey: 'close_date',
    header: 'Close date',
    sortFn: 'text',
    cell: ({ row }) => <CloseDate deal={row.original} />,
  },
]

export function DealsPage() {
  const deals = useDeals()
  const [form, setForm] = useState<{ open: boolean; deal?: Deal }>({ open: false })
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)
  const count = deals.data?.length

  return (
    <Layout
      title="Deals"
      accent={count === undefined ? undefined : `${count} ${count === 1 ? 'deal' : 'deals'}`}
      action={
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setForm({ open: true })}>
          Add deal
        </Button>
      }
    >
      <Panel>
        <DataTable
          data={deals.data ?? []}
          loading={deals.isPending}
          columns={dealColumns}
          searchColumns={SEARCH}
          searchLabel="Search deals"
          defaultSort={DEFAULT_SORT}
          rowHref={(d) => `/deals/${d.id}`}
          rowName={(d) => d.name}
          onEdit={(deal) => setForm({ open: true, deal })}
          onDelete={(d) => setDeleting({ kind: 'deals', id: d.id, name: d.name })}
          emptyMessage="No deals yet. Add the first one."
          noMatchMessage={(q) => `No deals match "${q}".`}
        />
      </Panel>
      <DealForm open={form.open} deal={form.deal} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} />
    </Layout>
  )
}
