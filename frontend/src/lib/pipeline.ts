import type { Deal, Pipeline, StageKey } from '../api/types'
import { isLate } from './dates'
import { OPEN_STAGES, isClosed, usualProbability } from './stages'

// The pure functions behind the pipeline's instant update when a card moves.
// They repeat the backend's rules (spec 3.3) only as far as the board shows them.

export type ColumnFigures = { count: number; total: number; expected: number }

/** A column's number of cards, total value and expected revenue. */
export function columnFigures(deals: Deal[]): ColumnFigures {
  return {
    count: deals.length,
    total: deals.reduce((sum, d) => sum + d.value_usd, 0),
    expected: deals.reduce((sum, d) => sum + d.expected_revenue, 0),
  }
}

export type BoardFigures = ColumnFigures & {
  late: number
  /** Each open stage's value and its share of the open pipeline. */
  byStage: { stage: StageKey; total: number; share: number }[]
}

/** The open pipeline's figures. Won and Lost cards don't count towards them. */
export function boardFigures(board: Pipeline): BoardFigures {
  const open = board.columns.filter((c) => OPEN_STAGES.includes(c.stage))
  const deals = open.flatMap((c) => c.deals)
  const figures = columnFigures(deals)
  return {
    ...figures,
    late: deals.filter((d) => d.is_late).length,
    byStage: open.map((c) => {
      const total = columnFigures(c.deals).total
      return { stage: c.stage, total, share: figures.total ? total / figures.total : 0 }
    }),
  }
}

/** The deal as it will be at its new stage: probability, close date and lateness. */
export function atStage(deal: Deal, stage: StageKey, today: string): Deal {
  if (stage === deal.stage) return deal
  const probability = usualProbability(stage)
  const closeDate = isClosed(stage) ? today : deal.close_date
  return {
    ...deal,
    stage,
    probability,
    close_date: closeDate,
    expected_revenue: (deal.value_usd * probability) / 100,
    is_late: isLate(stage, closeDate, today),
  }
}

/**
 * The board after moving a deal to `stage`, just above `beforeDealId`, or at the
 * bottom of the column when it's null. The board itself isn't changed.
 */
export function moveCard(
  board: Pipeline,
  dealId: number,
  stage: StageKey,
  beforeDealId: number | null,
  today: string,
): Pipeline {
  const deal = board.columns.flatMap((c) => c.deals).find((d) => d.id === dealId)
  if (!deal) return board
  const moved = atStage(deal, stage, today)
  return {
    columns: board.columns.map((column) => {
      const others = column.deals.filter((d) => d.id !== dealId)
      if (column.stage !== stage) return others.length === column.deals.length ? column : { ...column, deals: others }
      const at = beforeDealId === null ? -1 : others.findIndex((d) => d.id === beforeDealId)
      const deals = at === -1 ? [...others, moved] : [...others.slice(0, at), moved, ...others.slice(at)]
      return { ...column, deals: deals.map((d, position) => ({ ...d, board_position: position })) }
    }),
  }
}

/** Where a deal sits: its stage and the card just below it, or null at the bottom. */
export function placeOf(board: Pipeline, dealId: number): { stage: StageKey; beforeDealId: number | null } | null {
  for (const column of board.columns) {
    const index = column.deals.findIndex((d) => d.id === dealId)
    if (index !== -1) return { stage: column.stage, beforeDealId: column.deals[index + 1]?.id ?? null }
  }
  return null
}
