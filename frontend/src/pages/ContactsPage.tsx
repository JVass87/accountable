import type { SortingState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useContacts } from '../api/queries'
import type { Contact, StatusKey } from '../api/types'
import { Button } from '../components/Button'
import { type Column, DataTable } from '../components/DataTable'
import { type DeleteTarget, DeleteDialog } from '../components/DeleteDialog'
import { ContactForm } from '../components/forms/ContactForm'
import { Layout } from '../components/Layout'
import { Panel } from '../components/Panel'
import { StatusPill } from '../components/Pill'
import { STATUSES, statusOrder } from '../lib/stages'

const DEFAULT_SORT: SortingState = [{ id: 'name', desc: false }]
const SEARCH = ['name', 'job_title', 'organization', 'email', 'phone']

const dash = <span className="text-ink-muted">–</span>

const columns: Column<Contact>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name', sortFn: 'text' },
  {
    id: 'job_title',
    accessorFn: (c) => c.job_title ?? undefined,
    header: 'Job title',
    sortFn: 'text',
    sortUndefined: 'last',
    cell: ({ getValue }) => (getValue() as string | undefined) ?? dash,
  },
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
    id: 'email',
    accessorFn: (c) => c.email ?? undefined,
    header: 'Email',
    sortFn: 'text',
    sortUndefined: 'last',
    cell: ({ getValue }) => {
      const email = getValue() as string | undefined
      return email ? (
        <a href={`mailto:${email}`} className="text-primary-text hover:underline">
          {email}
        </a>
      ) : (
        dash
      )
    },
  },
  {
    id: 'phone',
    accessorFn: (c) => c.phone ?? undefined,
    header: 'Phone',
    sortFn: 'text',
    sortUndefined: 'last',
    cell: ({ getValue }) => (
      <span className="mono text-[13px] whitespace-nowrap">{(getValue() as string | undefined) ?? '–'}</span>
    ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    sortFn: (a, b, id) => statusOrder(a.getValue(id) as StatusKey) - statusOrder(b.getValue(id) as StatusKey),
    cell: ({ getValue }) => <StatusPill status={getValue() as StatusKey} />,
  },
]

const FILTERS: { key: StatusKey | 'all'; name: string }[] = [
  { key: 'all', name: 'All' },
  ...STATUSES.map((s) => ({ key: s.key, name: s.plural })),
]

function StatusFilter({ contacts }: { contacts: Contact[] }) {
  const [params, setParams] = useSearchParams()
  const current = (params.get('status') ?? 'all') as StatusKey | 'all'
  const counts = useMemo(() => {
    const byStatus: Record<string, number> = { all: contacts.length }
    for (const c of contacts) byStatus[c.status] = (byStatus[c.status] ?? 0) + 1
    return byStatus
  }, [contacts])

  return (
    <div role="group" aria-label="Filter by status" className="flex gap-1 rounded-control bg-soft p-1">
      {FILTERS.map((f) => {
        const active = current === f.key
        return (
          <button
            key={f.key}
            type="button"
            aria-pressed={active}
            onClick={() =>
              setParams(
                (p) => {
                  const next = new URLSearchParams(p)
                  if (f.key === 'all') next.delete('status')
                  else next.set('status', f.key)
                  next.delete('page')
                  return next
                },
                { replace: true },
              )
            }
            className={`flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium ${
              active ? 'bg-panel text-ink shadow-panel' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {f.name}
            <span className="mono text-[11px] text-ink-muted">{counts[f.key] ?? 0}</span>
          </button>
        )
      })}
    </div>
  )
}

export function ContactsPage() {
  const contacts = useContacts()
  const [params] = useSearchParams()
  const [form, setForm] = useState<{ open: boolean; contact?: Contact }>({ open: false })
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)
  const status = params.get('status')
  const all = useMemo(() => contacts.data ?? [], [contacts.data])
  const shown = useMemo(() => (status ? all.filter((c) => c.status === status) : all), [all, status])

  return (
    <Layout
      title="Contacts"
      accent={contacts.data ? `${all.length} ${all.length === 1 ? 'contact' : 'contacts'}` : undefined}
      action={
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setForm({ open: true })}>
          Add contact
        </Button>
      }
    >
      <Panel>
        <DataTable
          data={shown}
          loading={contacts.isPending}
          columns={columns}
          searchColumns={SEARCH}
          searchLabel="Search contacts"
          defaultSort={DEFAULT_SORT}
          rowHref={(c) => `/contacts/${c.id}`}
          rowName={(c) => c.name}
          onEdit={(contact) => setForm({ open: true, contact })}
          onDelete={(c) => setDeleting({ kind: 'contacts', id: c.id, name: c.name })}
          emptyMessage={status ? 'No contacts with this status yet.' : 'No contacts yet. Add the first one.'}
          noMatchMessage={(q) => `No contacts match "${q}".`}
          toolbar={<StatusFilter contacts={all} />}
        />
      </Panel>
      <ContactForm open={form.open} contact={form.contact} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} />
    </Layout>
  )
}
