import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { useContacts, useOrganizations, useSaveDeal } from '../../api/queries'
import type { Deal, DealSaved, StageKey } from '../../api/types'
import { addDays, todayDay } from '../../lib/dates'
import { type DealValues, makeDealSchema, parseDollars } from '../../lib/schemas'
import { STAGES, isClosed, usualProbability } from '../../lib/stages'
import { Button } from '../Button'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, Input, Select } from './Field'

const FIELDS = ['name', 'organization_id', 'contact_id', 'stage', 'value_usd', 'probability', 'close_date'] as const

export type DealDefaults = { organizationId?: number; contactId?: number; stage?: StageKey }

type DealFormProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The deal to edit; a new one when left out. */
  deal?: Deal
  /** For a new deal: the organization, contact or stage to start with. */
  defaults?: DealDefaults
  onSaved?: (deal: DealSaved) => void
}

function valuesFor(today: string, deal?: Deal, defaults?: DealDefaults): DealValues {
  const stage = deal?.stage ?? defaults?.stage ?? 'new'
  return {
    name: deal?.name ?? '',
    organization_id: String(deal?.organization_id ?? defaults?.organizationId ?? ''),
    contact_id: String(deal?.contact_id ?? defaults?.contactId ?? ''),
    stage,
    value_usd: deal ? String(deal.value_usd) : '',
    probability: String(deal?.probability ?? usualProbability(stage)),
    close_date: deal?.close_date ?? (isClosed(stage) ? today : addDays(today, 30)),
  }
}

/** The message when a won deal makes its main contact a customer (spec 3.3). */
export function savedMessage(saved: DealSaved): string {
  return saved.new_customer_name ? `Marked as won. ${saved.new_customer_name} is now a customer.` : 'Deal saved'
}

/**
 * Add or edit a deal. Choosing a stage fills in its probability; choosing Won or Lost
 * fills in today's date and fixes the probability. Changing the organization clears
 * the main contact, and the picker only offers the organization's contacts (decision 7).
 */
export function DealForm({ open, onOpenChange, deal, defaults, onSaved }: DealFormProps) {
  const today = todayDay()
  const schema = useMemo(() => makeDealSchema(today), [today])
  const organizations = useOrganizations()
  const contacts = useContacts()
  const save = useSaveDeal()
  const [formError, setFormError] = useState<string | null>(null)

  const form = useForm<DealValues>({ resolver: zodResolver(schema), defaultValues: valuesFor(today, deal, defaults) })
  const { register, handleSubmit, watch, reset, setValue, setError, formState } = form

  useEffect(() => {
    if (open) {
      reset(valuesFor(today, deal, defaults))
      setFormError(null)
    }
    // Only when it opens: a parent may pass new prop objects on every render.
  }, [open])

  const organizationId = watch('organization_id')
  const stage = watch('stage')
  const closed = isClosed(stage)
  const orgContacts = (contacts.data ?? []).filter((c) => String(c.organization_id) === organizationId)
  const noContacts = organizationId !== '' && contacts.isSuccess && orgContacts.length === 0

  const submit = handleSubmit((values) => {
    setFormError(null)
    const input = {
      name: values.name.trim(),
      organization_id: Number(values.organization_id),
      contact_id: Number(values.contact_id),
      stage: values.stage,
      value_usd: parseDollars(values.value_usd) ?? 0,
      probability: Number(values.probability),
      close_date: values.close_date,
    }
    save.mutate(
      { id: deal?.id, input },
      {
        onSuccess: (saved) => {
          toast.success(savedMessage(saved))
          onOpenChange(false)
          onSaved?.(saved)
        },
        onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
      },
    )
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? 'Edit deal' : 'Add deal'}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="deal-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="deal-form" onSubmit={submit} noValidate>
        <FormError>{formError}</FormError>
        <Field label="Name" error={formState.errors.name?.message}>
          {(props) => <Input {...props} {...register('name')} placeholder="Platform subscription, 3 years" />}
        </Field>
        <Field label="Organization" error={formState.errors.organization_id?.message}>
          {(props) => (
            <Select
              {...props}
              {...register('organization_id', { onChange: () => setValue('contact_id', '') })}
            >
              <option value="">Choose an organization</option>
              {(organizations.data ?? []).map((o) => (
                <option key={o.id} value={String(o.id)}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Main contact" error={noContacts ? undefined : formState.errors.contact_id?.message}>
          {(props) =>
            noContacts ? (
              <p id={props.id} role="status" className="m-0 rounded-control bg-tint-secondary px-3 py-2.5 text-[13px]">
                Add a contact to this organization first.
              </p>
            ) : (
              <Select {...props} {...register('contact_id')}>
                <option value="">{organizationId === '' ? 'Choose an organization first' : 'Choose a main contact'}</option>
                {orgContacts.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )
          }
        </Field>
        <Field label="Stage" error={formState.errors.stage?.message}>
          {(props) => (
            <Select
              {...props}
              {...register('stage', {
                onChange: (event) => {
                  const next = event.target.value as StageKey
                  setValue('probability', String(usualProbability(next)), { shouldValidate: formState.isSubmitted })
                  if (isClosed(next)) setValue('close_date', today, { shouldValidate: formState.isSubmitted })
                },
              })}
            >
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Value (USD)" error={formState.errors.value_usd?.message}>
            {(props) => <Input {...props} {...register('value_usd')} inputMode="numeric" placeholder="48000" />}
          </Field>
          <Field
            label="Probability (%)"
            error={formState.errors.probability?.message}
            hint={closed ? `Always ${usualProbability(stage)}% when ${stage === 'won' ? 'won' : 'lost'}` : undefined}
          >
            {(props) => (
              <Input {...props} {...register('probability')} inputMode="numeric" readOnly={closed} aria-readonly={closed} className={closed ? 'bg-soft text-ink-muted' : ''} />
            )}
          </Field>
        </div>
        <Field label={closed ? 'Close date' : 'Expected close date'} error={formState.errors.close_date?.message}>
          {(props) => <Input type="date" {...props} {...register('close_date')} max={closed ? today : undefined} />}
        </Field>
      </form>
    </Dialog>
  )
}
