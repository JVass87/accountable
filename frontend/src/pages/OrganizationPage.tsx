import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useContacts, useDeals, useOrganizations, useTimeline } from '../api/queries'
import { Button } from '../components/Button'
import { type DeleteTarget, DeleteDialog } from '../components/DeleteDialog'
import { ContactForm } from '../components/forms/ContactForm'
import { DealForm } from '../components/forms/DealForm'
import { OrganizationForm } from '../components/forms/OrganizationForm'
import { BandFigures, Layout } from '../components/Layout'
import { CompactList, CompactRow, DetailList, Panel } from '../components/Panel'
import { StagePill, StatusPill } from '../components/Pill'
import { AddedBy } from '../components/AddedBy'
import { Timeline } from '../components/Timeline'
import { usd } from '../lib/format'
import { isOpen } from '../lib/stages'
import { CloseDate } from './DealsPage'
import { siteName } from './OrganizationsPage'
import { RecordLoading, RecordMissing } from './RecordMissing'

export function OrganizationPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const organizations = useOrganizations()
  const contacts = useContacts()
  const deals = useDeals()
  const organization = organizations.data?.find((o) => o.id === id)
  const timeline = useTimeline('organizations', id, organization !== undefined)

  const [editing, setEditing] = useState(false)
  const [addingContact, setAddingContact] = useState(false)
  const [addingDeal, setAddingDeal] = useState(false)
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)

  if (organizations.isPending) return <RecordLoading />
  if (!organization) return <RecordMissing kind="organization" table="/organizations" tableName="Organizations" />

  const theirContacts = (contacts.data ?? []).filter((c) => c.organization_id === id)
  const theirDeals = (deals.data ?? []).filter((d) => d.organization_id === id)
  const open = theirDeals.filter((d) => isOpen(d.stage))
  const expected = open.reduce((sum, d) => sum + d.expected_revenue, 0)
  const won = theirDeals.filter((d) => d.stage === 'won').reduce((sum, d) => sum + d.value_usd, 0)

  return (
    <Layout
      title={organization.name}
      accent={organization.industry ?? undefined}
      action={
        <div className="flex gap-2">
          <Button variant="onDark" icon={<Pencil size={15} aria-hidden="true" />} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button
            variant="onDark"
            icon={<Trash2 size={15} aria-hidden="true" />}
            onClick={() => setDeleting({ kind: 'organizations', id, name: organization.name })}
          >
            Delete
          </Button>
        </div>
      }
      figures={
        <BandFigures
          items={[
            { label: 'Open pipeline', value: usd(organization.open_pipeline) },
            { label: 'Expected revenue', value: usd(expected) },
            { label: 'Revenue won', value: usd(won), tone: won > 0 ? 'good' : undefined },
          ]}
        />
      }
    >
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-5 flex flex-col gap-4">
          <Panel title="Details">
            <DetailList
              items={[
                { label: 'Industry', value: organization.industry },
                {
                  label: 'Website',
                  value: organization.website && (
                    <a
                      href={organization.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary-text hover:underline"
                    >
                      {siteName(organization.website)}
                    </a>
                  ),
                },
                {
                  label: 'Notes',
                  value: organization.notes && <span className="whitespace-pre-line">{organization.notes}</span>,
                },
              ]}
            />
            <AddedBy record={organization} />
          </Panel>
          <Panel
            title="Contacts"
            subtitle={`${theirContacts.length} ${theirContacts.length === 1 ? 'contact' : 'contacts'}`}
            aside={
              <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => setAddingContact(true)}>
                Add contact
              </Button>
            }
          >
            <CompactList empty="No contacts yet.">
              {theirContacts.map((c) => (
                <CompactRow key={c.id} aside={<StatusPill status={c.status} />}>
                  <Link to={`/contacts/${c.id}`} className="font-semibold hover:underline">
                    {c.name}
                  </Link>
                  {c.job_title && <p className="m-0 text-[12px] text-ink-muted">{c.job_title}</p>}
                </CompactRow>
              ))}
            </CompactList>
          </Panel>
          <Panel
            title="Deals"
            subtitle={`${theirDeals.length} ${theirDeals.length === 1 ? 'deal' : 'deals'}`}
            aside={
              <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => setAddingDeal(true)}>
                Add deal
              </Button>
            }
          >
            <CompactList empty="No deals yet.">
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
                  <p className="m-0 flex items-center gap-2 text-[12px] text-ink-muted">
                    {d.contact_name} · <CloseDate deal={d} />
                    {d.is_late && <span className="sr-only">Late</span>}
                  </p>
                </CompactRow>
              ))}
            </CompactList>
          </Panel>
        </div>
        <Panel title="Timeline" subtitle="Everything with its contacts and deals" className="col-span-7 self-start">
          <Timeline entries={timeline.data} loading={timeline.isPending} showOn />
        </Panel>
      </div>

      <OrganizationForm open={editing} onOpenChange={setEditing} organization={organization} />
      <ContactForm open={addingContact} onOpenChange={setAddingContact} organizationId={id} />
      <DealForm open={addingDeal} onOpenChange={setAddingDeal} defaults={{ organizationId: id }} />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={() => navigate('/organizations')} />
    </Layout>
  )
}
