import type { ReactNode } from 'react'
import type { Config, Me } from '../api/types'
import { saveSession } from './session'
import { SessionContext } from './SessionProvider'

/** For unit tests: Maya Ito, one of the sample data's made-up teammates, signed in. */
export const MAYA_ME: Me = { id: 'user-maya', email: 'maya.ito@example.com', full_name: 'Maya Ito' }

/** For unit tests: /api/config in test mode, with the team in Paris. */
export const TEST_CONFIG: Config = {
  sign_in: 'test',
  supabase_url: null,
  supabase_publishable_key: null,
  time_zone: 'Europe/Paris',
}

/** Keeps a day-long session in this browser, as signing in would. */
export function storeTestSession(): void {
  saveSession({
    access_token: 'token-for-maya',
    refresh_token: null,
    expires_at: Math.floor(Date.now() / 1000) + 86_400,
  })
}

type TestSessionProps = { children: ReactNode; person?: Me; signOut?: () => Promise<void> }

/** Wraps what shows once signed in, signed in as `person` (Maya Ito unless a test says otherwise). */
export function TestSession({ children, person = MAYA_ME, signOut = async () => {} }: TestSessionProps) {
  return <SessionContext.Provider value={{ status: 'signed-in', person, signOut }}>{children}</SessionContext.Provider>
}
