import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { FunnelStep } from '../../api/types'
import { Funnel } from './Funnel'

describe('Funnel', () => {
  it('before any deal has value, still lists every step at $0', () => {
    const steps: FunnelStep[] = (['new', 'qualified', 'proposal', 'negotiation', 'won'] as const).map((stage) => ({
      stage,
      value: 0,
      deals: 0,
      share: null,
    }))
    render(<Funnel steps={steps} />)
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Sales funnel. New: $0; Qualified: $0; Proposal: $0; Negotiation: $0; Won: $0.',
    )
    const rows = within(screen.getByRole('list', { name: 'Value that reached each stage' })).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'New$00 deals',
      'Qualified$00 deals',
      'Proposal$00 deals',
      'Negotiation$00 deals',
      'Won$00 deals',
    ])
  })
})
