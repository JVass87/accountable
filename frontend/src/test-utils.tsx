import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import type { Activity, Contact, Deal, Organization } from './api/types'

/**
 * user-event, which fires the events a person's typing and clicking would, without its pause
 * between keystrokes: typing a few words took most of a second, and every test must take
 * under one (spec 4.8). Like `userEvent.click()` and the rest, each call starts afresh.
 */
export function user() {
  return userEvent.setup({ delay: null })
}

type Seed = { organizations?: Organization[]; contacts?: Contact[]; deals?: Deal[] }

/** Renders inside a router and a query cache filled with `seed`, which never goes stale. */
export function renderWithData(ui: ReactElement, seed: Seed = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  })
  if (seed.organizations) queryClient.setQueryData(['organizations'], seed.organizations)
  if (seed.contacts) queryClient.setQueryData(['contacts'], seed.contacts)
  if (seed.deals) queryClient.setQueryData(['deals'], seed.deals)
  queryClient.setQueryData(['dashboard'], null)
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}

/** Answers fetch calls from a table of paths to JSON bodies. */
export function stubFetch(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input)
    if (!(path in routes)) return new Response(JSON.stringify({ detail: 'Not found.', fields: {} }), { status: 404 })
    return new Response(JSON.stringify(routes[path]), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const stamp = '2026-11-01T10:00:00Z'
/** Who added and last changed a record made here: a made-up teammate, as the sample data's are. */
export const MAYA = { id: 'user-maya', name: 'Maya Ito' }
const recorded = { created_at: stamp, updated_at: stamp, created_by: MAYA, updated_by: MAYA }

export const organization = (id: number, name: string): Organization => ({
  id,
  name,
  website: null,
  industry: null,
  notes: null,
  contact_count: 0,
  open_deal_count: 0,
  open_pipeline: 0,
  ...recorded,
})

export const contact = (id: number, name: string, org: Organization): Contact => ({
  id,
  name,
  email: null,
  phone: null,
  job_title: null,
  status: 'lead',
  organization_id: org.id,
  organization_name: org.name,
  ...recorded,
})

export const activity = (id: number, fields: Partial<Activity>): Activity => ({
  id,
  kind: 'note',
  contact_id: 1,
  contact_name: 'Dana Whitfield',
  deal_id: null,
  deal_name: null,
  organization_id: 1,
  organization_name: 'Meridian Logistics',
  description: `Activity ${id}`,
  occurred_at: stamp,
  follow_up_date: null,
  follow_up_done: false,
  from_stage: null,
  to_stage: null,
  ...recorded,
  ...fields,
})
