import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { useOrganizations, useSaveOrganization } from '../../api/queries'
import type { Organization } from '../../api/types'
import { type OrganizationValues, orNull, organizationSchema } from '../../lib/schemas'
import { Button } from '../Button'
import { Dialog } from '../Dialog'
import { applyServerErrors, Field, FormError, Input, TextArea } from './Field'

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
  const [formError, setFormError] = useState<string | null>(null)
  const industriesId = useId()

  const form = useForm<OrganizationValues>({ resolver: zodResolver(organizationSchema), defaultValues: valuesFor(organization) })
  const { register, handleSubmit, reset, setError, formState } = form

  useEffect(() => {
    if (open) {
      reset(valuesFor(organization))
      setFormError(null)
    }
    // Only when it opens: a parent may pass new prop objects on every render.
  }, [open])

  // The field suggests the industries already in use.
  const industries = useMemo(
    () => [...new Set((organizations.data ?? []).map((o) => o.industry).filter((i): i is string => Boolean(i)))].sort(),
    [organizations.data],
  )

  const submit = handleSubmit((values) => {
    setFormError(null)
    const name = values.name.trim()
    const existing = (organizations.data ?? []).find((o) => o.id !== organization?.id && o.name.toLowerCase() === name.toLowerCase())
    if (existing) {
      setError('name', { type: 'duplicate', message: `There's already an organization called ${existing.name}.` })
      return
    }
    const input = { name, website: orNull(values.website), industry: orNull(values.industry), notes: orNull(values.notes) }
    save.mutate(
      { id: organization?.id, input },
      {
        onSuccess: (saved) => {
          toast.success('Organization saved')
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
      title={organization ? 'Edit organization' : 'Add organization'}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="organization-form" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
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
    </Dialog>
  )
}
