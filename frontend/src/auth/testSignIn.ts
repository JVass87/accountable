import { type Session, sessionFrom } from './session'
import { SignInError, WRONG_EMAIL_OR_PASSWORD } from './supabase'

/**
 * Test mode's sign-in (decision 12): the backend's own, for the sample data's made-up teammates,
 * so the end-to-end tests and ui-check never reach Supabase. Its tokens last a day.
 */
export async function testSignIn(email: string, password: string): Promise<Session> {
  let response: Response
  try {
    response = await fetch('/api/testing/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new SignInError("Accountable can't reach its server.")
  }
  if (!response.ok) throw new SignInError(WRONG_EMAIL_OR_PASSWORD)
  const answer = (await response.json()) as { access_token: string; expires_in: number }
  return sessionFrom(answer.access_token, null, answer.expires_in)
}
