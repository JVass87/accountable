import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { type DeletableKind, useDeleteCheck, useDeleteRecord } from '../api/queries'
import type { ContactDeleteCheck, DealDeleteCheck, OrganizationDeleteCheck, RecordKind } from '../api/types'
import { joinCounts } from '../lib/format'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { FormError } from './forms/Field'

export type DeleteTarget = { kind: DeletableKind; id: number; name: string }

const SAVED_WORD: Record<DeletableKind, string> = {
  organizations: 'Organization deleted',
  contacts: 'Contact deleted',
  deals: 'Deal deleted',
  activities: 'Activity deleted',
}

type Check = OrganizationDeleteCheck | ContactDeleteCheck | DealDeleteCheck

/** What else goes with it: "This also deletes 4 contacts, 3 deals and 27 activities." */
export function alsoDeletes(kind: DeletableKind, check: Check | undefined): string {
  if (!check) return ''
  const counts: [number, string][] =
    kind === 'organizations'
      ? [
          [(check as OrganizationDeleteCheck).contacts, 'contact'],
          [(check as OrganizationDeleteCheck).deals, 'deal'],
          [check.activities, 'activity'],
        ]
      : [[check.activities, 'activity']]
  const words = joinCounts(counts)
  return words ? `This also deletes ${words}.` : ''
}

type DeleteDialogProps = {
  target: DeleteTarget | null
  onClose: () => void
  /** After the delete, for example to go back to the table. */
  onDeleted?: (target: DeleteTarget) => void
}

/**
 * Asks before deleting, and says what else will be deleted, with counts from the
 * backend loaded when it opens (spec 3.6). A contact who is a deal's main contact
 * can't be deleted: the dialog says so and lists those deals.
 */
export function DeleteDialog({ target, onClose, onDeleted }: DeleteDialogProps) {
  const open = target !== null
  const kind = target?.kind ?? 'activities'
  const recordKind: RecordKind = kind === 'activities' ? 'deals' : kind
  const remove = useDeleteRecord()
  // Stops asking once the delete starts: the record, and so its check, is about to go.
  const check = useDeleteCheck(recordKind, target?.id ?? 0, open && kind !== 'activities' && remove.isIdle)

  const blocking = kind === 'contacts' ? ((check.data as ContactDeleteCheck | undefined)?.blocking_deals ?? []) : []
  const checking = kind !== 'activities' && check.isPending && remove.isIdle
  const name = target?.name ?? ''

  const close = () => {
    remove.reset()
    onClose()
  }

  const confirm = () => {
    if (!target) return
    remove.mutate({
      kind: target.kind,
      id: target.id,
      onDeleted: () => {
        toast.success(SAVED_WORD[target.kind])
        onClose()
        onDeleted?.(target)
      },
    })
  }

  if (blocking.length > 0) {
    const deals = blocking.length === 1 ? '1 deal' : `${blocking.length} deals`
    return (
      <Dialog
        open={open}
        onOpenChange={(next) => !next && close()}
        title={`${name} can't be deleted yet`}
        footer={
          <Button variant="primary" onClick={close}>
            Close
          </Button>
        }
      >
        <p className="m-0">
          {name} is the main contact on {deals}, so can't be deleted yet. Give each deal another main contact first:
        </p>
        <ul className="mt-3 mb-2 list-none p-0">
          {blocking.map((deal) => (
            <li key={deal.id} className="border-b border-hair py-2 last:border-b-0">
              <Link to={`/deals/${deal.id}`} onClick={close} className="font-semibold text-primary-text hover:underline">
                {deal.name}
              </Link>
            </li>
          ))}
        </ul>
      </Dialog>
    )
  }

  const title = kind === 'activities' ? 'Delete this activity?' : `Delete ${name}?`
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && close()}
      title={title}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="danger" onClick={confirm} disabled={checking || check.isError || remove.isPending}>
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </>
      }
    >
      <FormError>{remove.isError ? errorMessage(remove.error) : check.isError ? errorMessage(check.error) : null}</FormError>
      {checking ? (
        <p className="m-0 text-ink-muted">Checking what else this deletes…</p>
      ) : (
        <p className="m-0">
          {[kind === 'activities' ? null : `Delete ${name}?`, alsoDeletes(kind, check.data), "This can't be undone."]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
    </Dialog>
  )
}
