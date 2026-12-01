import { describe, expect, it } from 'vitest'
import { deal } from '../pages/pages-test-helpers'
import { contact, organization } from '../test-utils'
import { nameMatches, searchRecords, seeAllLabel } from './search'

const larkspur = organization(1, 'Larkspur Learning')
const acme = organization(2, 'Acme Analytics')
const dana = contact(10, 'Dana Whitfield', larkspur)
const platform = deal(7, 'Platform subscription', larkspur, dana, { stage: 'proposal' })

describe('nameMatches', () => {
  it('finds part of a name, in any case', () => {
    expect(nameMatches('Larkspur Learning', 'LARKSPUR')).toBe(true)
    expect(nameMatches('Dana Whitfield', 'whitf')).toBe(true)
    expect(nameMatches('Dana Whitfield', 'spur')).toBe(false)
  })
})

describe('searchRecords', () => {
  it('gives nothing for an empty search', () => {
    expect(searchRecords('', { organizations: [larkspur] })).toEqual([])
    expect(searchRecords('   ', { organizations: [larkspur] })).toEqual([])
  })

  it('finds each kind of record by part of its name, in three groups', () => {
    const groups = searchRecords('a', { organizations: [larkspur, acme], contacts: [dana], deals: [platform] })
    expect(groups.map((group) => group.title)).toEqual(['Organizations', 'Contacts', 'Deals'])
  })

  it('shows each contact’s organization and each deal’s organization and stage', () => {
    const [contacts] = searchRecords('dana', { contacts: [dana] })
    expect(contacts!.matches[0]).toEqual({
      id: 10,
      name: 'Dana Whitfield',
      detail: 'Larkspur Learning',
      href: '/contacts/10',
    })
    const [deals] = searchRecords('platform', { deals: [platform] })
    expect(deals!.matches[0]!.detail).toBe('Larkspur Learning · Proposal')
    const [organizations] = searchRecords('larkspur', { organizations: [larkspur] })
    expect(organizations!.matches[0]!.detail).toBe('')
  })

  it('sorts each group by name and leaves out empty groups', () => {
    const groups = searchRecords('a', { organizations: [larkspur, acme], contacts: [], deals: [] })
    expect(groups).toHaveLength(1)
    expect(groups[0]!.matches.map((match) => match.name)).toEqual(['Acme Analytics', 'Larkspur Learning'])
  })

  it('shows five in each group, and counts the rest for "See all"', () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      contact(100 + i, `Contact ${String(12 - i).padStart(2, '0')}`, acme),
    )
    const [found] = searchRecords('contact', { contacts: many })
    expect(found!.matches.map((match) => match.name)).toEqual([
      'Contact 01',
      'Contact 02',
      'Contact 03',
      'Contact 04',
      'Contact 05',
    ])
    expect(found!.total).toBe(12)
    expect(seeAllLabel(found!)).toBe('See all 12 contacts')
    expect(found!.seeAll).toBe('/contacts?q=contact')
  })

  it('keeps the search text whole in the address of "See all"', () => {
    const [found] = searchRecords('Dana W', { contacts: [dana] })
    expect(found!.seeAll).toBe('/contacts?q=Dana%20W')
  })
})
