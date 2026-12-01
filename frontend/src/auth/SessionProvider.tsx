import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ApiError, api, onSessionEnded } from '../api/client'
import type { Config, Me } from '../api/types'
import { setTeamTimeZone } from '../lib/dates'
import {
  currentSession,
  forgetSession,
  hasRunOut,
  type Session,
  SESSION_KEY,
  saveSession,
  untilRenewal,
} from './session'
import { renewSession, SessionEndedError, signInWithPassword, signOutOfSupabase } from './supabase'
import { testSignIn } from './testSignIn'

export const SIGNED_OUT = "You're signed out."
export const SESSION_ENDED = 'Your session has ended. Sign in again.'

/** When Supabase couldn't be reached to renew the session, it's tried again this much later. */
const RETRY_RENEWAL_MS = 30_000

export type SessionState =
  /** Waiting for /api/config, or for /api/me after signing in; `problem` says why it's stuck. */
  | { status: 'starting'; problem: string | null }
  | { status: 'signed-out'; notice: string | null; signIn: (email: string, password: string) => Promise<void> }
  | { status: 'signed-in'; person: Me; signOut: () => Promise<void> }

export const SessionContext = createContext<SessionState>({ status: 'starting', problem: null })

/** The whole app's state of signing in. App shows the sign-in screen until it's 'signed-in'. */
export function useSessionState(): SessionState {
  return useContext(SessionContext)
}

/** The signed-in person, and signing out (spec 3.15). Only for what shows once signed in. */
export function useSession(): { person: Me; signOut: () => Promise<void> } {
  const state = useSessionState()
  if (state.status !== 'signed-in') throw new Error('useSession() is only for what shows once signed in.')
  return state
}

/** The session kept in this browser, unless it has run out with no way to renew it. */
function startingSession(): Session | null {
  const stored = currentSession()
  return stored && (stored.refresh_token || !hasRunOut(stored)) ? stored : null
}

function problemOf(error: unknown): string | null {
  return error instanceof ApiError && !error.unreachable && error.status !== 401 ? error.detail : null
}

/**
 * Signing in and out, and staying signed in (spec 3.14, 4.9): loads /api/config, keeps the
 * session, renews it a minute before it runs out, loads /api/me, and follows other tabs.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const config = useQuery({ queryKey: ['config'], queryFn: () => api.get<Config>('/config'), staleTime: Infinity })
  const [session, setSession] = useState<Session | null>(startingSession)
  const [notice, setNotice] = useState<string | null>(null)
  const [renewalTries, setRenewalTries] = useState(0)
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api.get<Me>('/me'),
    // A token that has run out waits for its renewal rather than earning a 401.
    enabled: config.isSuccess && session !== null && !hasRunOut(session),
    staleTime: Infinity,
  })

  // Before anything is drawn: dates and times are the team's (decision 14).
  if (config.data) setTeamTimeZone(config.data.time_zone)

  const end = useCallback(
    (message: string) => {
      forgetSession()
      // Nothing of this person's stays for whoever signs in next on this browser.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'config' })
      setNotice(message)
      setSession(null)
    },
    [queryClient],
  )

  const renewed = useCallback((next: Session) => {
    setRenewalTries(0)
    setSession(next)
  }, [])
  const retryRenewal = useCallback(() => setRenewalTries((tries) => tries + 1), [])

  useEffect(() => onSessionEnded(() => end(SESSION_ENDED)), [end])
  useFollowOtherTabs(session, setSession, end)
  useRenewal(session, config.data, renewalTries, renewed, retryRenewal, end)

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!config.data) return
      const signedIn =
        config.data.sign_in === 'test'
          ? await testSignIn(email, password)
          : await signInWithPassword(config.data, email, password)
      saveSession(signedIn)
      setNotice(null)
      setSession(signedIn)
    },
    [config.data],
  )

  const signOut = useCallback(async () => {
    const ending = currentSession()
    if (config.data?.sign_in === 'supabase' && ending) await signOutOfSupabase(config.data, ending.access_token)
    end(SIGNED_OUT)
  }, [config.data, end])

  const state = useMemo<SessionState>(() => {
    if (!config.data) return { status: 'starting', problem: problemOf(config.error) }
    if (!session) return { status: 'signed-out', notice, signIn }
    if (!me.data) return { status: 'starting', problem: problemOf(me.error) }
    return { status: 'signed-in', person: me.data, signOut }
  }, [config.data, config.error, session, notice, signIn, me.data, me.error, signOut])

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
}

/** Another tab that signs in, renews or signs out changes local storage, and this tab follows it. */
function useFollowOtherTabs(session: Session | null, setSession: (session: Session) => void, end: (m: string) => void) {
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key !== SESSION_KEY && event.key !== null) return
      const stored = currentSession()
      if (stored) setSession(stored)
      else if (session) end(SIGNED_OUT)
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [session, setSession, end])
}

/**
 * Renews the session a minute before it runs out, or 30 seconds after a try that couldn't reach
 * Supabase. Test mode's sessions have no refresh token, and last a day.
 */
function useRenewal(
  session: Session | null,
  config: Config | undefined,
  tries: number,
  renewed: (session: Session) => void,
  retry: () => void,
  end: (message: string) => void,
) {
  useEffect(() => {
    const refreshToken = session?.refresh_token
    if (!session || !refreshToken || !config) return
    const renew = async () => {
      try {
        const next = await renewSession(config, refreshToken)
        saveSession(next)
        renewed(next)
      } catch (error) {
        const stored = currentSession()
        // Another tab may have renewed it first, with the same refresh token.
        if (stored && stored.access_token !== session.access_token) renewed(stored)
        else if (error instanceof SessionEndedError) end(SESSION_ENDED)
        else retry()
      }
    }
    const timer = setTimeout(() => void renew(), tries > 0 ? RETRY_RENEWAL_MS : untilRenewal(session))
    return () => clearTimeout(timer)
  }, [session, config, tries, renewed, retry, end])
}
