/**
 * The signed-in session, kept in this browser's local storage so a refresh, a new tab or a
 * restarted browser stays signed in (spec 3.14, 4.9). A browser that refuses storage keeps it
 * in memory instead, until the page closes.
 */
export type Session = {
  access_token: string
  /** Supabase's, for renewing. Test mode's tokens last a day and have none. */
  refresh_token: string | null
  /** When the access token runs out, in seconds since 1970. */
  expires_at: number
}

/** Where this browser keeps the session. The end-to-end tests write the same key. */
export const SESSION_KEY = 'accountable-session'

/** A minute before the access token runs out, it's renewed. */
export const RENEW_BEFORE_SECONDS = 60

let inMemory: Session | null = null

function parse(raw: string | null): Session | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<Session>
    if (typeof value.access_token !== 'string' || typeof value.expires_at !== 'number') return null
    return {
      access_token: value.access_token,
      refresh_token: typeof value.refresh_token === 'string' ? value.refresh_token : null,
      expires_at: value.expires_at,
    }
  } catch {
    return null
  }
}

/** The session this browser holds, if any. */
export function currentSession(): Session | null {
  try {
    return parse(localStorage.getItem(SESSION_KEY))
  } catch {
    return inMemory
  }
}

export function saveSession(session: Session): void {
  inMemory = session
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // Kept in memory: the session lasts until the page closes.
  }
}

export function forgetSession(): void {
  inMemory = null
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // Nothing kept, so nothing to forget.
  }
}

/** A session from a token's lifetime in seconds, as Supabase and test mode give it. */
export function sessionFrom(
  accessToken: string,
  refreshToken: string | null,
  expiresIn: number,
  now = Date.now(),
): Session {
  return { access_token: accessToken, refresh_token: refreshToken, expires_at: Math.floor(now / 1000) + expiresIn }
}

/** True once the access token has run out. */
export function hasRunOut(session: Session, now = Date.now()): boolean {
  return session.expires_at * 1000 <= now
}

/** How long until the session should be renewed, in milliseconds: a minute before it runs out. */
export function untilRenewal(session: Session, now = Date.now()): number {
  return Math.max(0, (session.expires_at - RENEW_BEFORE_SECONDS) * 1000 - now)
}
