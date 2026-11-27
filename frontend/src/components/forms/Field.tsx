import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from 'react'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ApiError, errorMessage } from '../../api/client'
import { Button } from '../Button'

const control =
  'w-full rounded-control bg-white px-3 text-[14px] text-ink ring-1 ring-field ring-inset placeholder:text-ink-muted/70 focus:ring-2 focus:ring-info focus:outline-none disabled:bg-soft disabled:text-ink-muted aria-[invalid=true]:ring-alert-strong'

type FieldProps = {
  label: string
  error?: string
  hint?: ReactNode
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}

/** A labelled field with its error under it, in plain words. */
export function Field({ label, error, hint, children }: FieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-[12px] font-medium text-ink">
        {label}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? errorId : undefined })}
      {hint && !error && <p className="m-0 mt-1 text-[12px] text-ink-muted">{hint}</p>}
      {error && (
        <p id={errorId} className="m-0 mt-1 text-[12px] font-medium text-alert-strong">
          {error}
        </p>
      )}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className = '', ...props },
  ref,
) {
  return <input ref={ref} className={`${control} h-10 ${className}`} {...props} />
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className = '', ...props },
  ref,
) {
  return <select ref={ref} className={`${control} h-10 pr-8 ${className}`} {...props} />
})

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(
  { className = '', ...props },
  ref,
) {
  return <textarea ref={ref} className={`${control} min-h-[96px] py-2 ${className}`} {...props} />
})

/** A message for the whole form, such as a refusal from the server. */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <div role="alert" className="mb-4 rounded-control bg-tint-alert px-3 py-2.5 text-[13px] text-ink">
      {children}
    </div>
  )
}

type FormFooterProps = {
  /** The form that Save submits. */
  formId: string
  saving: boolean
  onCancel: () => void
}

/** Cancel and Save, at the bottom of a form's dialog. */
export function FormFooter({ formId, saving, onCancel }: FormFooterProps) {
  return (
    <>
      <Button onClick={onCancel}>Cancel</Button>
      <Button variant="primary" type="submit" form={formId} disabled={saving}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </>
  )
}

/**
 * Shows a server refusal on the form: each field's message under its field, and
 * anything else at the top. Returns the message for the top, if any.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
): string | null {
  if (error instanceof ApiError && !error.unreachable) {
    let shown = false
    for (const [field, message] of Object.entries(error.fields)) {
      if (fields.includes(field)) {
        setError(field as Path<T>, { type: 'server', message })
        shown = true
      }
    }
    if (shown) return null
  }
  return errorMessage(error)
}
