import type { StageKey, StatusKey } from '../api/types'

// Mirrors backend/accountable/stages.py, with the colors of spec 3.2 and decision 1.

export type Stage = {
  key: StageKey
  name: string
  probability: number
  open: boolean
  /** The solid color, for chart marks, dots and the funnel. A token, so it follows the mode. */
  color: string
  /** A tint, for pills, with ink text: light in light mode, dark in dark mode. */
  tint: string
}

// Each stage's color and tint, as tokens. The contact statuses below share them with the stages they lead to.
const NEW = { color: 'var(--color-stage-new)', tint: 'var(--color-tint-mist)' }
const QUALIFIED = { color: 'var(--color-info)', tint: 'var(--color-tint-info)' }
const PROPOSAL = { color: 'var(--color-secondary)', tint: 'var(--color-tint-secondary)' }
const NEGOTIATION = { color: 'var(--color-tertiary)', tint: 'var(--color-tint-tertiary)' }
const WON = { color: 'var(--color-primary)', tint: 'var(--color-tint-primary)' }
const LOST = { color: 'var(--color-stage-lost)', tint: 'var(--color-tint-ink)' }

export const STAGES: readonly Stage[] = [
  { key: 'new', name: 'New', probability: 5, open: true, ...NEW },
  { key: 'qualified', name: 'Qualified', probability: 20, open: true, ...QUALIFIED },
  { key: 'proposal', name: 'Proposal', probability: 50, open: true, ...PROPOSAL },
  { key: 'negotiation', name: 'Negotiation', probability: 80, open: true, ...NEGOTIATION },
  { key: 'won', name: 'Won', probability: 100, open: false, ...WON },
  { key: 'lost', name: 'Lost', probability: 0, open: false, ...LOST },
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
  { key: 'lead', name: 'Lead', plural: 'Leads', ...NEW },
  { key: 'qualified', name: 'Qualified', plural: 'Qualified', ...QUALIFIED },
  { key: 'customer', name: 'Customer', plural: 'Customers', ...WON },
]

export const statusOf = (key: StatusKey) => STATUSES.find((s) => s.key === key)!
export const statusOrder = (key: StatusKey) => STATUSES.findIndex((s) => s.key === key)
