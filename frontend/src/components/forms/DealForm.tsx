import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { type UseFormRegisterReturn, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { useContacts, useOrganizations, useSaveDeal } from '../../api/queries'
import type { Contact, Day, Deal, DealSaved, Organization, StageKey } from '../../api/types'
import { addDays, todayDay } from '../../lib/dates'
import { type DealValues, makeDealSchema, parseDollars } from '../../lib/schemas'
import { STAGES, isClosed, usualProbability } from '../../lib/stages'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, FormFooter, Input, Select } from './Field'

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

function dealValues(deal: Deal): DealValues {
  return {
    name: deal.name,
    organization_id: String(deal.organization_id),
    contact_id: String(deal.contact_id),
    stage: deal.stage,
    value_usd: String(deal.value_usd),
    probability: String(deal.probability),
    close_date: deal.close_date,
  }
}

/** A new deal takes its stage's probability, and closes in 30 days, or today if it's already Won or Lost. */
function newDealValues(today: Day, { organizationId, contactId, stage = 'new' }: DealDefaults = {}): DealValues {
  return {
    name: '',
    organization_id: String(organizationId ?? ''),
    contact_id: String(contactId ?? ''),
    stage,
    value_usd: '',
    probability: String(usualProbability(stage)),
    close_date: isClosed(stage) ? today : addDays(today, 30),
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
  const organizations = useOrganizations()
  const contacts = useContacts()
  const save = useSaveDeal()

  const saved = (result: DealSaved) => {
    toast.success(savedMessage(result))
    onOpenChange(false)
    onSaved?.(result)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? 'Edit deal' : 'Add deal'}
      footer={<FormFooter formId="deal-form" saving={save.isPending} onCancel={() => onOpenChange(false)} />}
    >
      <DealFields
        deal={deal}
        defaults={defaults}
        organizations={organizations.data ?? []}
        contacts={contacts.data}
        save={save}
        onSaved={saved}
      />
    </Dialog>
  )
}

type DealFieldsProps = {
  deal?: Deal
  defaults?: DealDefaults
  organizations: Organization[]
  /** Every contact, or undefined while they load. */
  contacts: Contact[] | undefined
  save: ReturnType<typeof useSaveDeal>
  onSaved: (deal: DealSaved) => void
}

/** The form itself. It mounts each time the dialog opens, so it starts from the current values. */
function DealFields({ deal, defaults, organizations, contacts, save, onSaved }: DealFieldsProps) {
  const today = todayDay()
  const schema = useMemo(() => makeDealSchema(today), [today])
  const [formError, setFormError] = useState<string | null>(null)
  const { register, handleSubmit, control, setValue, setError, formState } = useForm<DealValues>({
    resolver: zodResolver(schema),
    defaultValues: deal ? dealValues(deal) : newDealValues(today, defaults),
  })
  const organizationId = useWatch({ control, name: 'organization_id' })
  const stage = useWatch({ control, name: 'stage' })
  const closed = isClosed(stage)
  const errors = formState.errors

  /** A new stage brings its probability, and Won or Lost bring today's date. */
  const fillFromStage = (next: StageKey) => {
    const options = { shouldValidate: formState.isSubmitted }
    setValue('probability', String(usualProbability(next)), options)
    if (isClosed(next)) setValue('close_date', today, options)
  }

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
      { onSuccess: onSaved, onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)) },
    )
  })

  return (
    <form id="deal-form" onSubmit={submit} noValidate>
      <FormError>{formError}</FormError>
      <Field label="Name" error={errors.name?.message}>
        {(props) => <Input {...props} {...register('name')} placeholder="Platform subscription, 3 years" />}
      </Field>
      <Field label="Organization" error={errors.organization_id?.message}>
        {(props) => (
          <Select {...props} {...register('organization_id', { onChange: () => setValue('contact_id', '') })}>
            <option value="">Choose an organization</option>
            {organizations.map((o) => (
              <option key={o.id} value={String(o.id)}>
                {o.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <MainContactField
        organizationId={organizationId}
        contacts={contacts}
        error={errors.contact_id?.message}
        registration={register('contact_id')}
      />
      <Field label="Stage" error={errors.stage?.message}>
        {(props) => (
          <Select
            {...props}
            {...register('stage', { onChange: (event) => fillFromStage(event.target.value as StageKey) })}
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
        <Field label="Value (USD)" error={errors.value_usd?.message}>
          {(props) => <Input {...props} {...register('value_usd')} inputMode="numeric" placeholder="48000" />}
        </Field>
        <ProbabilityField stage={stage} error={errors.probability?.message} registration={register('probability')} />
      </div>
      <Field label={closed ? 'Close date' : 'Expected close date'} error={errors.close_date?.message}>
        {(props) => <Input type="date" {...props} {...register('close_date')} max={closed ? today : undefined} />}
      </Field>
    </form>
  )
}

type MainContactFieldProps = {
  organizationId: string
  contacts: Contact[] | undefined
  error?: string
  registration: UseFormRegisterReturn<'contact_id'>
}

/** Offers only the chosen organization's contacts, or says to add one first. */
function MainContactField({ organizationId, contacts, error, registration }: MainContactFieldProps) {
  const orgContacts = (contacts ?? []).filter((c) => String(c.organization_id) === organizationId)
  const noContacts = organizationId !== '' && contacts !== undefined && orgContacts.length === 0

  if (noContacts) {
    return (
      <Field label="Main contact">
        {(props) => (
          <p id={props.id} role="status" className="m-0 rounded-control bg-tint-secondary px-3 py-2.5 text-[13px]">
            Add a contact to this organization first.
          </p>
        )}
      </Field>
    )
  }
  return (
    <Field label="Main contact" error={error}>
      {(props) => (
        <Select {...props} {...registration}>
          <option value="">{organizationId === '' ? 'Choose an organization first' : 'Choose a main contact'}</option>
          {orgContacts.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  )
}

type ProbabilityFieldProps = {
  stage: StageKey
  error?: string
  registration: UseFormRegisterReturn<'probability'>
}

/** Open stages take a probability by hand; Won and Lost fix it. */
function ProbabilityField({ stage, error, registration }: ProbabilityFieldProps) {
  const closed = isClosed(stage)
  return (
    <Field
      label="Probability (%)"
      error={error}
      hint={closed ? `Always ${usualProbability(stage)}% when ${stage === 'won' ? 'won' : 'lost'}` : undefined}
    >
      {(props) => (
        <Input
          {...props}
          {...registration}
          inputMode="numeric"
          readOnly={closed}
          aria-readonly={closed}
          className={closed ? 'bg-soft text-ink-muted' : ''}
        />
      )}
    </Field>
  )
}
