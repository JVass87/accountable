import { zodResolver } from '@hookform/resolvers/zod'
import { type ReactNode, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ApiError } from '../../api/client'
import { useDeals, useOrganizations, useSaveContact } from '../../api/queries'
import type { Contact, Deal, Organization, Ref } from '../../api/types'
import { type ContactValues, contactSchema, orNull } from '../../lib/schemas'
import { STATUSES } from '../../lib/stages'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, FormFooter, Input, Select } from './Field'

const FIELDS = ['name', 'organization_id', 'email', 'phone', 'job_title', 'status'] as const

type ContactFormProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The contact to edit; a new one when left out. */
  contact?: Contact
  /** For a new contact: the organization to start with. */
  organizationId?: number
  onSaved?: (contact: Contact) => void
}

function valuesFor(contact?: Contact, organizationId?: number): ContactValues {
  return {
    name: contact?.name ?? '',
    organization_id: String(contact?.organization_id ?? organizationId ?? ''),
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    job_title: contact?.job_title ?? '',
    status: contact?.status ?? 'lead',
  }
}

/** Why a main contact can't move organization, with links to their deals (decision 3). */
function moveBlocked(name: string, deals: Ref[]): ReactNode {
  const count = deals.length === 1 ? '1 deal' : `${deals.length} deals`
  return (
    <>
      <p className="m-0">
        {name} is the main contact on {count}, so can't move to another organization yet. Give each deal another main
        contact first:
      </p>
      <ul className="m-0 mt-1.5 list-disc pl-5">
        {deals.map((d) => (
          <li key={d.id}>
            <Link to={`/deals/${d.id}`} className="font-semibold text-primary-text hover:underline">
              {d.name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Add or edit a contact. Every contact belongs to an organization (spec 3.1). */
export function ContactForm({ open, onOpenChange, contact, organizationId, onSaved }: ContactFormProps) {
  const organizations = useOrganizations()
  const deals = useDeals()
  const save = useSaveContact()

  const saved = (result: Contact) => {
    toast.success('Contact saved')
    onOpenChange(false)
    onSaved?.(result)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'Add contact'}
      footer={<FormFooter formId="contact-form" saving={save.isPending} onCancel={() => onOpenChange(false)} />}
    >
      <ContactFields
        contact={contact}
        organizationId={organizationId}
        organizations={organizations.data ?? []}
        deals={deals.data ?? []}
        save={save}
        onSaved={saved}
      />
    </Dialog>
  )
}

type ContactFieldsProps = {
  contact?: Contact
  organizationId?: number
  organizations: Organization[]
  /** Every deal, to spot a main contact moving organization before asking the backend. */
  deals: Deal[]
  save: ReturnType<typeof useSaveContact>
  onSaved: (contact: Contact) => void
}

/** The form itself. It mounts each time the dialog opens, so it starts from the current values. */
function ContactFields({ contact, organizationId, organizations, deals, save, onSaved }: ContactFieldsProps) {
  const [formError, setFormError] = useState<ReactNode>(null)
  const { register, handleSubmit, setError, formState } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: valuesFor(contact, organizationId),
  })

  const submit = handleSubmit((values) => {
    setFormError(null)
    const movesOrganization = contact && Number(values.organization_id) !== contact.organization_id
    if (movesOrganization) {
      const theirDeals = deals.filter((d) => d.contact_id === contact.id).map((d) => ({ id: d.id, name: d.name }))
      if (theirDeals.length > 0) {
        setFormError(moveBlocked(contact.name, theirDeals))
        return
      }
    }
    const input = {
      name: values.name.trim(),
      organization_id: Number(values.organization_id),
      email: orNull(values.email),
      phone: orNull(values.phone),
      job_title: orNull(values.job_title),
      status: values.status,
    }
    save.mutate(
      { id: contact?.id, input },
      {
        onSuccess: onSaved,
        onError: (error) => {
          if (error instanceof ApiError && error.deals.length > 0 && contact) {
            setFormError(moveBlocked(contact.name, error.deals))
          } else {
            setFormError(applyServerErrors(error, setError, FIELDS))
          }
        },
      },
    )
  })

  return (
    <form id="contact-form" onSubmit={submit} noValidate>
      <FormError>{formError}</FormError>
      <Field label="Name" error={formState.errors.name?.message}>
        {(props) => <Input {...props} {...register('name')} placeholder="Dana Whitfield" />}
      </Field>
      <Field label="Organization" error={formState.errors.organization_id?.message}>
        {(props) => (
          <Select {...props} {...register('organization_id')}>
            <option value="">Choose an organization</option>
            {organizations.map((o) => (
              <option key={o.id} value={String(o.id)}>
                {o.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Job title" error={formState.errors.job_title?.message}>
        {(props) => <Input {...props} {...register('job_title')} />}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Email" error={formState.errors.email?.message}>
          {(props) => <Input type="email" {...props} {...register('email')} />}
        </Field>
        <Field label="Phone" error={formState.errors.phone?.message}>
          {(props) => <Input type="tel" {...props} {...register('phone')} />}
        </Field>
      </div>
      <Field label="Status" error={formState.errors.status?.message}>
        {(props) => (
          <Select {...props} {...register('status')}>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </form>
  )
}
