import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { openSection } from './helpers'

// Spec 3.13. Each test has a new browser context, so it starts with empty local storage.

const LIGHT_PAGE = 'rgb(240, 244, 245)' // #F0F4F5
const DARK_PAGE = 'rgb(4, 35, 46)' // #04232E

const darkModeButton = (page: Page) => page.getByTestId('band').getByRole('button', { name: 'Dark mode' })
const pageBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

async function expectMode(page: Page, mode: 'light' | 'dark') {
  await expect(darkModeButton(page)).toHaveAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false')
  await expect.poll(() => pageBackground(page)).toBe(mode === 'dark' ? DARK_PAGE : LIGHT_PAGE)
}

test('starts in light mode, and the button switches to dark mode and back', async ({ page }) => {
  await page.goto('/')
  await expectMode(page, 'light')
  await darkModeButton(page).click()
  await expectMode(page, 'dark')
  await darkModeButton(page).click()
  await expectMode(page, 'light')
})

test('dark mode is remembered after a reload, in every section, and after the data is reset', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await darkModeButton(page).click()
  await page.reload()
  await expectMode(page, 'dark')

  await openSection(page, 'Pipeline')
  await expectMode(page, 'dark')

  const reset = await request.post('/api/testing/reset')
  expect(reset.status()).toBe(204)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await expectMode(page, 'dark')
})

test('opens in dark mode before the app’s code runs', async ({ page }) => {
  await page.goto('/')
  await darkModeButton(page).click()
  // Without the app's code, only the script in index.html can set the mode.
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  await expect(page.getByTestId('band')).toHaveCount(0)
})

test('ignores the device’s own dark mode setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expectMode(page, 'light')
})

test('still works when the browser won’t store the choice', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('The browser refused local storage.', 'SecurityError')
      },
    })
  })
  await page.goto('/')
  await expectMode(page, 'light')
  await darkModeButton(page).click()
  await expectMode(page, 'dark')
  // Nothing was kept, so the next visit starts in light mode. The fixture checks the console stayed clean.
  await page.reload()
  await expectMode(page, 'light')
})
