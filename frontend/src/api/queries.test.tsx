import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { activity, contact, MAYA, organization } from '../test-utils'
import {
  useContacts,
  useDashboard,
  useDeals,
  useDeleteCheck,
  useDeleteRecord,
  useMoveDeal,
  useOrganizations,
  usePipeline,
  useSaveActivity,
  useSaveContact,
  useSaveDeal,
  useSaveOrganization,
  useTimeline,
} from './queries'
import type { Deal, Pipeline, StageKey } from './types'

afterEach(() => {
  vi.unstubAllGlobals()
})

type Route = unknown | (() => Response | Promise<Response>)

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** A response that never arrives, to look at the screen while a request is on its way. */
const never = () => new Promise<Response>(() => {})

/** Answers requests by method and path, such as "GET /api/deals", and keeps each one. */
function serve(routes: Record<string, Route>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const route = routes[`${init?.method ?? 'GET'} ${String(input)}`]
    if (typeof route === 'function') return route()
    if (route === undefined) return json(404, { detail: 'Not found.', fields: {} })
    return json(200, route)
  })
  vi.stubGlobal('fetch', fetchMock)
  return {
    /** Each request sent, as "METHOD path". */
    requests: () => fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`),
    /** The JSON body of the last request sent to `request`. */
    bodyOf: (request: string) => {
      const call = fetchMock.mock.calls.findLast(([input, init]) => `${init?.method} ${String(input)}` === request)
      return call ? JSON.parse(String(call[1]?.body)) : undefined
    },
  }
}

/** A query cache that keeps what it has until a change makes it stale, as the record pages rely on. */
function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

const meridian = organization(1, 'Meridian Logistics')
const cobalt = organization(2, 'Cobalt Freight')
const dana = contact(10, 'Dana Whitfield', meridian)
const marcus = contact(12, 'Marcus Bell', cobalt)

function deal(id: number, name: string, stage: StageKey, organizationId = 1): Deal {
  return {
    id,
    name,
    organization_id: organizationId,
    organization_name: organizationId === 1 ? meridian.name : cobalt.name,
    contact_id: organizationId === 1 ? dana.id : marcus.id,
    contact_name: organizationId === 1 ? dana.name : marcus.name,
    stage,
    value_usd: 10_000,
    probability: 50,
    expected_revenue: 5_000,
    close_date: '2099-01-01',
    is_late: false,
    board_position: 0,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    created_by: MAYA,
    updated_by: MAYA,
  }
}

const storeRollout = deal(7, 'Store rollout', 'proposal')
const routePlanning = deal(8, 'Route planning licences', 'negotiation')
const fleetTelematics = deal(9, 'Fleet telematics', 'new', 2)

function board(columns: Partial<Record<StageKey, Deal[]>>): Pipeline {
  const stages: StageKey[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']
  return { columns: stages.map((stage) => ({ stage, deals: columns[stage] ?? [] })) }
}

const namesIn = (pipeline: Pipeline | undefined, stage: StageKey) =>
  pipeline?.columns.find((c) => c.stage === stage)?.deals.map((d) => d.name)

describe('reads', () => {
  const reads: [string, () => { data: unknown }, string][] = [
    ['organizations', useOrganizations, '/api/organizations'],
    ['contacts', useContacts, '/api/contacts'],
    ['deals', useDeals, '/api/deals'],
    ['the pipeline', usePipeline, '/api/pipeline'],
    ['the dashboard', useDashboard, '/api/dashboard'],
  ]

  it.each(reads)('loads %s', async (_name, useRead, path) => {
    serve({ [`GET ${path}`]: { from: path } })
    const { result } = renderHook(useRead, { wrapper: setup().wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ from: path }))
  })

  it('asks for a timeline only once the record is known to exist', async () => {
    const { requests } = serve({ 'GET /api/contacts/3/timeline': [activity(1, { description: 'Intro call' })] })
    const { result, rerender } = renderHook(({ known }) => useTimeline('contacts', 3, known), {
      wrapper: setup().wrapper,
      initialProps: { known: false },
    })
    expect(requests()).toEqual([])
    rerender({ known: true })
    await waitFor(() => expect(result.current.data?.map((a) => a.description)).toEqual(['Intro call']))
    expect(requests()).toEqual(['GET /api/contacts/3/timeline'])
  })

  it('asks what a delete would take with it only while the dialog is open', async () => {
    const { requests } = serve({ 'GET /api/organizations/5/delete-check': { contacts: 4, deals: 3, activities: 27 } })
    const { result, rerender } = renderHook(({ open }) => useDeleteCheck('organizations', 5, open), {
      wrapper: setup().wrapper,
      initialProps: { open: false },
    })
    expect(requests()).toEqual([])
    rerender({ open: true })
    await waitFor(() => expect(result.current.data).toEqual({ contacts: 4, deals: 3, activities: 27 }))
  })
})

describe('saves', () => {
  // The hooks send their input as it is, so one made-up input stands in for each kind's.
  type SaveHook = () => { mutateAsync: (save: { id?: number; input: never }) => Promise<unknown> }
  const fields = (name: string) => ({ name }) as never
  const saves: [string, SaveHook, string][] = [
    ['an organization', useSaveOrganization, '/api/organizations'],
    ['a contact', useSaveContact, '/api/contacts'],
    ['a deal', useSaveDeal, '/api/deals'],
    ['an activity', useSaveActivity, '/api/activities'],
  ]

  it.each(saves)('adds %s with a POST of its fields', async (_name, useSave, path) => {
    const { bodyOf } = serve({ [`POST ${path}`]: { id: 4 } })
    const { result } = renderHook(useSave, { wrapper: setup().wrapper })
    await act(() => result.current.mutateAsync({ input: fields('New one') }))
    expect(bodyOf(`POST ${path}`)).toEqual({ name: 'New one' })
  })

  it.each(saves)('changes %s with a PATCH of its fields', async (_name, useSave, path) => {
    const { bodyOf } = serve({ [`PATCH ${path}/4`]: { id: 4 } })
    const { result } = renderHook(useSave, { wrapper: setup().wrapper })
    await act(() => result.current.mutateAsync({ id: 4, input: fields('Renamed') }))
    expect(bodyOf(`PATCH ${path}/4`)).toEqual({ name: 'Renamed' })
  })

  it('fetches what is on screen again, and the rest when it next shows', async () => {
    const larkspur = organization(3, 'Larkspur Learning')
    const { requests } = serve({
      'POST /api/organizations': larkspur,
      'GET /api/organizations': [meridian, larkspur],
      'GET /api/dashboard': { overdue_count: 2 },
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(['organizations'], [meridian])
    queryClient.setQueryData(['dashboard'], { overdue_count: 0 })
    const { result } = renderHook(() => ({ list: useOrganizations(), save: useSaveOrganization() }), { wrapper })

    await act(() => result.current.save.mutateAsync({ input: fields('Larkspur Learning') }))
    await waitFor(() =>
      expect(result.current.list.data?.map((o) => o.name)).toEqual(['Meridian Logistics', 'Larkspur Learning']),
    )
    expect(requests()).not.toContain('GET /api/dashboard')

    const dashboard = renderHook(useDashboard, { wrapper })
    await waitFor(() => expect(dashboard.result.current.data).toEqual({ overdue_count: 2 }))
  })
})

describe('deletes', () => {
  it('takes an organization, its contacts and its deals out of the lists at once', async () => {
    const { requests } = serve({
      'DELETE /api/organizations/1': () => new Response(null, { status: 204 }),
      'GET /api/organizations': never,
      'GET /api/contacts': never,
      'GET /api/deals': never,
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(['organizations'], [meridian, cobalt])
    queryClient.setQueryData(['contacts'], [dana, marcus])
    queryClient.setQueryData(['deals'], [storeRollout, fleetTelematics])
    const onDeleted = vi.fn()
    const { result } = renderHook(
      () => ({ orgs: useOrganizations(), contacts: useContacts(), deals: useDeals(), remove: useDeleteRecord() }),
      { wrapper },
    )

    act(() => result.current.remove.mutate({ kind: 'organizations', id: 1, onDeleted }))

    await waitFor(() => expect(result.current.orgs.data?.map((o) => o.name)).toEqual(['Cobalt Freight']))
    expect(result.current.contacts.data?.map((c) => c.name)).toEqual(['Marcus Bell'])
    expect(result.current.deals.data?.map((d) => d.name)).toEqual(['Fleet telematics'])
    expect(onDeleted).toHaveBeenCalledOnce()
    // The lists are fetched again too, for anything else the delete changed.
    expect(requests()).toEqual(
      expect.arrayContaining(['GET /api/organizations', 'GET /api/contacts', 'GET /api/deals']),
    )
  })

  it('takes a contact out of the contacts at once', async () => {
    serve({ 'DELETE /api/contacts/12': () => new Response(null, { status: 204 }), 'GET /api/contacts': never })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(['contacts'], [dana, marcus])
    const { result } = renderHook(() => ({ contacts: useContacts(), remove: useDeleteRecord() }), { wrapper })

    act(() => result.current.remove.mutate({ kind: 'contacts', id: 12 }))

    await waitFor(() => expect(result.current.contacts.data?.map((c) => c.name)).toEqual(['Dana Whitfield']))
  })

  it("stops a deleted deal's page asking for its timeline", async () => {
    const { requests } = serve({
      'DELETE /api/deals/8': () => new Response(null, { status: 204 }),
      'GET /api/deals': [storeRollout],
      'GET /api/deals/8/timeline': [],
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(['deals'], [storeRollout, routePlanning])
    queryClient.setQueryData(['timeline', 'deals', 8], [activity(1, { deal_id: 8 })])
    const { result } = renderHook(
      () => {
        const deals = useDeals()
        const exists = (deals.data ?? []).some((d) => d.id === 8)
        return { deals, timeline: useTimeline('deals', 8, exists), remove: useDeleteRecord() }
      },
      { wrapper },
    )

    await act(() => result.current.remove.mutateAsync({ kind: 'deals', id: 8 }))

    await waitFor(() => expect(result.current.deals.data?.map((d) => d.name)).toEqual(['Store rollout']))
    expect(requests()).toEqual(['DELETE /api/deals/8', 'GET /api/deals'])
  })

  it('fetches the timelines again after an activity is deleted', async () => {
    serve({
      'DELETE /api/activities/9': () => new Response(null, { status: 204 }),
      'GET /api/deals/7/timeline': [activity(2, { description: 'Still here' })],
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(
      ['timeline', 'deals', 7],
      [activity(9, { description: 'Going' }), activity(2, { description: 'Still here' })],
    )
    const { result } = renderHook(() => ({ timeline: useTimeline('deals', 7), remove: useDeleteRecord() }), {
      wrapper,
    })

    await act(() => result.current.remove.mutateAsync({ kind: 'activities', id: 9 }))

    await waitFor(() => expect(result.current.timeline.data?.map((a) => a.description)).toEqual(['Still here']))
  })

  it('deletes when no lists are loaded yet', async () => {
    const { requests } = serve({ 'DELETE /api/organizations/2': () => new Response(null, { status: 204 }) })
    const { result } = renderHook(useDeleteRecord, { wrapper: setup().wrapper })
    await act(() => result.current.mutateAsync({ kind: 'organizations', id: 2 }))
    expect(requests()).toEqual(['DELETE /api/organizations/2'])
  })
})

describe('moving a deal on the pipeline', () => {
  const today = '2026-11-27'
  const before = board({ proposal: [storeRollout], negotiation: [routePlanning] })

  function renderBoard(routes: Record<string, Route>) {
    const server = serve(routes)
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(['pipeline'], before)
    const { result } = renderHook(() => ({ pipeline: usePipeline(), mover: useMoveDeal() }), { wrapper })
    return { ...server, result }
  }

  it('moves the card at once, then tells the backend where it went', async () => {
    const { result, bodyOf } = renderBoard({ 'POST /api/deals/7/move': never })

    act(() => result.current.mover.move({ dealId: 7, stage: 'negotiation', beforeDealId: 8, today }))

    await waitFor(() => expect(namesIn(result.current.pipeline.data, 'proposal')).toEqual([]))
    expect(namesIn(result.current.pipeline.data, 'negotiation')).toEqual(['Store rollout', 'Route planning licences'])
    expect(bodyOf('POST /api/deals/7/move')).toEqual({ stage: 'negotiation', before_deal_id: 8 })
  })

  it("fetches the board again once the backend has answered, to show the backend's figures", async () => {
    const after = board({ negotiation: [{ ...storeRollout, stage: 'negotiation' }, routePlanning] })
    const { result } = renderBoard({ 'POST /api/deals/7/move': storeRollout, 'GET /api/pipeline': after })

    act(() => result.current.mover.move({ dealId: 7, stage: 'negotiation', beforeDealId: 8, today }))

    await waitFor(() => expect(result.current.pipeline.data).toEqual(after))
  })

  it('puts the card back when the backend refuses, and says why', async () => {
    let refuse = () => {}
    let answerBoard = () => {}
    const { result } = renderBoard({
      'POST /api/deals/7/move': () =>
        new Promise<Response>((resolve) => {
          refuse = () => resolve(json(409, { detail: 'That deal has changed.', fields: {} }))
        }),
      'GET /api/pipeline': () =>
        new Promise<Response>((resolve) => {
          answerBoard = () => resolve(json(200, before))
        }),
    })
    const onError = vi.fn()

    act(() => result.current.mover.move({ dealId: 7, stage: 'won', beforeDealId: null, today }, { onError }))
    await waitFor(() => expect(namesIn(result.current.pipeline.data, 'won')).toEqual(['Store rollout']))
    refuse()

    await waitFor(() => expect(namesIn(result.current.pipeline.data, 'proposal')).toEqual(['Store rollout']))
    expect(namesIn(result.current.pipeline.data, 'won')).toEqual([])
    answerBoard()
    await waitFor(() => expect(onError).toHaveBeenCalledOnce())
    expect(onError.mock.calls[0]![0]).toMatchObject({ detail: 'That deal has changed.' })
  })

  it('still sends the move when no board is loaded', async () => {
    const { requests, bodyOf } = serve({ 'POST /api/deals/7/move': never })
    const { result } = renderHook(useMoveDeal, { wrapper: setup().wrapper })

    act(() => result.current.move({ dealId: 7, stage: 'qualified', beforeDealId: null, today }))

    await waitFor(() => expect(requests()).toEqual(['POST /api/deals/7/move']))
    expect(bodyOf('POST /api/deals/7/move')).toEqual({ stage: 'qualified', before_deal_id: null })
  })
})
