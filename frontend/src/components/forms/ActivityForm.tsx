import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Mail, Phone } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { useSaveActivity } from '../../api/queries'
import type { Activity, LoggedKind } from '../../api/types'
import { fromZonedInput, toZonedInput } from '../../lib/dates'
import { type ActivityValues, activitySchema } from '../../lib/schemas'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, FormFooter, Input, TextArea } from './Field'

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
    // When is the team's date and time (decision 14), wherever this computer is.
    occurred_at: toZonedInput(activity ? activity.occurred_at : new Date()),
    follow_up_date: activity?.follow_up_date ?? '',
    follow_up_done: activity?.follow_up_done ?? false,
  }
}

/** The name of the record the activity is on, for the dialog's description. */
function targetName(activity?: Activity, on?: ActivityTarget): string {
  if (activity) return activity.deal_name ?? activity.contact_name ?? ''
  return on?.name ?? ''
}

/** Log or edit a note, call or email, with an optional follow-up date (spec 3.1). */
export function ActivityForm({ open, onOpenChange, activity, on }: ActivityFormProps) {
  const save = useSaveActivity()
  const target = targetName(activity, on)

  const saved = () => {
    toast.success(activity ? 'Activity saved' : 'Activity logged')
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={activity ? 'Edit activity' : 'Log activity'}
      description={target ? `On ${target}` : undefined}
      footer={<FormFooter formId="activity-form" saving={save.isPending} onCancel={() => onOpenChange(false)} />}
    >
      <ActivityFields activity={activity} on={on} save={save} onSaved={saved} />
    </Dialog>
  )
}

type ActivityFieldsProps = {
  activity?: Activity
  on?: ActivityTarget
  save: ReturnType<typeof useSaveActivity>
  onSaved: () => void
}

/** The form itself. It mounts each time the dialog opens, so it starts from the current values. */
function ActivityFields({ activity, on, save, onSaved }: ActivityFieldsProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, control, setError, formState } = useForm<ActivityValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: valuesFor(activity),
  })
  const followUp = useWatch({ control, name: 'follow_up_date' })
  const kind = useWatch({ control, name: 'kind' })

  const submit = handleSubmit((values) => {
    setFormError(null)
    const input = {
      kind: values.kind,
      description: values.description.trim(),
      occurred_at: fromZonedInput(values.occurred_at),
      follow_up_date: values.follow_up_date || null,
      follow_up_done: values.follow_up_date ? values.follow_up_done : false,
      ...(activity ? {} : { contact_id: on?.contactId ?? null, deal_id: on?.dealId ?? null }),
    }
    save.mutate(
      { id: activity?.id, input },
      { onSuccess: onSaved, onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)) },
    )
  })

  return (
    <form id="activity-form" onSubmit={submit} noValidate>
      <FormError>{formError}</FormError>
      <fieldset className="mb-4 border-0 p-0">
        <legend className="mb-1.5 block p-0 text-[12px] font-medium">Type</legend>
        <div className="flex gap-2">
          {KINDS.map(({ key, name, icon: Icon }) => (
            <label
              key={key}
              className={`flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-control text-[14px] font-medium ring-1 ring-inset has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                kind === key
                  ? 'bg-tint-primary text-ink ring-primary'
                  : 'bg-panel text-ink-muted ring-field hover:text-ink'
              }`}
            >
              <input type="radio" value={key} className="sr-only" {...register('kind')} />
              <Icon size={15} aria-hidden="true" />
              {name}
            </label>
          ))}
        </div>
        {formState.errors.kind && (
          <p className="m-0 mt-1 text-[12px] font-medium text-alert-text">{formState.errors.kind.message}</p>
        )}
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
  )
}
