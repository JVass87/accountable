import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  currentSession,
  forgetSession,
  hasRunOut,
  type Session,
  SESSION_KEY,
  saveSession,
  sessionFrom,
  untilRenewal,
} from './session'

const session: Session = { access_token: 'access', refresh_token: 'refresh', expires_at: 1_800_000_000 }

afterEach(() => {
  vi.restoreAllMocks()
  forgetSession()
})

describe('the stored session', () => {
  it('is kept in local storage under accountable-session, and read back', () => {
    saveSession(session)
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual(session)
    expect(currentSession()).toEqual(session)
  })

  it('is gone once forgotten', () => {
    saveSession(session)
    forgetSession()
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(currentSession()).toBeNull()
  })

  it('ignores what it can’t read', () => {
    localStorage.setItem(SESSION_KEY, 'not json')
    expect(currentSession()).toBeNull()
    localStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: 'access' }))
    expect(currentSession()).toBeNull()
  })

  it('reads a session without a refresh token, as test mode keeps it', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: 'access', expires_at: 1 }))
    expect(currentSession()).toEqual({ access_token: 'access', refresh_token: null, expires_at: 1 })
  })

  it('stays in memory until the page closes when the browser refuses storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Refused', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Refused', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Refused', 'SecurityError')
    })
    saveSession(session)
    expect(currentSession()).toEqual(session)
    forgetSession()
    expect(currentSession()).toBeNull()
  })
})

describe('when it runs out', () => {
  const now = Date.UTC(2026, 10, 27, 15, 0)

  it('runs out at its expiry time', () => {
    const at = sessionFrom('access', null, 3600, now)
    expect(at.expires_at).toBe(now / 1000 + 3600)
    expect(hasRunOut(at, now + 3_599_000)).toBe(false)
    expect(hasRunOut(at, now + 3_600_000)).toBe(true)
  })

  it('is renewed a minute before it runs out, or at once if that has passed', () => {
    const at = sessionFrom('access', 'refresh', 3600, now)
    expect(untilRenewal(at, now)).toBe(3_540_000)
    expect(untilRenewal(at, now + 3_590_000)).toBe(0)
  })
})
