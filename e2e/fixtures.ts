import { test as base, expect } from '@playwright/test'

type Fixtures = {
  /** Reloads the sample data before each test. */
  freshData: void
  /**
   * Fails the test if the page logs a console error or throws, unless the test pushed a pattern
   * for it here, such as for a refused request it forced.
   */
  expectedConsoleErrors: RegExp[]
}

export const test = base.extend<Fixtures>({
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
})

export { expect }
