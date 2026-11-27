import { describe, expect, it } from 'vitest'
import {
  dayHeading,
  followUpLabel,
  followUpState,
  formatDay,
  formatShortDay,
  formatTime,
  initials,
  joinCounts,
  monthName,
  percent,
  relativeTime,
  usd,
  usdShort,
} from './format'

describe('money', () => {
  it('shows whole dollars with the currency', () => {
    expect(usd(48000)).toBe('$48,000')
    expect(usd(1349500)).toBe('$1,349,500')
    expect(usd(682550.4)).toBe('$682,550')
    expect(usd(0)).toBe('$0')
  })

  it('shortens money on chart axes only', () => {
    expect(usdShort(480000)).toBe('$480k')
    expect(usdShort(1200000)).toBe('$1.2M')
    expect(usdShort(2000000)).toBe('$2M')
    expect(usdShort(50000)).toBe('$50k')
    expect(usdShort(0)).toBe('$0')
  })

  it('shows shares as whole percentages', () => {
    expect(percent(0.5149)).toBe('51%')
    expect(percent(1)).toBe('100%')
    expect(percent(null)).toBe('–')
  })
})

describe('dates and times', () => {
  it('shows dates and times the same way everywhere', () => {
    expect(formatDay('2026-11-27')).toBe('Nov 27, 2026')
    expect(formatShortDay('2026-12-02')).toBe('Dec 2')
    expect(formatTime(new Date(2026, 10, 27, 14, 5))).toBe('2:05 PM')
    expect(formatTime(new Date(2026, 10, 27, 9, 30))).toBe('9:30 AM')
  })

  it('says how long ago something happened', () => {
    const now = new Date(2026, 10, 27, 15, 0)
    const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()
    expect(relativeTime(ago(0), now)).toBe('Just now')
    expect(relativeTime(ago(25), now)).toBe('25 min ago')
    expect(relativeTime(ago(185), now)).toBe('3 hr ago')
    expect(relativeTime(new Date(2026, 10, 26, 18, 0).toISOString(), now)).toBe('Yesterday')
    expect(relativeTime(new Date(2026, 10, 25, 18, 0).toISOString(), now)).toBe('2 days ago')
    expect(relativeTime(new Date(2026, 10, 2, 18, 0).toISOString(), now)).toBe('Nov 2, 2026')
  })

  it('names months', () => {
    expect(monthName('2026-11')).toBe('Nov')
    expect(monthName('2026-11', 'long')).toBe('November 2026')
    expect(monthName('2025-12', 'initial')).toBe('D')
  })

  it('heads each day of a timeline', () => {
    expect(dayHeading('2026-11-27', '2026-11-27')).toBe('Today')
    expect(dayHeading('2026-11-26', '2026-11-27')).toBe('Yesterday')
    expect(dayHeading('2026-11-20', '2026-11-27')).toBe('Nov 20, 2026')
  })
})

describe('follow-ups', () => {
  const today = '2026-11-27'

  it('labels a follow-up by when it is due', () => {
    expect(followUpLabel('2026-11-27', today)).toBe('Due today')
    expect(followUpLabel('2026-11-28', today)).toBe('Due in 1 day')
    expect(followUpLabel('2026-11-30', today)).toBe('Due in 3 days')
    expect(followUpLabel('2026-11-26', today)).toBe('1 day overdue')
    expect(followUpLabel('2026-11-24', today)).toBe('3 days overdue')
  })

  it('labels it on a timeline', () => {
    expect(followUpState('2026-12-02', false, today)).toEqual({ label: 'Due Dec 2', overdue: false })
    expect(followUpState('2026-11-24', false, today)).toEqual({ label: '3 days overdue', overdue: true })
    expect(followUpState('2026-11-27', false, today)).toEqual({ label: 'Due today', overdue: false })
    expect(followUpState('2026-11-24', true, today)).toEqual({ label: 'Done', overdue: false })
  })
})

describe('words', () => {
  it('lists counts in plain English, leaving out zeros', () => {
    expect(
      joinCounts([
        [4, 'contact'],
        [3, 'deal'],
        [27, 'activity'],
      ]),
    ).toBe('4 contacts, 3 deals and 27 activities')
    expect(
      joinCounts([
        [1, 'contact'],
        [0, 'deal'],
        [1, 'activity'],
      ]),
    ).toBe('1 contact and 1 activity')
    expect(joinCounts([[0, 'activity']])).toBe('')
  })

  it("makes a contact's initials", () => {
    expect(initials('Dana Whitfield')).toBe('DW')
    expect(initials("Liam O'Neill")).toBe('LO')
    expect(initials('Cher')).toBe('C')
  })
})
