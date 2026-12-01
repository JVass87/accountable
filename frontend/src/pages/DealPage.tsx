import { Check, MessageSquarePlus, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { useDeals, useSaveDeal, useTimeline } from '../api/queries'
import type { Deal, StageKey } from '../api/types'
import { Button } from '../components/Button'
import { type DeleteTarget, DeleteDialog } from '../components/DeleteDialog'
import { ActivityForm } from '../components/forms/ActivityForm'
import { DealForm, savedMessage } from '../components/forms/DealForm'
import { BandFigures, Layout } from '../components/Layout'
import { DetailList, Panel } from '../components/Panel'
import { LatePill, StagePill } from '../components/Pill'
import { AddedBy } from '../components/AddedBy'
import { Timeline } from '../components/Timeline'
import { formatDay, usd } from '../lib/format'
import { STAGES } from '../lib/stages'
import { RecordLoading, RecordMissing } from './RecordMissing'

/** The six stages in order; clicking one moves the deal there, with every rule of spec 3.3. */
function StageSelector({ deal }: { deal: Deal }) {
  const save = useSaveDeal()
  const [pending, setPending] = useState<StageKey | null>(null)

  const choose = (stage: StageKey) => {
    if (stage === deal.stage || save.isPending) return
    setPending(stage)
    save.mutate(
      { id: deal.id, input: { stage } },
      {
        onSuccess: (saved) =>
          toast.success(
            saved.new_customer_name ? savedMessage(saved) : `Moved to ${STAGES.find((s) => s.key === stage)!.name}`,
          ),
        onError: (error) => toast.error(errorMessage(error)),
        onSettled: () => setPending(null),
      },
    )
  }

  return (
    <div role="group" aria-label="Stage" className="grid grid-cols-3 gap-1.5">
      {STAGES.map((s, index) => {
        const current = s.key === deal.stage
        const passed = index < STAGES.findIndex((x) => x.key === deal.stage) && s.open
        return (
          <button
            key={s.key}
            type="button"
            aria-pressed={current}
            onClick={() => choose(s.key)}
            disabled={pending !== null}
            className={`flex h-11 flex-col items-center justify-center rounded-control text-[13px] font-semibold ring-inset transition ${
              current ? 'text-ink ring-2' : 'bg-soft text-ink-muted hover:bg-tint-mist hover:text-ink'
            } ${pending === s.key ? 'animate-pulse' : ''}`}
            style={current ? { backgroundColor: s.tint, ['--tw-ring-color' as string]: s.color } : undefined}
          >
            <span className="flex items-center gap-1.5">
              {current ? (
                <Check size={13} aria-hidden="true" />
              ) : (
                <span
                  className="size-[7px] rounded-full"
                  style={{ backgroundColor: passed ? s.color : 'var(--color-dot-idle)' }}
                  aria-hidden="true"
                />
              )}
              {s.name}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function DealPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const deals = useDeals()
  const deal = deals.data?.find((d) => d.id === id)
  const timeline = useTimeline('deals', id, deal !== undefined)

  const [editing, setEditing] = useState(false)
  const [logging, setLogging] = useState(false)
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)

  if (deals.isPending) return <RecordLoading />
  if (!deal) return <RecordMissing kind="deal" table="/deals" tableName="Deals" />

  return (
    <Layout
      title={deal.name}
      accent={deal.organization_name}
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
            onClick={() => setDeleting({ kind: 'deals', id, name: deal.name })}
          >
            Delete
          </Button>
        </div>
      }
      figures={
        <BandFigures
          items={[
            { label: 'Value', value: usd(deal.value_usd) },
            { label: 'Probability', value: `${deal.probability}%` },
            { label: 'Expected revenue', value: usd(deal.expected_revenue) },
            {
              label: deal.stage === 'won' || deal.stage === 'lost' ? 'Closed' : 'Expected close',
              value: formatDay(deal.close_date),
              tone: deal.is_late ? 'alert' : undefined,
              note: deal.is_late ? 'Late' : undefined,
            },
          ]}
        />
      }
    >
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-5 flex flex-col gap-4">
          <Panel title="Stage" subtitle="Click a stage to move the deal there">
            <StageSelector deal={deal} />
          </Panel>
          <Panel title="Details">
            <DetailList
              items={[
                { label: 'Stage', value: <StagePill stage={deal.stage} /> },
                {
                  label: 'Organization',
                  value: (
                    <Link to={`/organizations/${deal.organization_id}`} className="text-primary-text hover:underline">
                      {deal.organization_name}
                    </Link>
                  ),
                },
                {
                  label: 'Main contact',
                  value: (
                    <Link to={`/contacts/${deal.contact_id}`} className="text-primary-text hover:underline">
                      {deal.contact_name}
                    </Link>
                  ),
                },
                { label: 'Value', value: <span className="mono">{usd(deal.value_usd)}</span> },
                { label: 'Probability', value: <span className="mono">{deal.probability}%</span> },
                { label: 'Expected revenue', value: <span className="mono">{usd(deal.expected_revenue)}</span> },
                {
                  label: 'Close date',
                  value: (
                    <span className="inline-flex items-center gap-2">
                      <span className={`mono ${deal.is_late ? 'font-semibold text-alert-text' : ''}`}>
                        {formatDay(deal.close_date)}
                      </span>
                      {deal.is_late && <LatePill />}
                    </span>
                  ),
                },
              ]}
            />
            <AddedBy record={deal} />
          </Panel>
        </div>
        <Panel title="Timeline" className="col-span-7 self-start">
          <Timeline entries={timeline.data} loading={timeline.isPending} />
        </Panel>
      </div>

      <DealForm open={editing} onOpenChange={setEditing} deal={deal} />
      <ActivityForm open={logging} onOpenChange={setLogging} on={{ dealId: id, name: deal.name }} />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={() => navigate('/deals')} />
    </Layout>
  )
}
