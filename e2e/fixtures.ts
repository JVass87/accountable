import { test as base, expect } from '@playwright/test'
import { TEAMMATES, TEST_PASSWORD } from './helpers'

/** The session the app keeps in local storage, as signing in leaves it (spec 4.9). */
type Session = { access_token: string; refresh_token: null; expires_at: number }

type Fixtures = {
  /** Whether the test starts signed in as Maya Ito. A test about signing in sets it to false. */
  signedIn: boolean
  /** Maya Ito's session from test mode's own sign-in (decision 12), for the page and the tests' own requests. */
  session: Session
  /** Reloads the sample data before each test. */
  freshData: void
  /**
   * Fails the test if the page logs a console error or throws, unless the test pushed a pattern
   * for it here, such as for a refused request it forced.
   */
  expectedConsoleErrors: RegExp[]
  /** Fails the test if the page sends a request anywhere but the app, which keeps Supabase and the internet out. */
  onlyTheApp: void
}

export const test = base.extend<Fixtures>({
  signedIn: [true, { option: true }],

  session: async ({ playwright, baseURL }, use) => {
    const api = await playwright.request.newContext({ baseURL })
    const response = await api.post('/api/testing/sign-in', {
      data: { email: TEAMMATES.maya, password: TEST_PASSWORD },
    })
    expect(response.status(), 'signing in as Maya Ito').toBe(200)
    const { access_token, expires_in } = (await response.json()) as { access_token: string; expires_in: number }
    await api.dispose()
    await use({ access_token, refresh_token: null, expires_at: Math.floor(Date.now() / 1000) + expires_in })
  },

  // The browser starts with the session already kept, as after signing in.
  storageState: async ({ signedIn, session, baseURL }, use) => {
    const localStorage = [{ name: 'accountable-session', value: JSON.stringify(session) }]
    await use({ cookies: [], origins: signedIn ? [{ origin: new URL(baseURL!).origin, localStorage }] : [] })
  },

  // The tests' own requests to the API, such as the reset and apiGet, carry Maya Ito's token.
  request: async ({ playwright, baseURL, session }, use) => {
    const api = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { Authorization: `Bearer ${session.access_token}` },
    })
    await use(api)
    await api.dispose()
  },

  freshData: [
    async ({ request }, use) => {
      const response = await request.post('/api/testing/reset')
      expect(response.status(), 'resetting the test database').toBe(204)
      await use()
    },
    { auto: true },
  ],

  expectedConsoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      page.on('pageerror', (error) => errors.push(error.message))
      const expectedConsoleErrors: RegExp[] = []
      await use(expectedConsoleErrors)
      const unexpected = errors.filter((text) => !expectedConsoleErrors.some((pattern) => pattern.test(text)))
      expect(unexpected, 'the browser console should have no errors').toEqual([])
    },
    { auto: true },
  ],

  onlyTheApp: [
    async ({ context, baseURL }, use) => {
      const app = new URL(baseURL!).origin
      const outside: string[] = []
      context.on('request', (request) => {
        const url = request.url()
        if (!url.startsWith(`${app}/`) && !/^(data|blob|about):/.test(url)) outside.push(url)
      })
      await use()
      expect(outside, 'the page should send requests only to the app').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
