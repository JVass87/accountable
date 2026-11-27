import type { StageKey, StatusKey } from '../api/types'

// Mirrors backend/accountable/stages.py, with the colors of spec 3.2 and decision 1.

export type Stage = {
  key: StageKey
  name: string
  probability: number
  open: boolean
  /** The solid color, for chart marks, dots and the funnel. */
  color: string
  /** A light tint, for pills, with Midnight text. */
  tint: string
}

export const STAGES: readonly Stage[] = [
  { key: 'new', name: 'New', probability: 5, open: true, color: '#9DB4BB', tint: '#E8EEF0' },
  { key: 'qualified', name: 'Qualified', probability: 20, open: true, color: '#118AB2', tint: '#DCEFF6' },
  { key: 'proposal', name: 'Proposal', probability: 50, open: true, color: '#FFC145', tint: '#FFF2D6' },
  { key: 'negotiation', name: 'Negotiation', probability: 80, open: true, color: '#F78C6B', tint: '#FEE7DF' },
  { key: 'won', name: 'Won', probability: 100, open: false, color: '#06D6A0', tint: '#D6F7ED' },
  { key: 'lost', name: 'Lost', probability: 0, open: false, color: '#073B4C', tint: '#DDE5E8' },
]

export const STAGE_KEYS: readonly StageKey[] = STAGES.map((s) => s.key)
export const OPEN_STAGES: readonly StageKey[] = STAGES.filter((s) => s.open).map((s) => s.key)
export const CLOSED_STAGES: readonly StageKey[] = ['won', 'lost']

const byKey = new Map(STAGES.map((s) => [s.key, s]))

export function stage(key: StageKey): Stage {
  return byKey.get(key)!
}

export const stageName = (key: StageKey) => stage(key).name
export const usualProbability = (key: StageKey) => stage(key).probability
export const isOpen = (key: StageKey) => stage(key).open
export const isClosed = (key: StageKey) => !stage(key).open
/** Position in the pipeline, for sorting in pipeline order. */
export const stageOrder = (key: StageKey) => STAGE_KEYS.indexOf(key)

export type Status = { key: StatusKey; name: string; plural: string; color: string; tint: string }

/** Contact statuses match the stages they lead to: Lead Sea Mist, Qualified Cerulean, Customer Sea Green. */
export const STATUSES: readonly Status[] = [
  { key: 'lead', name: 'Lead', plural: 'Leads', color: '#9DB4BB', tint: '#E8EEF0' },
  { key: 'qualified', name: 'Qualified', plural: 'Qualified', color: '#118AB2', tint: '#DCEFF6' },
  { key: 'customer', name: 'Customer', plural: 'Customers', color: '#06D6A0', tint: '#D6F7ED' },
]

export const statusOf = (key: StatusKey) => STATUSES.find((s) => s.key === key)!
export const statusOrder = (key: StatusKey) => STATUSES.findIndex((s) => s.key === key)
