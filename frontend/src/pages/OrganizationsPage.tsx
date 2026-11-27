import type { SortingState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useOrganizations } from '../api/queries'
import type { Organization } from '../api/types'
import { Button } from '../components/Button'
import { type Column, DataTable } from '../components/DataTable'
import { type DeleteTarget, DeleteDialog } from '../components/DeleteDialog'
import { OrganizationForm } from '../components/forms/OrganizationForm'
import { Layout } from '../components/Layout'
import { Panel } from '../components/Panel'
import { usd } from '../lib/format'

const DEFAULT_SORT: SortingState = [{ id: 'name', desc: false }]
const SEARCH = ['name', 'industry', 'website']

/** "https://larkspur.example/" shown as "larkspur.example". */
export function siteName(url: string): string {
  return url.replace(/^[a-z]+:\/\//i, '').replace(/\/$/, '')
}

const columns: Column<Organization>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name', sortFn: 'text' },
  {
    id: 'industry',
    accessorFn: (o) => o.industry ?? undefined,
    header: 'Industry',
    sortFn: 'text',
    sortUndefined: 'last',
    cell: ({ getValue }) => (getValue() as string | undefined) ?? <span className="text-ink-muted">–</span>,
  },
  {
    id: 'website',
    accessorFn: (o) => o.website ?? undefined,
    header: 'Website',
    sortFn: 'text',
    sortUndefined: 'last',
    cell: ({ getValue }) => {
      const url = getValue() as string | undefined
      if (!url) return <span className="text-ink-muted">–</span>
      return (
        <a href={url} target="_blank" rel="noreferrer" className="text-primary-text hover:underline">
          {siteName(url)}
        </a>
      )
    },
  },
  {
    id: 'contacts',
    accessorKey: 'contact_count',
    header: 'Contacts',
    sortFn: 'basic',
    meta: { align: 'right' },
    cell: ({ getValue }) => <span className="mono">{getValue() as number}</span>,
  },
  {
    id: 'open_deals',
    accessorKey: 'open_deal_count',
    header: 'Open deals',
    sortFn: 'basic',
    meta: { align: 'right' },
    cell: ({ getValue }) => <span className="mono">{getValue() as number}</span>,
  },
  {
    id: 'open_pipeline',
    accessorKey: 'open_pipeline',
    header: 'Open pipeline',
    sortFn: 'basic',
    meta: { align: 'right' },
    cell: ({ getValue }) => <span className="mono">{usd(getValue() as number)}</span>,
  },
]

export function OrganizationsPage() {
  const organizations = useOrganizations()
  const [form, setForm] = useState<{ open: boolean; organization?: Organization }>({ open: false })
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)
  const count = organizations.data?.length

  return (
    <Layout
      title="Organizations"
      accent={count === undefined ? undefined : `${count} ${count === 1 ? 'organization' : 'organizations'}`}
      action={
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setForm({ open: true })}>
          Add organization
        </Button>
      }
    >
      <Panel>
        <DataTable
          data={organizations.data ?? []}
          loading={organizations.isPending}
          columns={columns}
          searchColumns={SEARCH}
          searchLabel="Search organizations"
          defaultSort={DEFAULT_SORT}
          rowHref={(o) => `/organizations/${o.id}`}
          rowName={(o) => o.name}
          onEdit={(organization) => setForm({ open: true, organization })}
          onDelete={(o) => setDeleting({ kind: 'organizations', id: o.id, name: o.name })}
          emptyMessage="No organizations yet. Add the first one."
          noMatchMessage={(q) => `No organizations match "${q}".`}
        />
      </Panel>
      <OrganizationForm
        open={form.open}
        organization={form.organization}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
      />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} />
    </Layout>
  )
}
