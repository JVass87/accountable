import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { openSection, signIn } from './helpers'

// Spec 3.13 and 3.15: Light, Dark and System, chosen in the menu under your initials. Each test has a
// new browser context, so it starts with nothing but the session in local storage.

const LIGHT_PAGE = 'rgb(240, 244, 245)' // #F0F4F5
const DARK_PAGE = 'rgb(4, 35, 46)' // #04232E

const pageBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

async function expectMode(page: Page, mode: 'light' | 'dark') {
  await expect.poll(() => pageBackground(page)).toBe(mode === 'dark' ? DARK_PAGE : LIGHT_PAGE)
}

/** Chooses a theme in the menu, which then closes. */
async function choose(page: Page, theme: 'Light' | 'Dark' | 'System') {
  await page
    .getByTestId('band')
    .getByRole('button', { name: /^Menu for / })
    .click()
  await page.getByRole('menu').getByRole('menuitemradio', { name: theme }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
}

async function expectTicked(page: Page, theme: 'Light' | 'Dark' | 'System') {
  await page
    .getByTestId('band')
    .getByRole('button', { name: /^Menu for / })
    .click()
  await expect(page.getByRole('menu').getByRole('menuitemradio', { name: theme })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.keyboard.press('Escape')
}

test('starts in light mode, whatever the device, and the menu switches to dark and back', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expectMode(page, 'light')
  await expectTicked(page, 'Light')
  await choose(page, 'Dark')
  await expectMode(page, 'dark')
  await choose(page, 'Light')
  await expectMode(page, 'light')
})

test('dark is remembered after a reload, in another section, after the test reset, and after signing out and in', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await choose(page, 'Dark')
  await page.reload()
  await expectMode(page, 'dark')
  await expectTicked(page, 'Dark')

  await openSection(page, 'Pipeline')
  await expectMode(page, 'dark')

  expect((await request.post('/api/testing/reset')).status()).toBe(204)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await expectMode(page, 'dark')

  await page
    .getByTestId('band')
    .getByRole('button', { name: /^Menu for / })
    .click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByText("You're signed out.")).toBeVisible()
  await expectMode(page, 'dark')
  await signIn(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await expectMode(page, 'dark')
})

test('System follows the device’s setting both ways while the page is open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await choose(page, 'System')
  await expectMode(page, 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectMode(page, 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expectMode(page, 'light')

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expectMode(page, 'dark')
  await expectTicked(page, 'System')
})

test('opens dark before the app’s code runs', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'Dark')
  // Without the app's code, only the script in index.html can set the theme.
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  await expect(page.getByTestId('band')).toHaveCount(0)
})

test('still changes the theme when the browser won’t store it, and the next visit starts in light mode', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('The browser refused local storage.', 'SecurityError')
      },
    })
  })
  // The browser can't keep the session either, so each visit signs in through the screen.
  await page.goto('/')
  await signIn(page)
  await expectMode(page, 'light')
  await choose(page, 'Dark')
  await expectMode(page, 'dark')
  // Nothing was kept. The fixture checks the console stayed clean.
  await page.reload()
  await signIn(page)
  await expectMode(page, 'light')
})
