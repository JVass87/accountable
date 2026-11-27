import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Mail, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { useSaveActivity } from '../../api/queries'
import type { Activity, LoggedKind } from '../../api/types'
import { toLocalInput } from '../../lib/dates'
import { type ActivityValues, activitySchema } from '../../lib/schemas'
import { Button } from '../Button'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, Input, TextArea } from './Field'

const KINDS: { key: LoggedKind; name: string; icon: typeof Phone }[] = [
  { key: 'note', name: 'Note', icon: FileText },
  { key: 'call', name: 'Call', icon: Phone },
  { key: 'email', name: 'Email', icon: Mail },
]

const FIELDS = ['kind', 'description', 'occurred_at', 'follow_up_date', 'follow_up_done'] as const

/** What a new activity is logged on. */
export type ActivityTarget = { contactId?: number; dealId?: number; name: string }

type ActivityFormProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The activity to edit; a new one when left out. */
  activity?: Activity
  /** For a new activity: the contact or deal it's logged on. */
  on?: ActivityTarget
}

function valuesFor(activity?: Activity): ActivityValues {
  return {
    kind: activity && activity.kind !== 'stage_change' ? activity.kind : 'note',
    description: activity?.description ?? '',
    occurred_at: toLocalInput(activity ? new Date(activity.occurred_at) : new Date()),
    follow_up_date: activity?.follow_up_date ?? '',
    follow_up_done: activity?.follow_up_done ?? false,
  }
}

/** Log or edit a note, call or email, with an optional follow-up date (spec 3.1). */
export function ActivityForm({ open, onOpenChange, activity, on }: ActivityFormProps) {
  const save = useSaveActivity()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<ActivityValues>({ resolver: zodResolver(activitySchema), defaultValues: valuesFor(activity) })
  const { register, handleSubmit, watch, reset, setError, formState } = form

  useEffect(() => {
    if (open) {
      reset(valuesFor(activity))
      setFormError(null)
    }
    // Only when it opens: a parent may pass new prop objects on every render.
  }, [open])

  const followUp = watch('follow_up_date')
  const kind = watch('kind')
  const target = activity ? (activity.deal_name ?? activity.contact_name ?? '') : (on?.name ?? '')

  const submit = handleSubmit((values) => {
    setFormError(null)
    const input = {
      kind: values.kind,
      description: values.description.trim(),
      occurred_at: new Date(values.occurred_at).toISOString(),
      follow_up_date: values.follow_up_date || null,
      follow_up_done: values.follow_up_date ? values.follow_up_done : false,
      ...(activity ? {} : { contact_id: on?.contactId ?? null, deal_id: on?.dealId ?? null }),
    }
    save.mutate(
      { id: activity?.id, input },
      {
        onSuccess: () => {
          toast.success(activity ? 'Activity saved' : 'Activity logged')
          onOpenChange(false)
        },
        onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
      },
    )
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={activity ? 'Edit activity' : 'Log activity'}
      description={target ? `On ${target}` : undefined}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="activity-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="activity-form" onSubmit={submit} noValidate>
        <FormError>{formError}</FormError>
        <fieldset className="mb-4 border-0 p-0">
          <legend className="mb-1.5 block p-0 text-[12px] font-medium">Type</legend>
          <div className="flex gap-2">
            {KINDS.map(({ key, name, icon: Icon }) => (
              <label
                key={key}
                className={`flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control text-[14px] font-medium ring-1 ring-inset has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-info ${
                  kind === key ? 'bg-tint-primary text-ink ring-primary' : 'bg-white text-ink-muted ring-field hover:text-ink'
                }`}
              >
                <input type="radio" value={key} className="sr-only" {...register('kind')} />
                <Icon size={15} aria-hidden="true" />
                {name}
              </label>
            ))}
          </div>
          {formState.errors.kind && <p className="m-0 mt-1 text-[12px] font-medium text-alert-strong">{formState.errors.kind.message}</p>}
        </fieldset>

        <Field label="Description" error={formState.errors.description?.message}>
          {(props) => <TextArea {...props} {...register('description')} />}
        </Field>
        <Field label="When" error={formState.errors.occurred_at?.message}>
          {(props) => <Input type="datetime-local" {...props} {...register('occurred_at')} />}
        </Field>
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <Field label="Follow-up date (optional)" error={formState.errors.follow_up_date?.message}>
              {(props) => <Input type="date" {...props} {...register('follow_up_date')} />}
            </Field>
          </div>
          {followUp && (
            <label className="mb-4 flex h-10 items-center gap-2 text-[14px]">
              <input type="checkbox" className="size-4 accent-primary-text" {...register('follow_up_done')} />
              Done
            </label>
          )}
        </div>
      </form>
    </Dialog>
  )
}
