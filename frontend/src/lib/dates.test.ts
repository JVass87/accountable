import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, dayOf, daysBetween, fromZonedInput, isLate, parseDay, todayDay, toDay, toZonedInput } from './dates'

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

// Today and the forms' times are the team's (decision 14). This computer is in Los Angeles, the team in Paris.
describe("the team's day and time, with the browser in Los Angeles", () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('is already tomorrow in Paris late in the evening in UTC', () => {
    vi.setSystemTime(new Date('2026-11-27T23:30:00Z'))
    expect(todayDay()).toBe('2026-11-28')
    vi.setSystemTime(new Date('2026-11-27T22:59:00Z'))
    expect(todayDay()).toBe('2026-11-27')
  })

  it("puts each moment on the team's day", () => {
    expect(dayOf('2026-07-14T22:30:00Z')).toBe('2026-07-15')
    expect(dayOf('2026-07-14T21:59:00Z')).toBe('2026-07-14')
  })

  it("starts a form's time at the team's now, and reads a typed one as the team's", () => {
    expect(toZonedInput('2026-11-27T23:30:00Z')).toBe('2026-11-28T00:30')
    expect(fromZonedInput('2026-11-28T00:30')).toBe('2026-11-27T23:30:00.000Z')
    expect(fromZonedInput('2026-07-14T09:00')).toBe('2026-07-14T07:00:00.000Z')
  })

  it('reads typed times right on the days the clocks change in Paris', () => {
    expect(fromZonedInput('2026-03-29T01:30')).toBe('2026-03-29T00:30:00.000Z')
    expect(fromZonedInput('2026-03-29T03:30')).toBe('2026-03-29T01:30:00.000Z')
    // 2:30 AM on October 25 happens twice; it's the first one.
    expect(fromZonedInput('2026-10-25T02:30')).toBe('2026-10-25T00:30:00.000Z')
    expect(fromZonedInput('2026-10-25T03:30')).toBe('2026-10-25T02:30:00.000Z')
  })
})
