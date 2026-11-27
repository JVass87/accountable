import {
  type Announcements,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  PointerSensor,
  type UniqueIdentifier,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useCallback, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '../../api/client'
import { useMoveDeal } from '../../api/queries'
import type { Pipeline, StageKey } from '../../api/types'
import { todayDay } from '../../lib/dates'
import { placeOf } from '../../lib/pipeline'
import { STAGE_KEYS, stageName } from '../../lib/stages'
import { savedMessage } from '../forms/DealForm'
import { Column, columnId } from './Column'
import { DealCard, noteDragEnd } from './DealCard'

type Items = Record<StageKey, number[]>

const idsOf = (board: Pipeline): Items =>
  Object.fromEntries(board.columns.map((c) => [c.stage, c.deals.map((d) => d.id)])) as Items

function stageOf(id: UniqueIdentifier, items: Items): StageKey | undefined {
  if (typeof id === 'string' && id.startsWith('column:')) return id.slice('column:'.length) as StageKey
  return STAGE_KEYS.find((stage) => items[stage].includes(id as number))
}

/**
 * The pipeline board (spec 3.9). A card can be dropped anywhere in any column; while
 * it's dragged, the others make room and a line shows where it will land. On drop the
 * board and its figures update at once, then the backend is told.
 */
export function Board({ board, onAdd }: { board: Pipeline; onAdd: (stage: StageKey) => void }) {
  const moveDeal = useMoveDeal()
  const [items, setItems] = useState<Items | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const itemsRef = useRef<Items | null>(null)
  itemsRef.current = items

  const shown = items ?? idsOf(board)
  const deals = useMemo(() => new Map(board.columns.flatMap((c) => c.deals).map((d) => [d.id, d])), [board])
  const active = activeId === null ? undefined : deals.get(activeId)

  // Left and right go to the next column, at the same height; up and down move within it.
  const keyboardCoordinates: KeyboardCoordinateGetter = useCallback((event, args) => {
    const current = itemsRef.current
    const { active, droppableRects } = args.context
    if ((event.code === 'ArrowRight' || event.code === 'ArrowLeft') && current && active) {
      event.preventDefault()
      const from = stageOf(active.id, current)
      if (!from) return undefined
      const to = STAGE_KEYS[STAGE_KEYS.indexOf(from) + (event.code === 'ArrowRight' ? 1 : -1)]
      if (!to) return undefined
      const ids = current[to]
      const index = Math.min(current[from].indexOf(active.id as number), ids.length - 1)
      const rect = droppableRects.get(index >= 0 ? ids[index]! : columnId(to))
      return rect ? { x: rect.left, y: rect.top } : undefined
    }
    return sortableKeyboardCoordinates(event, args)
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  const boardRef = useRef<HTMLDivElement>(null)
  const lastOver = useRef<UniqueIdentifier | null>(null)

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const current = itemsRef.current
    const pointer = args.pointerCoordinates
    let overId: UniqueIdentifier | null | undefined
    if (pointer) {
      // With a mouse, only what's under the pointer counts. In the gap between two columns the card
      // keeps its last target: going by what the card overlaps there made it bounce between the two
      // columns for ever, as each made room for it in turn. Off the board, it has no target.
      overId = getFirstCollision(pointerWithin(args), 'id')
      if (overId == null) {
        const board = boardRef.current?.getBoundingClientRect()
        const onBoard = board && pointer.x >= board.left && pointer.x <= board.right && pointer.y >= board.top && pointer.y <= board.bottom
        overId = onBoard ? lastOver.current : null
      }
    } else {
      // The keyboard puts the card right on its target, so what it overlaps decides.
      overId = getFirstCollision(rectIntersection(args), 'id')
    }
    if (overId == null) return []
    // Over a column, aim at its nearest card, so a drop below the last card lands at the bottom.
    const stage = typeof overId === 'string' && overId.startsWith('column:') ? (overId.slice(7) as StageKey) : null
    if (stage && current && current[stage].length > 0) {
      const inColumn = args.droppableContainers.filter((c) => current[stage].includes(c.id as number))
      const nearest = closestCenter({ ...args, droppableContainers: inColumn })[0]
      if (nearest) overId = nearest.id
    }
    lastOver.current = overId
    return [{ id: overId }]
  }, [])

  const reset = () => {
    setItems(null)
    setActiveId(null)
    lastOver.current = null
    noteDragEnd()
  }

  const onDragStart = ({ active: dragged }: DragStartEvent) => {
    setActiveId(dragged.id as number)
    setItems(idsOf(board))
    lastOver.current = dragged.id
  }

  // Moving into another column: the card joins it above or below the card it's over.
  const onDragOver = ({ active: dragged, over }: DragOverEvent) => {
    if (!over) return
    setItems((current) => {
      if (!current) return current
      const from = stageOf(dragged.id, current)
      const to = stageOf(over.id, current)
      if (!from || !to || from === to) return current
      const target = current[to].filter((id) => id !== dragged.id)
      let index = target.length
      if (typeof over.id === 'number') {
        const overIndex = target.indexOf(over.id)
        const translated = dragged.rect.current.translated
        const below = translated && translated.top > over.rect.top + over.rect.height / 2
        index = overIndex === -1 ? target.length : overIndex + (below ? 1 : 0)
      }
      target.splice(index, 0, dragged.id as number)
      return { ...current, [from]: current[from].filter((id) => id !== dragged.id), [to]: target }
    })
  }

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    const current = itemsRef.current ?? idsOf(board)
    const dealId = dragged.id as number
    const stage = stageOf(dealId, current)
    if (!over || !stage) return reset()

    let ids = current[stage]
    const overStage = stageOf(over.id, current)
    if (overStage === stage && typeof over.id === 'number' && over.id !== dealId) {
      ids = arrayMove(ids, ids.indexOf(dealId), ids.indexOf(over.id))
    }
    const beforeDealId = ids[ids.indexOf(dealId) + 1] ?? null
    const original = placeOf(board, dealId)
    if (original && original.stage === stage && original.beforeDealId === beforeDealId) return reset()

    moveDeal.move(
      { dealId, stage, beforeDealId, today: todayDay() },
      {
        onSuccess: (saved) => {
          if (saved.new_customer_name) toast.success(savedMessage(saved))
        },
        onError: (error) => toast.error(`The card went back where it was. ${errorMessage(error)}`),
      },
    )
    reset()
  }

  const name = (id: UniqueIdentifier) => deals.get(id as number)?.name ?? 'The card'
  const where = (id: UniqueIdentifier) => {
    const current = itemsRef.current ?? idsOf(board)
    const stage = stageOf(id, current)
    if (!stage) return ''
    const ids = current[stage]
    const index = typeof id === 'number' ? ids.indexOf(id) : ids.length - 1
    return `${stageName(stage)}, position ${index + 1} of ${ids.length}`
  }

  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Picked up ${name(a.id)}. It's in ${where(a.id)}.`,
    onDragOver: ({ active: a, over }) => (over ? `${name(a.id)} is now in ${where(a.id)}.` : `${name(a.id)} is no longer over a column.`),
    onDragEnd: ({ active: a, over }) => (over ? `${name(a.id)} was dropped in ${where(a.id)}.` : `${name(a.id)} was dropped back where it was.`),
    onDragCancel: ({ active: a }) => `Cancelled. ${name(a.id)} is back where it was.`,
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={reset}
      // Each column scrolls by itself; the page doesn't, so the board stays put under the pointer.
      autoScroll={{ canScroll: (element) => element !== document.scrollingElement && element !== document.documentElement }}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move a card, press Space to pick it up, the arrow keys to move it, Space to drop it, or Escape to cancel. Press Enter to open the deal.',
        },
      }}
    >
      <div ref={boardRef} className="grid grid-cols-6 items-start gap-3" data-testid="board">
        {board.columns.map((column) => (
          <Column
            key={column.stage}
            stage={column.stage}
            ids={shown[column.stage]}
            deals={deals}
            figuresFrom={column.deals}
            onAdd={onAdd}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{active ? <DealCard deal={active} lifted /> : null}</DragOverlay>
    </DndContext>
  )
}

