import { differenceInMinutes, format } from 'date-fns'
import type { Day, Instant, Me } from '../api/types'
import { daysBetween, dayOf, inTeamZone, parseDay, todayDay } from './dates'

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

/** `2:05 PM`, in the team's time zone. */
export function formatTime(instant: Instant | Date): string {
  return format(inTeamZone(instant), 'h:mm a')
}

/** `Nov 27, 2026, 2:05 PM`, in the team's time zone. */
export function formatDateTime(instant: Instant): string {
  return format(inTeamZone(instant), 'MMM d, yyyy, h:mm a')
}

/** Today for the team: `Fri, Nov 27, 2026` in the band, `Friday, November 27, 2026` on the dashboard. */
export function formatToday(style: 'short' | 'long', now: Date = new Date()): string {
  return format(inTeamZone(now), style === 'short' ? 'EEE, MMM d, yyyy' : 'EEEE, MMMM d, yyyy')
}

/** How long ago: "25 min ago", "3 hr ago", "Yesterday", "4 days ago", then the date, by the team's days. */
export function relativeTime(instant: Instant, now: Date = new Date()): string {
  const minutes = differenceInMinutes(now, new Date(instant))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const days = daysBetween(dayOf(instant), dayOf(now))
  if (days === 0) return `${Math.floor(minutes / 60)} hr ago`
  if (days === 1) return 'Yesterday'
  if (days > 0 && days < 7) return `${days} days ago`
  return format(inTeamZone(instant), 'MMM d, yyyy')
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

/** Initials, for pipeline cards and the menu: "Dana Whitfield" is "DW", "Prince" is "P". */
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

/** How the app names a person (spec 3.14): their full name, or their email address. */
export function displayName(person: Pick<Me, 'email' | 'full_name'>): string {
  return person.full_name?.trim() || person.email
}

/** A person's initials (spec 3.14): from their full name, or the first letter of their email address. */
export function personInitials(person: Pick<Me, 'email' | 'full_name'>): string {
  const name = person.full_name?.trim()
  return name ? initials(name) : person.email.charAt(0).toUpperCase()
}
