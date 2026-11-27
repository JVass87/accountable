import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { useCallback } from 'react'
import type { Deal, StageKey } from '../../api/types'
import { usd } from '../../lib/format'
import { columnFigures } from '../../lib/pipeline'
import { isClosed, stage as stageOf } from '../../lib/stages'
import { CountPill } from '../Pill'
import { FADE_BELOW, useMoreBelow } from '../useMoreBelow'
import { SortableDealCard } from './DealCard'

type ColumnProps = {
  stage: StageKey
  /** The cards in the order shown, which may differ from `deals` while a card is dragged. */
  ids: number[]
  deals: Map<number, Deal>
  /** The figures, from the board as it stands (not mid-drag). */
  figuresFrom: Deal[]
  onAdd: (stage: StageKey) => void
}

export const columnId = (stage: StageKey) => `column:${stage}`

/** One stage: its heading and figures, its cards, and "Add deal" at the foot (spec 4.7). */
export function Column({ stage, ids, deals, figuresFrom, onAdd }: ColumnProps) {
  const s = stageOf(stage)
  const figures = columnFigures(figuresFrom)
  const { setNodeRef, isOver } = useDroppable({ id: columnId(stage) })
  const [fadeRef, more] = useMoreBelow<HTMLUListElement>()
  const listRef = useCallback(
    (node: HTMLUListElement | null) => {
      setNodeRef(node)
      fadeRef(node)
    },
    [setNodeRef, fadeRef],
  )

  return (
    <section
      aria-label={`${s.name} column`}
      className={`flex min-w-[176px] flex-col rounded-panel bg-panel px-3 pt-3.5 pb-2 shadow-panel transition ${isOver ? 'ring-2 ring-info/40' : ''}`}
      data-testid={`column-${stage}`}
    >
      <h2 className="m-0 flex items-center gap-2 text-[14px] font-semibold">
        <span className="size-[9px] rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
        {s.name}
        <span className="ml-auto" data-testid="column-count">
          <CountPill>{figures.count}</CountPill>
          <span className="sr-only"> {figures.count === 1 ? 'deal' : 'deals'}</span>
        </span>
      </h2>
      <div className="mt-2.5 border-b border-hair pb-2.5">
        <div className="mono text-[15px] font-semibold" data-testid="column-total">
          {usd(figures.total)}
        </div>
        <div className="text-[11px] text-ink-muted">
          Expected{' '}
          <span className="mono" data-testid="column-expected">
            {usd(figures.expected)}
          </span>
        </div>
      </div>
      {isClosed(stage) && <div className="mt-1.5 text-[11px] text-ink-muted">Closed in the last 30 days</div>}
      <SortableContext id={columnId(stage)} items={ids} strategy={verticalListSortingStrategy}>
        {/* Tall enough for the board to fit the window (431px is the band, the column's
            heading and foot, and the page's margin); a longer column scrolls by itself. */}
        <ul
          ref={listRef}
          className="m-0 max-h-[max(320px,calc(100vh-431px))] min-h-[64px] overflow-y-auto p-0"
          style={more ? FADE_BELOW : undefined}
          aria-label={`${s.name} deals`}
        >
          {ids.map((id) => {
            const deal = deals.get(id)
            return deal ? <SortableDealCard key={id} deal={deal} /> : null
          })}
          {ids.length === 0 && (
            <li className="list-none py-5 text-center text-[12px] text-ink-muted">No deals here yet</li>
          )}
        </ul>
      </SortableContext>
      <button
        type="button"
        onClick={() => onAdd(stage)}
        aria-label={`Add deal in ${s.name}`}
        className="mt-1 flex h-[34px] w-full items-center justify-center gap-1.5 rounded-control text-[13px] font-semibold text-primary-text hover:bg-soft"
      >
        <Plus size={14} aria-hidden="true" />
        Add deal
      </button>
    </section>
  )
}
