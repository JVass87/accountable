import type { Contact, Deal, Organization } from '../api/types'
import { stageName } from './stages'

/**
 * The search in the band (spec 3.16): it runs in the browser over the lists the tables load,
 * and matches the way the tables' search does, so it gives the same answers on any database
 * (decision 13).
 */

export const PER_GROUP = 5

export type SearchMatch = { id: number; name: string; detail: string; href: string }

export type SearchGroup = {
  title: 'Organizations' | 'Contacts' | 'Deals'
  matches: SearchMatch[]
  /** How many match in all; more than PER_GROUP means "See all". */
  total: number
  /** The section's table, searched for the same text. */
  seeAll: string
}

export type SearchLists = { organizations?: Organization[]; contacts?: Contact[]; deals?: Deal[] }

/** A part of the name, both sides in lower case, as the tables' `includesString` does. */
export function nameMatches(name: string, query: string): boolean {
  return name.toLowerCase().includes(query.toLowerCase())
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })

function group<T extends { id: number; name: string }>(
  title: SearchGroup['title'],
  section: string,
  records: T[],
  query: string,
  detail: (record: T) => string,
): SearchGroup {
  const found = records.filter((record) => nameMatches(record.name, query)).sort(byName)
  return {
    title,
    total: found.length,
    matches: found.slice(0, PER_GROUP).map((record) => ({
      id: record.id,
      name: record.name,
      detail: detail(record),
      href: `/${section}/${record.id}`,
    })),
    seeAll: `/${section}?q=${encodeURIComponent(query)}`,
  }
}

/** Organizations, contacts and deals whose name contains `query`, in three groups, leaving out empty ones. */
export function searchRecords(query: string, lists: SearchLists): SearchGroup[] {
  if (query.trim() === '') return []
  return [
    group('Organizations', 'organizations', lists.organizations ?? [], query, () => ''),
    group('Contacts', 'contacts', lists.contacts ?? [], query, (c) => c.organization_name),
    group('Deals', 'deals', lists.deals ?? [], query, (d) => `${d.organization_name} · ${stageName(d.stage)}`),
  ].filter((found) => found.total > 0)
}

/** "See all 12 contacts" */
export function seeAllLabel(found: SearchGroup): string {
  return `See all ${found.total} ${found.title.toLowerCase()}`
}
