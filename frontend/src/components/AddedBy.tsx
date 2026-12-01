import type { Recorded } from '../api/types'
import { dayOf } from '../lib/dates'
import { formatDay } from '../lib/format'

/**
 * "Added by Maya Ito on Nov 20, 2026. Last changed by Leo Martins on Nov 27, 2026." (spec 3.8)
 * The second sentence waits until the record has been changed.
 */
export function AddedBy({ record }: { record: Recorded }) {
  const changed = record.updated_at !== record.created_at
  return (
    <p className="m-0 mt-3 text-[12px] text-ink-muted" data-testid="added-by">
      Added by {record.created_by.name} on {formatDay(dayOf(record.created_at))}.
      {changed && ` Last changed by ${record.updated_by.name} on ${formatDay(dayOf(record.updated_at))}.`}
    </p>
  )
}
