import { describe, expect, it } from 'vitest'
import type { Deal, Pipeline, StageKey } from '../api/types'
import { boardFigures, columnFigures, moveCard, placeOf } from './pipeline'
import { STAGE_KEYS, usualProbability } from './stages'
import { MAYA } from '../test-utils'

const today = '2026-11-27'

function deal(id: number, stage: StageKey, value: number, closeDate = '2026-12-31'): Deal {
  const probability = usualProbability(stage)
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: 'Meridian Logistics',
    contact_id: 1,
    contact_name: 'Dana Whitfield',
    stage,
    value_usd: value,
    probability,
    expected_revenue: (value * probability) / 100,
    close_date: closeDate,
    is_late: closeDate < today && stage !== 'won' && stage !== 'lost',
    board_position: 0,
    created_at: '',
    updated_at: '',
    created_by: MAYA,
    updated_by: MAYA,
  }
}

function makeBoard(deals: Deal[]): Pipeline {
  return { columns: STAGE_KEYS.map((stage) => ({ stage, deals: deals.filter((d) => d.stage === stage) })) }
}

const ids = (board: Pipeline, stage: StageKey) => board.columns.find((c) => c.stage === stage)!.deals.map((d) => d.id)
const column = (board: Pipeline, stage: StageKey) => board.columns.find((c) => c.stage === stage)!.deals

// New: 1, 2. Qualified: 3, 4, 5. Proposal: 6 (late). Negotiation: empty. Won: 7. Lost: 8.
const board = makeBoard([
  deal(1, 'new', 10_000),
  deal(2, 'new', 20_000),
  deal(3, 'qualified', 50_000),
  deal(4, 'qualified', 30_000),
  deal(5, 'qualified', 20_000),
  deal(6, 'proposal', 100_000, '2026-11-01'),
  deal(7, 'won', 40_000, '2026-11-20'),
  deal(8, 'lost', 5_000, '2026-11-10'),
])

describe('figures', () => {
  it('adds up a column', () => {
    expect(columnFigures(column(board, 'qualified'))).toEqual({ count: 3, total: 100_000, expected: 20_000 })
    expect(columnFigures(column(board, 'negotiation'))).toEqual({ count: 0, total: 0, expected: 0 })
  })

  it('adds up the open pipeline, leaving out Won and Lost', () => {
    const figures = boardFigures(board)
    expect(figures.count).toBe(6)
    expect(figures.total).toBe(230_000)
    expect(figures.expected).toBe(500 + 1_000 + 20_000 + 50_000)
    expect(figures.late).toBe(1)
    expect(figures.byStage.map((s) => s.stage)).toEqual(['new', 'qualified', 'proposal', 'negotiation'])
    expect(figures.byStage.map((s) => s.total)).toEqual([30_000, 100_000, 100_000, 0])
    expect(figures.byStage.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1)
  })
})

describe('moveCard', () => {
  it('moves a card above another in a different column, with its new probability', () => {
    const after = moveCard(board, 1, 'qualified', 4, today)
    expect(ids(after, 'new')).toEqual([2])
    expect(ids(after, 'qualified')).toEqual([3, 1, 4, 5])
    const moved = column(after, 'qualified')[1]!
    expect([moved.stage, moved.probability, moved.expected_revenue]).toEqual(['qualified', 20, 2_000])
    expect(column(after, 'qualified').map((d) => d.board_position)).toEqual([0, 1, 2, 3])
    expect(boardFigures(after).expected).toBe(boardFigures(board).expected - 500 + 2_000)
    expect(columnFigures(column(after, 'qualified')).total).toBe(110_000)
    expect(columnFigures(column(after, 'new')).total).toBe(20_000)
  })

  it('moves a card to the bottom of a column', () => {
    const after = moveCard(board, 2, 'qualified', null, today)
    expect(ids(after, 'qualified')).toEqual([3, 4, 5, 2])
  })

  it('moves a card into an empty column', () => {
    const after = moveCard(board, 6, 'negotiation', null, today)
    expect(ids(after, 'proposal')).toEqual([])
    expect(ids(after, 'negotiation')).toEqual([6])
    expect(column(after, 'negotiation')[0]!.probability).toBe(80)
    expect(columnFigures(column(after, 'negotiation'))).toEqual({ count: 1, total: 100_000, expected: 80_000 })
    expect(boardFigures(after).late).toBe(1)
  })

  it('moves a card within its column without changing it', () => {
    const after = moveCard(board, 5, 'qualified', 3, today)
    expect(ids(after, 'qualified')).toEqual([5, 3, 4])
    expect(column(after, 'qualified')[0]!.probability).toBe(20)
    expect(boardFigures(after)).toEqual(boardFigures(board))
    expect(ids(moveCard(board, 3, 'qualified', null, today), 'qualified')).toEqual([4, 5, 3])
  })

  it('takes a won card out of the open figures, closing it today', () => {
    const after = moveCard(board, 6, 'won', 7, today)
    expect(ids(after, 'won')).toEqual([6, 7])
    const won = column(after, 'won')[0]!
    expect([won.probability, won.close_date, won.is_late]).toEqual([100, today, false])
    expect(boardFigures(after).total).toBe(130_000)
    expect(boardFigures(after).late).toBe(0)
  })

  it('leaves the board it was given alone', () => {
    const before = JSON.stringify(board)
    moveCard(board, 1, 'won', null, today)
    expect(JSON.stringify(board)).toBe(before)
  })

  it('finds where a card sits', () => {
    expect(placeOf(board, 4)).toEqual({ stage: 'qualified', beforeDealId: 5 })
    expect(placeOf(board, 5)).toEqual({ stage: 'qualified', beforeDealId: null })
  })
})
