import { TZDate, tzOffset } from '@date-fns/tz'
import { addDays as addDaysToDate, differenceInCalendarDays, format } from 'date-fns'
import type { Day, Instant, StageKey } from '../api/types'
import { isOpen } from './stages'

/**
 * The team's time zone (decision 14), which /api/config gives. "Today" and every time shown
 * are the team's, not this computer's, so everyone sees the same day.
 */
let teamZone = 'Europe/Paris'

export function setTeamTimeZone(zone: string): void {
  teamZone = zone
}

export function teamTimeZone(): string {
  return teamZone
}

/** A moment, read in the team's time zone: its day, hours and minutes are the team's. */
export function inTeamZone(instant: Instant | Date = new Date()): TZDate {
  return new TZDate(typeof instant === 'string' ? Date.parse(instant) : instant.getTime(), teamZone)
}

/**
 * A `YYYY-MM-DD` string as a local date. Never `new Date(string)`, which reads it as
 * midnight UTC: the day before in the Americas.
 */
export function parseDay(day: Day): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, date ?? 1)
}

/** A local date as `YYYY-MM-DD`. */
export function toDay(date: Date): Day {
  return format(date, 'yyyy-MM-dd')
}

/** Today for the team, as `YYYY-MM-DD`. */
export function todayDay(): Day {
  return dayOf(new Date())
}

export function addDays(day: Day, days: number): Day {
  return toDay(addDaysToDate(parseDay(day), days))
}

/** Calendar days from `from` to `to`: positive when `to` is later. */
export function daysBetween(from: Day, to: Day): number {
  return differenceInCalendarDays(parseDay(to), parseDay(from))
}

/** An open deal whose close date is before today. On its close date it isn't late yet. */
export function isLate(stage: StageKey, closeDate: Day, today: Day = todayDay()): boolean {
  return isOpen(stage) && closeDate < today
}

/** The team's day at a moment, as `YYYY-MM-DD`. */
export function dayOf(instant: Instant | Date): Day {
  return format(inTeamZone(instant), 'yyyy-MM-dd')
}

/** A value for `<input type="datetime-local">`: the moment's date and time for the team. */
export function toZonedInput(instant: Instant | Date): string {
  return format(inTeamZone(instant), "yyyy-MM-dd'T'HH:mm")
}

/**
 * A typed `<input type="datetime-local">` value, read as the team's date and time, in UTC. In the
 * hour that happens twice when the clocks go back, it's the first; in the hour skipped when they
 * go forward, it moves on an hour.
 */
export function fromZonedInput(value: string): Instant {
  const [day = '', time = ''] = value.split('T')
  const [year, month, date] = day.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  const wall = Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1, hours ?? 0, minutes ?? 0)
  return new Date(wallTimeToUtc(wall)).toISOString()
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/**
 * The moment when the team's clocks show `wall` (a date and time written as if it were UTC).
 * Worked out from the zone's offsets on either side, so the answer doesn't depend on this
 * computer's own time zone.
 */
function wallTimeToUtc(wall: number): number {
  const offsetBefore = tzOffset(teamZone, new Date(wall - DAY))
  const offsetAfter = tzOffset(teamZone, new Date(wall + DAY))
  const candidates = [offsetBefore, offsetAfter]
    .map((offset) => wall - offset * MINUTE)
    .filter((moment, i, all) => all.indexOf(moment) === i)
    .filter((moment) => wall - tzOffset(teamZone, new Date(moment)) * MINUTE === moment)
  // Shown twice, the first; never shown, because the clocks jumped over it, an hour on.
  return candidates.length > 0 ? Math.min(...candidates) : wall - offsetBefore * MINUTE
}
