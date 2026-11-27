import { addDays as addDaysToDate, differenceInCalendarDays, format } from 'date-fns'
import type { Day, StageKey } from '../api/types'
import { isOpen } from './stages'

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

/** Today on this computer, as `YYYY-MM-DD`. */
export function todayDay(): Day {
  return toDay(new Date())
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

/** The local day of a UTC time, as `YYYY-MM-DD`. */
export function dayOf(instant: string): Day {
  return toDay(new Date(instant))
}

/** A value for `<input type="datetime-local">`, in local time. */
export function toLocalInput(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm")
}
