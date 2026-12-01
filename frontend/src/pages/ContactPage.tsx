import { MessageSquarePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useContacts, useDeals, useTimeline } from '../api/queries'
import { Button } from '../components/Button'
import { type DeleteTarget, DeleteDialog } from '../components/DeleteDialog'
import { ActivityForm } from '../components/forms/ActivityForm'
import { ContactForm } from '../components/forms/ContactForm'
import { DealForm } from '../components/forms/DealForm'
import { BandFigures, Layout } from '../components/Layout'
import { CompactList, CompactRow, DetailList, Panel } from '../components/Panel'
import { StagePill, StatusPill } from '../components/Pill'
import { AddedBy } from '../components/AddedBy'
import { Timeline } from '../components/Timeline'
import { usd } from '../lib/format'
import { isOpen } from '../lib/stages'
import { CloseDate } from './DealsPage'
import { RecordLoading, RecordMissing } from './RecordMissing'

export function ContactPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const contacts = useContacts()
  const deals = useDeals()
  const contact = contacts.data?.find((c) => c.id === id)
  const timeline = useTimeline('contacts', id, contact !== undefined)

  const [editing, setEditing] = useState(false)
  const [addingDeal, setAddingDeal] = useState(false)
  const [logging, setLogging] = useState(false)
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)

  if (contacts.isPending) return <RecordLoading />
  if (!contact) return <RecordMissing kind="contact" table="/contacts" tableName="Contacts" />

  const theirDeals = (deals.data ?? []).filter((d) => d.contact_id === id)
  const open = theirDeals.filter((d) => isOpen(d.stage))

  return (
    <Layout
      title={contact.name}
      accent={[contact.job_title, contact.organization_name].filter(Boolean).join(', ')}
      action={
        <div className="flex gap-2">
          <Button
            variant="primary"
            icon={<MessageSquarePlus size={16} aria-hidden="true" />}
            onClick={() => setLogging(true)}
          >
            Log activity
          </Button>
          <Button variant="onDark" icon={<Pencil size={15} aria-hidden="true" />} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button
            variant="onDark"
            icon={<Trash2 size={15} aria-hidden="true" />}
            onClick={() => setDeleting({ kind: 'contacts', id, name: contact.name })}
          >
            Delete
          </Button>
        </div>
      }
      figures={
        <BandFigures
          items={[
            { label: 'Open deals', value: open.length },
            { label: 'Open pipeline', value: usd(open.reduce((sum, d) => sum + d.value_usd, 0)) },
            {
              label: 'Revenue won',
              value: usd(theirDeals.filter((d) => d.stage === 'won').reduce((sum, d) => sum + d.value_usd, 0)),
            },
          ]}
        />
      }
    >
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-5 flex flex-col gap-4">
          <Panel title="Details">
            <DetailList
              items={[
                { label: 'Status', value: <StatusPill status={contact.status} /> },
                { label: 'Job title', value: contact.job_title },
                {
                  label: 'Organization',
                  value: (
                    <Link
                      to={`/organizations/${contact.organization_id}`}
                      className="text-primary-text hover:underline"
                    >
                      {contact.organization_name}
                    </Link>
                  ),
                },
                {
                  label: 'Email',
                  value: contact.email && (
                    <a href={`mailto:${contact.email}`} className="text-primary-text hover:underline">
                      {contact.email}
                    </a>
                  ),
                },
                { label: 'Phone', value: contact.phone && <span className="mono text-[13px]">{contact.phone}</span> },
              ]}
            />
            <AddedBy record={contact} />
          </Panel>
          <Panel
            title="Deals"
            subtitle="Where they're the main contact"
            aside={
              <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => setAddingDeal(true)}>
                Add deal
              </Button>
            }
          >
            <CompactList empty="Not the main contact on any deal.">
              {theirDeals.map((d) => (
                <CompactRow
                  key={d.id}
                  aside={
                    <>
                      <span className="mono text-[13px]">{usd(d.value_usd)}</span>
                      <StagePill stage={d.stage} />
                    </>
                  }
                >
                  <Link to={`/deals/${d.id}`} className="font-semibold hover:underline">
                    {d.name}
                  </Link>
                  <p className="m-0 text-[12px] text-ink-muted">
                    <CloseDate deal={d} />
                  </p>
                </CompactRow>
              ))}
            </CompactList>
          </Panel>
        </div>
        <Panel
          title="Timeline"
          subtitle="Including the deals where they're the main contact"
          className="col-span-7 self-start"
        >
          <Timeline entries={timeline.data} loading={timeline.isPending} showOn />
        </Panel>
      </div>

      <ContactForm open={editing} onOpenChange={setEditing} contact={contact} />
      <DealForm
        open={addingDeal}
        onOpenChange={setAddingDeal}
        defaults={{ organizationId: contact.organization_id, contactId: id }}
      />
      <ActivityForm open={logging} onOpenChange={setLogging} on={{ contactId: id, name: contact.name }} />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={() => navigate('/contacts')} />
    </Layout>
  )
}
