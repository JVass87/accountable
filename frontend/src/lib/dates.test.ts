import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { addDays, daysBetween, isLate, parseDay, toDay } from './dates'

describe('parseDay in a time zone behind UTC', () => {
  beforeAll(() => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
  })

  afterAll(() => {
    vi.unstubAllEnvs()
  })

  it('is really running in Los Angeles time', () => {
    // The trap parseDay avoids: this is midnight UTC, the evening before in Los Angeles.
    expect(new Date('2026-11-27').getDate()).toBe(26)
  })

  it('keeps the same calendar day', () => {
    const day = parseDay('2026-11-27')
    expect([day.getFullYear(), day.getMonth() + 1, day.getDate()]).toEqual([2026, 11, 27])
    expect(toDay(day)).toBe('2026-11-27')
    expect(parseDay('2026-01-01').getDate()).toBe(1)
  })

  it('counts days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-11-27', '2026-12-02')).toBe(5)
  })
})

describe('isLate', () => {
  it('is false on the close date and true the day after', () => {
    expect(isLate('proposal', '2026-11-27', '2026-11-27')).toBe(false)
    expect(isLate('proposal', '2026-11-27', '2026-11-28')).toBe(true)
  })

  it('is never true for a won or lost deal', () => {
    expect(isLate('won', '2026-11-01', '2026-11-28')).toBe(false)
    expect(isLate('lost', '2026-11-01', '2026-11-28')).toBe(false)
  })
})
