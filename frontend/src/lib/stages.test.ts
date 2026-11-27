import { describe, expect, it } from 'vitest'
import {
  CLOSED_STAGES,
  OPEN_STAGES,
  STAGE_KEYS,
  STATUSES,
  isOpen,
  stageOrder,
  statusOrder,
  usualProbability,
} from './stages'

describe('stages', () => {
  it('have the usual probabilities of spec 3.2', () => {
    expect(STAGE_KEYS.map(usualProbability)).toEqual([5, 20, 50, 80, 100, 0])
  })

  it('are open or closed', () => {
    expect(OPEN_STAGES).toEqual(['new', 'qualified', 'proposal', 'negotiation'])
    expect(CLOSED_STAGES).toEqual(['won', 'lost'])
    expect(isOpen('negotiation')).toBe(true)
    expect(isOpen('won')).toBe(false)
  })

  it('come in pipeline order', () => {
    expect(STAGE_KEYS).toEqual(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])
    expect(stageOrder('new')).toBeLessThan(stageOrder('lost'))
  })

  it('order contact statuses Lead, Qualified, Customer', () => {
    expect(STATUSES.map((s) => s.name)).toEqual(['Lead', 'Qualified', 'Customer'])
    expect(statusOrder('lead')).toBeLessThan(statusOrder('customer'))
  })
})
