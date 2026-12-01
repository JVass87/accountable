import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  renewSession,
  SessionEndedError,
  SIGN_IN_UNREACHABLE,
  SignInError,
  signInWithPassword,
  signOutOfSupabase,
  TOO_MANY_TRIES,
  WRONG_EMAIL_OR_PASSWORD,
} from './supabase'
import { testSignIn } from './testSignIn'

const settings = { supabase_url: 'https://project.supabase.example', supabase_publishable_key: 'sb_publishable_key' }
const tokens = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600, token_type: 'bearer' }

afterEach(() => {
  vi.unstubAllGlobals()
})

function answer(status: number, body: unknown = {}) {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function offline() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }),
  )
}

async function messageOf(promise: Promise<unknown>): Promise<string> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(SignInError)
  return (error as Error).message
}

describe('signing in with Supabase', () => {
  it('sends the email and password with the publishable key, and keeps the session', async () => {
    const fetchMock = answer(200, tokens)
    const before = Math.floor(Date.now() / 1000)
    const session = await signInWithPassword(settings, 'dana@example.com', 'secret')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://project.supabase.example/auth/v1/token?grant_type=password')
    expect(init).toMatchObject({ method: 'POST', headers: { apikey: 'sb_publishable_key' } })
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'dana@example.com', password: 'secret' })
    expect(session.access_token).toBe('access')
    expect(session.refresh_token).toBe('refresh')
    expect(session.expires_at).toBeGreaterThanOrEqual(before + 3600)
  })

  it('says the email and password don’t match, without saying which', async () => {
    answer(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' })
    expect(await messageOf(signInWithPassword(settings, 'dana@example.com', 'wrong'))).toBe(WRONG_EMAIL_OR_PASSWORD)
    expect(WRONG_EMAIL_OR_PASSWORD).toBe("That email and password don't match.")
  })

  it('says to wait after too many tries', async () => {
    answer(429)
    expect(await messageOf(signInWithPassword(settings, 'dana@example.com', 'secret'))).toBe(TOO_MANY_TRIES)
    expect(TOO_MANY_TRIES).toBe('Too many tries. Wait a minute, then try again.')
  })

  it('says it can’t reach the sign-in service with no network, or when Supabase fails', async () => {
    offline()
    expect(await messageOf(signInWithPassword(settings, 'dana@example.com', 'secret'))).toBe(SIGN_IN_UNREACHABLE)
    answer(503)
    expect(await messageOf(signInWithPassword(settings, 'dana@example.com', 'secret'))).toBe(SIGN_IN_UNREACHABLE)
    expect(SIGN_IN_UNREACHABLE).toBe("Accountable can't reach its sign-in service. Check your internet connection.")
  })
})

describe('renewing', () => {
  it('sends the refresh token with the publishable key', async () => {
    const fetchMock = answer(200, { ...tokens, access_token: 'renewed', refresh_token: 'next' })
    const session = await renewSession(settings, 'refresh')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://project.supabase.example/auth/v1/token?grant_type=refresh_token')
    expect(init).toMatchObject({ headers: { apikey: 'sb_publishable_key' } })
    expect(JSON.parse(String(init?.body))).toEqual({ refresh_token: 'refresh' })
    expect(session).toMatchObject({ access_token: 'renewed', refresh_token: 'next' })
  })

  it('says the session has ended when Supabase refuses the refresh token', async () => {
    answer(400, { error: 'invalid_grant' })
    await expect(renewSession(settings, 'refresh')).rejects.toBeInstanceOf(SessionEndedError)
  })

  it('can be tried again later when Supabase can’t be reached', async () => {
    offline()
    await expect(renewSession(settings, 'refresh')).rejects.toBeInstanceOf(SignInError)
  })
})

describe('signing out', () => {
  it('ends this browser’s session in Supabase, with the token and the publishable key', async () => {
    const fetchMock = answer(204)
    await signOutOfSupabase(settings, 'access')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://project.supabase.example/auth/v1/logout?scope=local')
    expect(init).toMatchObject({ headers: { apikey: 'sb_publishable_key', Authorization: 'Bearer access' } })
  })

  it('goes ahead in the browser when Supabase can’t be reached', async () => {
    offline()
    await expect(signOutOfSupabase(settings, 'access')).resolves.toBeUndefined()
  })
})

describe('test mode’s sign-in', () => {
  it('posts to the backend instead of Supabase, and its session has no refresh token', async () => {
    const fetchMock = answer(200, { access_token: 'test-token', expires_in: 86_400 })
    const session = await testSignIn('maya.ito@example.com', 'teammate')
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/testing/sign-in')
    expect(session).toMatchObject({ access_token: 'test-token', refresh_token: null })
  })

  it('refuses a wrong password with the same message', async () => {
    answer(400, { detail: "That email and password don't match.", fields: {} })
    expect(await messageOf(testSignIn('maya.ito@example.com', 'wrong'))).toBe(WRONG_EMAIL_OR_PASSWORD)
  })

  it('says when the server can’t be reached', async () => {
    offline()
    expect(await messageOf(testSignIn('maya.ito@example.com', 'teammate'))).toBe("Accountable can't reach its server.")
  })
})
