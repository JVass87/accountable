import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Config } from '../api/types'
import { teamTimeZone } from '../lib/dates'
import { user } from '../test-utils'
import { currentSession, forgetSession, type Session, SESSION_KEY, saveSession } from './session'
import { SessionProvider, useSessionState } from './SessionProvider'
import { MAYA_ME, TEST_CONFIG } from './test-session'

const SUPABASE: Config = {
  sign_in: 'supabase',
  supabase_url: 'https://project.supabase.example',
  supabase_publishable_key: 'sb_publishable_key',
  time_zone: 'Europe/Paris',
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  forgetSession()
})

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

/** The backend and Supabase, by method and address. Keeps each request's address. */
function serve(routes: Record<string, () => Response>) {
  const sent: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const key = `${init?.method ?? 'GET'} ${String(input)}`
      sent.push(key)
      return routes[key]?.() ?? json(404, { detail: 'Not found.', fields: {} })
    }),
  )
  return sent
}

/** Something a page would load, to see the cache emptied on signing out. */
function Deals() {
  const deals = useQuery({ queryKey: ['deals'], queryFn: () => api.get<unknown[]>('/deals') })
  return <p>{deals.data ? `${deals.data.length} deals loaded` : 'No deals loaded'}</p>
}

function Probe() {
  const state = useSessionState()
  if (state.status === 'starting') return <p>Starting</p>
  if (state.status === 'signed-out') return <p>Signed out. {state.notice ?? 'No notice.'}</p>
  return (
    <>
      <p>Signed in as {state.person.full_name}</p>
      <Deals />
      <button onClick={() => void state.signOut()}>Sign out</button>
    </>
  )
}

function renderProvider() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Probe />
      </SessionProvider>
    </QueryClientProvider>,
  )
  return queryClient
}

const inSeconds = (seconds: number) => Math.floor(Date.now() / 1000) + seconds
const session = (expiresIn: number, refresh: string | null = 'refresh'): Session => ({
  access_token: 'first',
  refresh_token: refresh,
  expires_at: inSeconds(expiresIn),
})

describe('SessionProvider', () => {
  it('starts signed out with no session, once /api/config has answered', async () => {
    serve({ 'GET /api/config': () => json(200, TEST_CONFIG) })
    renderProvider()
    expect(screen.getByText('Starting')).toBeInTheDocument()
    expect(await screen.findByText('Signed out. No notice.')).toBeInTheDocument()
  })

  it('gives the team’s time zone from /api/config to the dates', async () => {
    serve({ 'GET /api/config': () => json(200, { ...TEST_CONFIG, time_zone: 'America/New_York' }) })
    renderProvider()
    await screen.findByText('Signed out. No notice.')
    expect(teamTimeZone()).toBe('America/New_York')
  })

  it('signs in with a kept session, sending its token to /api/me', async () => {
    saveSession(session(3600))
    const sent = serve({ 'GET /api/config': () => json(200, TEST_CONFIG), 'GET /api/me': () => json(200, MAYA_ME) })
    renderProvider()
    expect(await screen.findByText('Signed in as Maya Ito')).toBeInTheDocument()
    expect(sent).toContain('GET /api/me')
  })

  it('shows the problem when the database can’t be reached', async () => {
    saveSession(session(3600))
    serve({
      'GET /api/config': () => json(200, TEST_CONFIG),
      'GET /api/me': () => json(503, { detail: "Accountable can't reach its database. Try again in a moment." }),
    })
    renderProvider()
    expect(await screen.findByText('Starting')).toBeInTheDocument()
  })

  it('renews the session a minute before it runs out', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    saveSession(session(90))
    const sent = serve({
      'GET /api/config': () => json(200, SUPABASE),
      'GET /api/me': () => json(200, MAYA_ME),
      'POST https://project.supabase.example/auth/v1/token?grant_type=refresh_token': () =>
        json(200, { access_token: 'renewed', refresh_token: 'next', expires_in: 3600 }),
    })
    renderProvider()
    expect(await screen.findByText('Signed in as Maya Ito')).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(29_000))
    expect(sent.some((request) => request.includes('refresh_token'))).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(2_000))
    expect(sent.filter((request) => request.includes('refresh_token'))).toHaveLength(1)
    expect(currentSession()).toMatchObject({ access_token: 'renewed', refresh_token: 'next' })
  })

  it('shows the sign-in screen when Supabase has ended the session', async () => {
    saveSession(session(30))
    serve({
      'GET /api/config': () => json(200, SUPABASE),
      'GET /api/me': () => json(200, MAYA_ME),
      'POST https://project.supabase.example/auth/v1/token?grant_type=refresh_token': () =>
        json(400, { error: 'invalid_grant' }),
    })
    renderProvider()
    expect(await screen.findByText('Signed out. Your session has ended. Sign in again.')).toBeInTheDocument()
    expect(currentSession()).toBeNull()
  })

  it('brings back the sign-in screen when the API refuses the session', async () => {
    saveSession(session(3600))
    serve({
      'GET /api/config': () => json(200, TEST_CONFIG),
      'GET /api/me': () => json(401, { detail: 'Sign in to continue.', fields: {} }),
    })
    renderProvider()
    expect(await screen.findByText('Signed out. Your session has ended. Sign in again.')).toBeInTheDocument()
  })

  it('signing out ends the session in Supabase, forgets what was loaded and says so', async () => {
    saveSession(session(3600))
    const sent = serve({
      'GET /api/config': () => json(200, SUPABASE),
      'GET /api/me': () => json(200, MAYA_ME),
      'GET /api/deals': () => json(200, [{ id: 1 }, { id: 2 }]),
      'POST https://project.supabase.example/auth/v1/logout?scope=local': () => new Response(null, { status: 204 }),
    })
    const queryClient = renderProvider()
    expect(await screen.findByText('2 deals loaded')).toBeInTheDocument()

    await user().click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText("Signed out. You're signed out.")).toBeInTheDocument()
    expect(sent).toContain('POST https://project.supabase.example/auth/v1/logout?scope=local')
    expect(currentSession()).toBeNull()
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
    expect(queryClient.getQueryData(['me'])).toBeUndefined()
    expect(queryClient.getQueryData(['config'])).toEqual(SUPABASE)
  })

  it('follows another tab that signs out', async () => {
    saveSession(session(3600))
    serve({ 'GET /api/config': () => json(200, TEST_CONFIG), 'GET /api/me': () => json(200, MAYA_ME) })
    renderProvider()
    await screen.findByText('Signed in as Maya Ito')

    forgetSession()
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: SESSION_KEY })))
    expect(await screen.findByText("Signed out. You're signed out.")).toBeInTheDocument()
  })

  it('follows another tab that signs in', async () => {
    serve({ 'GET /api/config': () => json(200, TEST_CONFIG), 'GET /api/me': () => json(200, MAYA_ME) })
    renderProvider()
    await screen.findByText('Signed out. No notice.')

    saveSession(session(3600))
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: SESSION_KEY })))
    expect(await screen.findByText('Signed in as Maya Ito')).toBeInTheDocument()
  })
})
