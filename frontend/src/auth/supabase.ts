import type { Config } from '../api/types'
import { type Session, sessionFrom } from './session'

/**
 * Supabase Auth's own HTTP API, called with `fetch` (spec 4.9): signing in with a password,
 * renewing with the refresh token, and signing out. The browser holds only the publishable key.
 */

export const WRONG_EMAIL_OR_PASSWORD = "That email and password don't match."
export const TOO_MANY_TRIES = 'Too many tries. Wait a minute, then try again.'
export const SIGN_IN_UNREACHABLE = "Accountable can't reach its sign-in service. Check your internet connection."

/** Signing in failed, with the message to show (spec 3.14). */
export class SignInError extends Error {}

/** Renewing failed because Supabase has ended the session, for example when the person was removed. */
export class SessionEndedError extends Error {}

type SupabaseSettings = Pick<Config, 'supabase_url' | 'supabase_publishable_key'>
type TokenAnswer = { access_token: string; refresh_token: string; expires_in: number }

async function post(settings: SupabaseSettings, path: string, body: unknown, accessToken?: string): Promise<Response> {
  const key = settings.supabase_publishable_key ?? ''
  try {
    return await fetch(`${settings.supabase_url}/auth/v1${path}`, {
      method: 'POST',
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new SignInError(SIGN_IN_UNREACHABLE)
  }
}

async function sessionFromAnswer(response: Response): Promise<Session> {
  const answer = (await response.json()) as TokenAnswer
  return sessionFrom(answer.access_token, answer.refresh_token, answer.expires_in)
}

export async function signInWithPassword(
  settings: SupabaseSettings,
  email: string,
  password: string,
): Promise<Session> {
  const response = await post(settings, '/token?grant_type=password', { email, password })
  if (response.ok) return sessionFromAnswer(response)
  if (response.status === 429) throw new SignInError(TOO_MANY_TRIES)
  if (response.status >= 500) throw new SignInError(SIGN_IN_UNREACHABLE)
  // Supabase says which was wrong; the screen doesn't (spec 3.14).
  throw new SignInError(WRONG_EMAIL_OR_PASSWORD)
}

/** A fresh session from the refresh token. A SignInError if Supabase can't be reached, so it can be tried again. */
export async function renewSession(settings: SupabaseSettings, refreshToken: string): Promise<Session> {
  const response = await post(settings, '/token?grant_type=refresh_token', { refresh_token: refreshToken })
  if (response.ok) return sessionFromAnswer(response)
  if (response.status >= 500 || response.status === 429) throw new SignInError(SIGN_IN_UNREACHABLE)
  throw new SessionEndedError('Your session has ended.')
}

/**
 * Ends this browser's session in Supabase, leaving the person's other browsers signed in.
 * Signing out here goes ahead even if this fails.
 */
export async function signOutOfSupabase(settings: SupabaseSettings, accessToken: string): Promise<void> {
  try {
    await post(settings, '/logout?scope=local', {}, accessToken)
  } catch {
    // Unreachable: the token runs out by itself within the hour.
  }
}
