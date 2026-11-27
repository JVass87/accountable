import { Link } from 'react-router'
import { toast } from 'sonner'
import { errorMessage } from '../api/client'
import { type DeletableKind, useDeleteCheck, useDeleteRecord } from '../api/queries'
import type { ContactDeleteCheck, DealDeleteCheck, OrganizationDeleteCheck, RecordKind, Ref } from '../api/types'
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

/** "Delete Larkspur Learning? This also deletes 4 contacts. This can't be undone." */
function confirmMessage(target: DeleteTarget, check: Check | undefined): string {
  const question = target.kind === 'activities' ? null : `Delete ${target.name}?`
  return [question, alsoDeletes(target.kind, check), "This can't be undone."].filter(Boolean).join(' ')
}

/** The deals that stop a contact being deleted: those where they are the main contact. */
function blockingDeals(target: DeleteTarget, check: Check | undefined): Ref[] {
  if (target.kind !== 'contacts') return []
  return (check as ContactDeleteCheck | undefined)?.blocking_deals ?? []
}

/** The kind of record whose delete check applies. An activity takes nothing with it, so it has none. */
function checkedKind(kind: DeletableKind): RecordKind | null {
  return kind === 'activities' ? null : kind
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
  if (target === null) return null
  // Mounted afresh for each record, so each delete loads its own counts and shows no old error.
  return (
    <OpenDeleteDialog key={`${target.kind}/${target.id}`} target={target} onClose={onClose} onDeleted={onDeleted} />
  )
}

type OpenDeleteDialogProps = Omit<DeleteDialogProps, 'target'> & { target: DeleteTarget }

function OpenDeleteDialog({ target, onClose, onDeleted }: OpenDeleteDialogProps) {
  const remove = useDeleteRecord()
  const recordKind = checkedKind(target.kind)
  // Stops asking once the delete starts: the record, and so its check, is about to go.
  const check = useDeleteCheck(recordKind ?? 'deals', target.id, recordKind !== null && remove.isIdle)
  const blocking = blockingDeals(target, check.data)

  if (blocking.length > 0) return <BlockedDialog name={target.name} deals={blocking} onClose={onClose} />

  const confirm = () =>
    remove.mutate({
      kind: target.kind,
      id: target.id,
      onDeleted: () => {
        toast.success(SAVED_WORD[target.kind])
        onClose()
        onDeleted?.(target)
      },
    })

  const checking = recordKind !== null && check.isPending && remove.isIdle
  const failure = remove.error ?? check.error
  return (
    <Dialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={target.kind === 'activities' ? 'Delete this activity?' : `Delete ${target.name}?`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={confirm} disabled={checking || check.isError || remove.isPending}>
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </>
      }
    >
      <FormError>{failure ? errorMessage(failure) : null}</FormError>
      {checking ? (
        <p className="m-0 text-ink-muted">Checking what else this deletes…</p>
      ) : (
        <p className="m-0">{confirmMessage(target, check.data)}</p>
      )}
    </Dialog>
  )
}

type BlockedDialogProps = {
  name: string
  deals: Ref[]
  onClose: () => void
}

/** Why a main contact can't be deleted yet, with a link to each of their deals. */
function BlockedDialog({ name, deals, onClose }: BlockedDialogProps) {
  const count = deals.length === 1 ? '1 deal' : `${deals.length} deals`
  return (
    <Dialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={`${name} can't be deleted yet`}
      footer={
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <p className="m-0">
        {name} is the main contact on {count}, so can't be deleted yet. Give each deal another main contact first:
      </p>
      <ul className="mt-3 mb-2 list-none p-0">
        {deals.map((deal) => (
          <li key={deal.id} className="border-b border-hair py-2 last:border-b-0">
            <Link
              to={`/deals/${deal.id}`}
              onClick={onClose}
              className="font-semibold text-primary-text hover:underline"
            >
              {deal.name}
            </Link>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
