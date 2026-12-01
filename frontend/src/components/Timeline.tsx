import { ArrowRight, Check, FileText, Mail, Pencil, Phone, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { useSaveActivity } from '../api/queries'
import type { Activity, ActivityKind } from '../api/types'
import { dayOf, todayDay } from '../lib/dates'
import { dayHeading, followUpState, formatTime } from '../lib/format'
import { IconButton } from './Button'
import { type DeleteTarget, DeleteDialog } from './DeleteDialog'
import { ActivityForm } from './forms/ActivityForm'

export const KIND_LOOK: Record<ActivityKind, { name: string; icon: typeof Phone; tint: string; ink: string }> = {
  call: { name: 'Call', icon: Phone, tint: 'var(--color-tint-info)', ink: 'var(--color-info-text)' },
  email: { name: 'Email', icon: Mail, tint: 'var(--color-tint-secondary)', ink: 'var(--color-secondary-text)' },
  note: { name: 'Note', icon: FileText, tint: 'var(--color-tint-mist)', ink: 'var(--color-ink)' },
  stage_change: {
    name: 'Stage change',
    icon: ArrowRight,
    tint: 'var(--color-tint-primary)',
    ink: 'var(--color-primary-text)',
  },
}

export function KindIcon({ kind, size = 26 }: { kind: ActivityKind; size?: number }) {
  const look = KIND_LOOK[kind]
  const Icon = look.icon
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[8px]"
      style={{ width: size, height: size, backgroundColor: look.tint, color: look.ink }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.54)} />
    </span>
  )
}

/** "on Platform subscription, 3 years" or "with Dana Whitfield", as a link. */
export function OnLink({ activity }: { activity: Activity }) {
  if (activity.deal_id && activity.deal_name) {
    return (
      <>
        on{' '}
        <Link to={`/deals/${activity.deal_id}`} className="font-medium text-primary-text hover:underline">
          {activity.deal_name}
        </Link>
      </>
    )
  }
  if (activity.contact_id && activity.contact_name) {
    return (
      <>
        with{' '}
        <Link to={`/contacts/${activity.contact_id}`} className="font-medium text-primary-text hover:underline">
          {activity.contact_name}
        </Link>
      </>
    )
  }
  return null
}

function groupByDay(entries: Activity[]): [string, Activity[]][] {
  const groups = new Map<string, Activity[]>()
  for (const entry of entries) {
    const day = dayOf(entry.occurred_at)
    groups.set(day, [...(groups.get(day) ?? []), entry])
  }
  return [...groups.entries()]
}

type TimelineProps = {
  entries: Activity[] | undefined
  /** On a contact's or an organization's timeline, say what each entry is on. */
  showOn?: boolean
  loading?: boolean
  emptyMessage?: string
}

/** A timeline, newest first, under day headings (spec 3.4). */
export function Timeline({
  entries,
  showOn = false,
  loading = false,
  emptyMessage = 'Nothing has happened here yet.',
}: TimelineProps) {
  const today = todayDay()
  const save = useSaveActivity()
  const [editing, setEditing] = useState<Activity | undefined>()
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null)

  const toggleDone = (activity: Activity) => {
    save.mutate(
      { id: activity.id, input: { follow_up_done: !activity.follow_up_done } },
      {
        onSuccess: (saved) =>
          toast.success(saved.follow_up_done ? 'Follow-up marked done' : 'Follow-up marked not done'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  if (loading) return <p className="m-0 text-ink-muted">Loading the timeline…</p>
  if (!entries || entries.length === 0) return <p className="m-0 text-ink-muted">{emptyMessage}</p>

  return (
    <div>
      {groupByDay(entries).map(([day, group]) => (
        <section key={day} aria-label={dayHeading(day, today)} className="mb-2">
          <h3 className="m-0 mt-3 mb-1 text-[12px] font-semibold text-ink-muted first:mt-0">
            {dayHeading(day, today)}
          </h3>
          <ol className="m-0 list-none p-0">
            {group.map((entry) => {
              const look = KIND_LOOK[entry.kind]
              const followUp = entry.follow_up_date
                ? followUpState(entry.follow_up_date, entry.follow_up_done, today)
                : null
              const isStageChange = entry.kind === 'stage_change'
              return (
                <li
                  key={entry.id}
                  className="flex gap-3 border-b border-hair py-3 last:border-b-0"
                  data-testid="timeline-entry"
                >
                  <KindIcon kind={entry.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 text-[12px] text-ink-muted">
                      <span className="font-medium text-ink">{look.name}</span>
                      <span className="mono text-[11px]">{formatTime(entry.occurred_at)}</span>
                      <span className="shrink-0">by {entry.created_by.name}</span>
                      {showOn && (
                        <span className="min-w-0 truncate">
                          <OnLink activity={entry} />
                        </span>
                      )}
                    </div>
                    <p className="m-0 mt-0.5 text-[14px] whitespace-pre-line">{entry.description}</p>
                    {followUp && (
                      <div className="mt-1.5 flex items-center gap-2 text-[12px]">
                        <span
                          className={`mono text-[11px] font-semibold ${
                            followUp.overdue
                              ? 'text-alert-text'
                              : entry.follow_up_done
                                ? 'text-primary-text'
                                : 'text-ink-muted'
                          }`}
                        >
                          {entry.follow_up_done && <Check size={12} className="mr-1 inline" aria-hidden="true" />}
                          {followUp.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleDone(entry)}
                          className="rounded px-1 font-semibold text-primary-text hover:underline"
                        >
                          {entry.follow_up_done ? 'Mark not done' : 'Mark done'}
                        </button>
                      </div>
                    )}
                  </div>
                  {!isStageChange && (
                    <div className="flex shrink-0 items-start">
                      <IconButton label={`Edit activity: ${entry.description}`} onClick={() => setEditing(entry)}>
                        <Pencil size={14} aria-hidden="true" />
                      </IconButton>
                      <IconButton
                        label={`Delete activity: ${entry.description}`}
                        tone="danger"
                        onClick={() => setDeleting({ kind: 'activities', id: entry.id, name: entry.description })}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </IconButton>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
      <ActivityForm
        open={editing !== undefined}
        onOpenChange={(open) => !open && setEditing(undefined)}
        activity={editing}
      />
      <DeleteDialog target={deleting} onClose={() => setDeleting(null)} />
    </div>
  )
}
