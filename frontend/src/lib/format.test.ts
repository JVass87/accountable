import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { setTeamTimeZone } from './dates'
import {
  dayHeading,
  displayName,
  followUpLabel,
  followUpState,
  formatDateTime,
  formatDay,
  formatShortDay,
  formatTime,
  formatToday,
  initials,
  joinCounts,
  monthName,
  percent,
  personInitials,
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

// Times are the team's (decision 14), wherever this computer is: here it's in Los Angeles, and the team in Paris.
describe("dates and times, in the team's time zone", () => {
  beforeAll(() => vi.stubEnv('TZ', 'America/Los_Angeles'))
  afterAll(() => vi.unstubAllEnvs())

  it('shows dates and times the same way everywhere', () => {
    expect(formatDay('2026-11-27')).toBe('Nov 27, 2026')
    expect(formatShortDay('2026-12-02')).toBe('Dec 2')
    // Paris is an hour ahead of UTC in winter, and two in summer.
    expect(formatTime('2026-11-27T13:05:00Z')).toBe('2:05 PM')
    expect(formatTime(new Date('2026-07-14T07:30:00Z'))).toBe('9:30 AM')
    expect(formatDateTime('2026-11-27T23:30:00Z')).toBe('Nov 28, 2026, 12:30 AM')
  })

  it('shows times right on the days the clocks change in Paris', () => {
    // Summer time starts at 2 AM on March 29, 2026, and ends at 3 AM on October 25.
    expect(formatTime('2026-03-29T00:59:00Z')).toBe('1:59 AM')
    expect(formatTime('2026-03-29T01:00:00Z')).toBe('3:00 AM')
    expect(formatTime('2026-10-25T00:30:00Z')).toBe('2:30 AM')
    expect(formatTime('2026-10-25T01:30:00Z')).toBe('2:30 AM')
  })

  it('says what today is for the team, in the band and on the dashboard', () => {
    const lateInUtc = new Date('2026-11-27T23:30:00Z')
    expect(formatToday('short', lateInUtc)).toBe('Sat, Nov 28, 2026')
    expect(formatToday('long', lateInUtc)).toBe('Saturday, November 28, 2026')
  })

  it('follows the time zone that /api/config gives', () => {
    setTeamTimeZone('America/New_York')
    expect(formatToday('short', new Date('2026-11-28T03:00:00Z'))).toBe('Fri, Nov 27, 2026')
    expect(formatTime('2026-11-27T19:05:00Z')).toBe('2:05 PM')
    setTeamTimeZone('Europe/Paris')
  })

  it('says how long ago something happened', () => {
    const now = new Date('2026-11-27T14:00:00Z') // 3 PM in Paris
    const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()
    expect(relativeTime(ago(0), now)).toBe('Just now')
    expect(relativeTime(ago(25), now)).toBe('25 min ago')
    expect(relativeTime(ago(185), now)).toBe('3 hr ago')
    expect(relativeTime('2026-11-26T17:00:00Z', now)).toBe('Yesterday')
    expect(relativeTime('2026-11-25T17:00:00Z', now)).toBe('2 days ago')
    expect(relativeTime('2026-11-02T17:00:00Z', now)).toBe('Nov 2, 2026')
  })

  it("counts days by the team's midnight, not this computer's", () => {
    const justAfterMidnightInParis = new Date('2026-11-27T23:10:00Z')
    // 11:50 PM in Paris the day before, though the same afternoon in Los Angeles.
    expect(relativeTime('2026-11-27T22:50:00Z', justAfterMidnightInParis)).toBe('20 min ago')
    expect(relativeTime('2026-11-27T20:00:00Z', justAfterMidnightInParis)).toBe('Yesterday')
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

describe('people', () => {
  const dana = { email: 'dana@example.com', full_name: 'Dana Whitfield' }

  it('names a person by their full name, or their email address', () => {
    expect(displayName(dana)).toBe('Dana Whitfield')
    expect(displayName({ email: 'dana@example.com', full_name: null })).toBe('dana@example.com')
    expect(displayName({ email: 'dana@example.com', full_name: '  ' })).toBe('dana@example.com')
  })

  it("takes the initials from the first and last words of the name, or the email's first letter", () => {
    expect(personInitials(dana)).toBe('DW')
    expect(personInitials({ email: 'p@example.com', full_name: 'Prince' })).toBe('P')
    expect(personInitials({ email: 'a@example.com', full_name: 'Ana María de la Cruz' })).toBe('AC')
    expect(personInitials({ email: 'sam@example.com', full_name: null })).toBe('S')
  })
})
