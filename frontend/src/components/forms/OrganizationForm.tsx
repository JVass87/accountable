import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { useOrganizations, useSaveOrganization } from '../../api/queries'
import type { Organization } from '../../api/types'
import { type OrganizationValues, orNull, organizationSchema } from '../../lib/schemas'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, FormFooter, Input, TextArea } from './Field'

const FIELDS = ['name', 'website', 'industry', 'notes'] as const

type OrganizationFormProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The organization to edit; a new one when left out. */
  organization?: Organization
  onSaved?: (organization: Organization) => void
}

function valuesFor(organization?: Organization): OrganizationValues {
  return {
    name: organization?.name ?? '',
    website: organization?.website ?? '',
    industry: organization?.industry ?? '',
    notes: organization?.notes ?? '',
  }
}

/** Add or edit an organization. Names are unique, ignoring capital letters (decision 7). */
export function OrganizationForm({ open, onOpenChange, organization, onSaved }: OrganizationFormProps) {
  const organizations = useOrganizations()
  const save = useSaveOrganization()

  const saved = (result: Organization) => {
    toast.success('Organization saved')
    onOpenChange(false)
    onSaved?.(result)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={organization ? 'Edit organization' : 'Add organization'}
      footer={<FormFooter formId="organization-form" saving={save.isPending} onCancel={() => onOpenChange(false)} />}
    >
      <OrganizationFields
        organization={organization}
        organizations={organizations.data ?? []}
        save={save}
        onSaved={saved}
      />
    </Dialog>
  )
}

type OrganizationFieldsProps = {
  organization?: Organization
  /** Every organization, to check the name and suggest industries. */
  organizations: Organization[]
  save: ReturnType<typeof useSaveOrganization>
  onSaved: (organization: Organization) => void
}

/** The form itself. It mounts each time the dialog opens, so it starts from the current values. */
function OrganizationFields({ organization, organizations, save, onSaved }: OrganizationFieldsProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const industriesId = useId()
  const { register, handleSubmit, setError, formState } = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: valuesFor(organization),
  })

  // The field suggests the industries already in use.
  const industries = useMemo(
    () => [...new Set(organizations.map((o) => o.industry).filter((i): i is string => Boolean(i)))].sort(),
    [organizations],
  )

  const submit = handleSubmit((values) => {
    setFormError(null)
    const name = values.name.trim()
    const existing = organizations.find((o) => o.id !== organization?.id && o.name.toLowerCase() === name.toLowerCase())
    if (existing) {
      setError('name', { type: 'duplicate', message: `There's already an organization called ${existing.name}.` })
      return
    }
    const input = {
      name,
      website: orNull(values.website),
      industry: orNull(values.industry),
      notes: orNull(values.notes),
    }
    save.mutate(
      { id: organization?.id, input },
      { onSuccess: onSaved, onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)) },
    )
  })

  return (
    <form id="organization-form" onSubmit={submit} noValidate>
      <FormError>{formError}</FormError>
      <Field label="Name" error={formState.errors.name?.message}>
        {(props) => <Input {...props} {...register('name')} placeholder="Larkspur Learning" />}
      </Field>
      <Field label="Website" error={formState.errors.website?.message}>
        {(props) => <Input {...props} {...register('website')} placeholder="larkspurlearning.com" />}
      </Field>
      <Field label="Industry" error={formState.errors.industry?.message}>
        {(props) => <Input {...props} {...register('industry')} list={industriesId} autoComplete="off" />}
      </Field>
      <datalist id={industriesId}>
        {industries.map((industry) => (
          <option key={industry} value={industry} />
        ))}
      </datalist>
      <Field label="Notes" error={formState.errors.notes?.message}>
        {(props) => <TextArea {...props} {...register('notes')} />}
      </Field>
    </form>
  )
}
