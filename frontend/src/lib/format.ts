import { differenceInMinutes, format, isSameDay, subDays } from 'date-fns'
import type { Day } from '../api/types'
import { daysBetween, parseDay, todayDay, toDay } from './dates'

const usdFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
})

/** Money in full, rounded to the dollar: `$48,000`. */
export function usd(value: number): string {
  return usdFormat.format(Math.round(value))
}

/** Money shortened, for chart axes only: `$480k`, `$1.2M`. */
export function usdShort(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) {
    const millions = value / 1_000_000
    return `$${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`
  }
  if (abs >= 1_000) return `$${Math.round(value / 1_000)}k`
  return `$${Math.round(value)}`
}

/** A share as a whole percentage: `51%`. */
export function percent(fraction: number | null | undefined): string {
  if (fraction === null || fraction === undefined) return '–'
  return `${Math.round(fraction * 100)}%`
}

/** `Nov 27, 2026` */
export function formatDay(day: Day): string {
  return format(parseDay(day), 'MMM d, yyyy')
}

/** `Nov 27`, for cards and lists. */
export function formatShortDay(day: Day): string {
  return format(parseDay(day), 'MMM d')
}

/** `2:05 PM`, in local time. */
export function formatTime(instant: string | Date): string {
  return format(typeof instant === 'string' ? new Date(instant) : instant, 'h:mm a')
}

/** `Nov 27, 2026, 2:05 PM`, in local time. */
export function formatDateTime(instant: string): string {
  return format(new Date(instant), 'MMM d, yyyy, h:mm a')
}

/** How long ago: "25 min ago", "3 hr ago", "Yesterday", "4 days ago", then the date. */
export function relativeTime(instant: string, now: Date = new Date()): string {
  const then = new Date(instant)
  const minutes = differenceInMinutes(now, then)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (isSameDay(then, now)) return `${Math.floor(minutes / 60)} hr ago`
  if (isSameDay(then, subDays(now, 1))) return 'Yesterday'
  const days = daysBetween(toDay(then), toDay(now))
  if (days > 0 && days < 7) return `${days} days ago`
  return format(then, 'MMM d, yyyy')
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** "Due today", "Due in 3 days" or "3 days overdue". */
export function followUpLabel(day: Day, today: Day = todayDay()): string {
  const days = daysBetween(today, day)
  if (days === 0) return 'Due today'
  if (days > 0) return `Due in ${plural(days, 'day')}`
  return `${plural(-days, 'day')} overdue`
}

/** On a timeline: "Done", "Due today", "Due Dec 2" or "3 days overdue". */
export function followUpState(day: Day, done: boolean, today: Day = todayDay()): { label: string; overdue: boolean } {
  if (done) return { label: 'Done', overdue: false }
  const days = daysBetween(today, day)
  if (days < 0) return { label: followUpLabel(day, today), overdue: true }
  if (days === 0) return { label: 'Due today', overdue: false }
  return { label: `Due ${formatShortDay(day)}`, overdue: false }
}

/** A timeline's day heading: "Today", "Yesterday" or "Nov 20, 2026". */
export function dayHeading(day: Day, today: Day = todayDay()): string {
  const days = daysBetween(day, today)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return formatDay(day)
}

const PLURALS: Record<string, string> = { activity: 'activities' }

/** "4 contacts, 3 deals and 27 activities", leaving out the zeros. */
export function joinCounts(parts: [number, string][]): string {
  const words = parts
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${n === 1 ? word : (PLURALS[word] ?? `${word}s`)}`)
  if (words.length <= 1) return words[0] ?? ''
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/** A contact's initials, for pipeline cards: "Dana Whitfield" is "DW". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return (first + last).toUpperCase()
}

/** A `YYYY-MM` month as "Nov", "November 2026" or "N". */
export function monthName(month: string, style: 'short' | 'long' | 'initial' = 'short'): string {
  const [year, number] = month.split('-').map(Number)
  const date = new Date(year ?? 1970, (number ?? 1) - 1, 1)
  if (style === 'long') return format(date, 'MMMM yyyy')
  const short = format(date, 'MMM')
  return style === 'initial' ? short[0]! : short
}
