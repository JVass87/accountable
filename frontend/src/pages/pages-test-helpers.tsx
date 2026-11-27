import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { Toaster } from 'sonner'
import { vi } from 'vitest'
import type { Contact, Deal, Organization, Pipeline } from '../api/types'
import { App } from '../App'

/** A request the fake backend received. */
export type Sent = { method: string; path: string; body: unknown }

/**
 * What the fake backend answers, by `METHOD /api/path`: a JSON body, or a function that
 * returns a Response (or throws, when the server can't be reached).
 */
export type Routes = Record<string, unknown>

export function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** The server can't be reached, as fetch reports it. */
export function offline(): never {
  throw new TypeError('Failed to fetch')
}

/** Stands in for the backend. Anything not in `routes` is a 404. Returns the requests it received. */
function serve(routes: Routes): Sent[] {
  const sent: Sent[] = []
  const fetchMock = async (input: RequestInfo | URL, init: RequestInit) => {
    const path = String(input)
    const method = String(init.method)
    sent.push({ method, path, body: init.body === undefined ? undefined : JSON.parse(String(init.body)) })
    const key = `${method} ${path}`
    if (!(key in routes)) return reply(404, { detail: 'Not found.', fields: {} })
    const answer = routes[key]
    return typeof answer === 'function' ? answer() : reply(200, answer)
  }
  vi.stubGlobal('fetch', vi.fn(fetchMock))
  return sent
}

type Seed = { organizations?: Organization[]; contacts?: Contact[]; deals?: Deal[]; pipeline?: Pipeline }

/**
 * Renders the whole app at `url`, with lists already loaded from `seed` (they never go
 * stale) and `routes` answering everything else. The dashboard starts empty unless the
 * routes answer it.
 */
export function renderApp(url: string, { seed = {}, routes = {} }: { seed?: Seed; routes?: Routes } = {}) {
  const sent = serve(routes)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  })
  for (const [key, data] of Object.entries(seed)) queryClient.setQueryData([key], data)
  if (!('GET /api/dashboard' in routes)) queryClient.setQueryData(['dashboard'], null)
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [url] })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  )
  return {
    sent,
    router,
    /** The address shown, as `/contacts?status=lead`. */
    address: () => `${router.state.location.pathname}${router.state.location.search}`,
  }
}

/** The requests that changed something, as `PATCH /api/deals/7`. */
export function writes(sent: Sent[]): Sent[] {
  return sent.filter((request) => request.method !== 'GET')
}

const stamp = '2026-11-01T10:00:00Z'

export const deal = (id: number, name: string, org: Organization, person: Contact, fields?: Partial<Deal>): Deal => ({
  id,
  name,
  organization_id: org.id,
  organization_name: org.name,
  contact_id: person.id,
  contact_name: person.name,
  stage: 'new',
  value_usd: 10000,
  probability: 5,
  expected_revenue: 500,
  close_date: '2026-12-20',
  is_late: false,
  board_position: 0,
  created_at: stamp,
  updated_at: stamp,
  ...fields,
})
