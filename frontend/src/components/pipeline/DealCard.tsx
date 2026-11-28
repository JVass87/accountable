import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useNavigate } from 'react-router'
import type { Deal } from '../../api/types'
import { formatShortDay, initials, usd } from '../../lib/format'
import { LatePill, ProbabilityPill } from '../Pill'

/** A compact card: name and initials, organization and Late, value, probability and close date (spec 4.7). */
export function DealCard({ deal, lifted = false }: { deal: Deal; lifted?: boolean }) {
  return (
    <div
      className={`px-0.5 py-2.5 ${lifted ? 'cursor-grabbing rounded-card bg-raised shadow-lift ring-1 ring-hair' : 'bg-panel'}`}
    >
      <div className="flex justify-between gap-2">
        <span className="min-w-0 text-[13px] leading-[1.3] font-semibold">{deal.name}</span>
        <span className="mt-0.5 shrink-0 text-[10px] font-semibold text-ink-muted" title={deal.contact_name}>
          {initials(deal.contact_name)}
        </span>
      </div>
      <div className="mt-px flex items-center gap-1.5 text-[12px] text-ink-muted">
        <span className="min-w-0 truncate">{deal.organization_name}</span>
        {deal.is_late && (
          <span className="ml-auto shrink-0">
            <LatePill />
          </span>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <span className="mono text-[13px] font-medium">{usd(deal.value_usd)}</span>
        <ProbabilityPill stage={deal.stage} probability={deal.probability} />
        <span
          className={`mono ml-auto text-[11px] whitespace-nowrap ${deal.is_late ? 'font-semibold text-alert-text' : 'text-ink-muted'}`}
        >
          {formatShortDay(deal.close_date)}
        </span>
      </div>
    </div>
  )
}

/** When the last drag ended, so the click that ends a drag doesn't also open the deal. */
let lastDragEnd = 0
export function noteDragEnd() {
  lastDragEnd = Date.now()
}

/** A card that can be dragged, or picked up with Space. Clicking it, or Enter, opens the deal. */
export function SortableDealCard({ deal }: { deal: Deal }) {
  const navigate = useNavigate()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id })
  const open = () => {
    if (Date.now() - lastDragEnd > 300) navigate(`/deals/${deal.id}`)
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="relative list-none border-b border-hair last:border-b-0"
      data-testid="deal-card"
      data-deal-id={deal.id}
    >
      {/* A button that Space picks up and Enter or a click opens. dnd-kit's attributes say so too;
          the role and tab stop are written out so they stay whatever dnd-kit's defaults become. */}
      <div
        {...attributes}
        {...listeners}
        role="button"
        tabIndex={0}
        aria-label={`${deal.name}, ${deal.organization_name}`}
        onClick={open}
        onKeyDown={(event) => {
          listeners?.onKeyDown?.(event)
          if (event.key === 'Enter' && !event.defaultPrevented) open()
        }}
        className={`cursor-grab rounded-[8px] outline-offset-0 focus-visible:outline-2 focus-visible:outline-focus ${isDragging ? 'invisible' : ''}`}
      >
        <DealCard deal={deal} />
      </div>
      {isDragging && (
        // The drop line: where the card will land.
        <div
          className="absolute inset-0 flex items-center rounded-[8px] bg-tint-info/60"
          aria-hidden="true"
          data-testid="drop-line"
        >
          <div className="h-[3px] w-full rounded-full bg-info" />
        </div>
      )}
    </li>
  )
}
