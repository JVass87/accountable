import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { moneyTicks, RevenueLine } from './RevenueLine'

describe('moneyTicks', () => {
  it('goes up in round steps, to just above the largest value', () => {
    expect(moneyTicks(134_000)).toEqual([0, 50_000, 100_000, 150_000])
    expect(moneyTicks(9_000)).toEqual([0, 2_500, 5_000, 7_500, 10_000])
    expect(moneyTicks(1_200_000)).toEqual([0, 500_000, 1_000_000, 1_500_000])
  })

  it('still has a step when nothing was won', () => {
    expect(moneyTicks(0)).toEqual([0, 1_000])
  })

  it('splits the axis in four beyond the largest round step', () => {
    expect(moneyTicks(30_000_000)).toEqual([0, 7_500_000, 15_000_000, 22_500_000, 30_000_000])
  })
})

describe('RevenueLine', () => {
  it('with only this month, shows it and labels its value', () => {
    render(<RevenueLine months={[{ month: '2026-11', value: 5_000 }]} />)
    const chart = screen.getByRole('img', { name: 'Revenue won by month. November 2026: $5,000.' })
    expect(within(chart).getByText('Nov')).toBeInTheDocument()
    expect(within(chart).getByText('$5,000')).toBeInTheDocument()
  })
})
