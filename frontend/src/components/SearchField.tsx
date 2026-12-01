import { useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { keys, useContacts, useDeals, useOrganizations } from '../api/queries'
import type { Contact, Deal, Organization } from '../api/types'
import { type SearchGroup, type SearchLists, type SearchMatch, searchRecords, seeAllLabel } from '../lib/search'

const LISTS: readonly string[] = [keys.organizations[0], keys.contacts[0], keys.deals[0]]

/** The groups as they show, each match and "See all" numbered in the order the arrow keys go through them. */
type LaidOut = {
  groups: { found: SearchGroup; matches: { match: SearchMatch; index: number }[]; seeAll: number | null }[]
  /** Where each numbered choice leads. */
  hrefs: string[]
}

function layOut(groups: SearchGroup[]): LaidOut {
  const hrefs: string[] = []
  const number = (href: string) => hrefs.push(href) - 1
  return {
    groups: groups.map((found) => ({
      found,
      matches: found.matches.map((match) => ({ match, index: number(match.href) })),
      seeAll: found.total > found.matches.length ? number(found.seeAll) : null,
    })),
    hrefs,
  }
}

const optionId = (listId: string, index: number) => `${listId}-option-${index}`

/**
 * The search in the band (spec 3.16, 4.7): a combo box whose matches open under it from the
 * first character. The lists are fetched again each time it gets the focus, so a teammate's new
 * record can be found, and only while it's in use.
 */
export function SearchField() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const showing = open && query.trim() !== ''

  const choose = (href: string) => {
    setQuery('')
    setOpen(false)
    setHighlighted(-1)
    void navigate(href)
  }

  /** The choices on screen now, from the lists already loaded. */
  const hrefsNow = () => {
    const lists: SearchLists = {
      organizations: queryClient.getQueryData<Organization[]>(keys.organizations),
      contacts: queryClient.getQueryData<Contact[]>(keys.contacts),
      deals: queryClient.getQueryData<Deal[]>(keys.deals),
    }
    return layOut(searchRecords(query, lists)).hrefs
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      // The first Escape closes the matches; the second empties the field.
      if (showing) setOpen(false)
      else setQuery('')
      setHighlighted(-1)
      return
    }
    if (!showing) return
    const hrefs = hrefsNow()
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setHighlighted((current) => Math.min(Math.max(current + step, 0), hrefs.length - 1))
    } else if (event.key === 'Enter' && hrefs[highlighted]) {
      event.preventDefault()
      choose(hrefs[highlighted])
    }
  }

  return (
    // Up to 200 pixels, narrowing first when the band is short of room, so the date and buttons keep their size.
    <div className="relative w-[200px] min-w-0 shrink">
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-band-field-placeholder"
      />
      <input
        type="text"
        role="combobox"
        aria-label="Search organizations, contacts and deals"
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={listId}
        aria-activedescendant={showing && highlighted >= 0 ? optionId(listId, highlighted) : undefined}
        autoComplete="off"
        placeholder="Search"
        value={query}
        onFocus={() => {
          void queryClient.invalidateQueries({ predicate: (cached) => LISTS.includes(String(cached.queryKey[0])) })
          setOpen(true)
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
          setHighlighted(-1)
        }}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-control bg-band-field pr-3 pl-9 text-[14px] text-ink-on-dark placeholder:text-band-field-placeholder focus:ring-2 focus:ring-focus focus:outline-none"
      />
      {showing && <Matches query={query} listId={listId} highlighted={highlighted} onChoose={choose} />}
    </div>
  )
}

type MatchesProps = { query: string; listId: string; highlighted: number; onChoose: (href: string) => void }

/** The matches under the field. Mounted only while they show, so the lists load only while searching. */
function Matches({ query, listId, highlighted, onChoose }: MatchesProps) {
  const organizations = useOrganizations()
  const contacts = useContacts()
  const deals = useDeals()
  const loading = organizations.isPending || contacts.isPending || deals.isPending
  const { groups, hrefs } = layOut(
    searchRecords(query, { organizations: organizations.data, contacts: contacts.data, deals: deals.data }),
  )
  const count = groups.reduce((sum, { found }) => sum + found.total, 0)
  const nothing = `No matches for "${query}".`

  return (
    <div
      className="absolute top-full right-0 z-30 mt-2 w-[400px] rounded-card bg-raised py-2 text-ink shadow-lift"
      data-testid="search-matches"
    >
      <div role="status" className="sr-only">
        {loading ? '' : count === 0 ? nothing : `${count} ${count === 1 ? 'match' : 'matches'}`}
      </div>
      <div
        role="listbox"
        id={listId}
        aria-label="Matches"
        tabIndex={-1}
        // Keeps the focus in the field, so a click chooses a match rather than closing the list first.
        onMouseDown={(event) => event.preventDefault()}
      >
        {groups.map(({ found, matches, seeAll }) => (
          <div key={found.title} role="group" aria-label={found.title} className="py-1">
            <div role="presentation" className="px-4 pt-1 pb-1 text-[12px] font-medium text-ink-muted">
              {found.title}
            </div>
            {matches.map(({ match, index }) => (
              <Option
                key={match.href}
                id={optionId(listId, index)}
                selected={index === highlighted}
                onChoose={() => onChoose(match.href)}
              >
                <span className="block truncate text-[14px] text-ink">{match.name}</span>
                {match.detail && <span className="block truncate text-[12px] text-ink-muted">{match.detail}</span>}
              </Option>
            ))}
            {seeAll !== null && (
              <Option
                id={optionId(listId, seeAll)}
                selected={seeAll === highlighted}
                onChoose={() => onChoose(found.seeAll)}
              >
                <span className="text-[13px] font-medium text-primary-text">{seeAllLabel(found)}</span>
              </Option>
            )}
          </div>
        ))}
      </div>
      {!loading && hrefs.length === 0 && <p className="m-0 px-4 py-2 text-[13px] text-ink-muted">{nothing}</p>}
    </div>
  )
}

type OptionProps = { id: string; selected: boolean; onChoose: () => void; children: ReactNode }

function Option({ id, selected, onChoose, children }: OptionProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      // The focus stays in the field, which names the highlighted option; an option takes it only if clicked into.
      tabIndex={-1}
      className={`cursor-pointer px-4 py-1.5 hover:bg-soft ${selected ? 'bg-soft' : ''}`}
      onClick={onChoose}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onChoose()
      }}
    >
      {children}
    </div>
  )
}
