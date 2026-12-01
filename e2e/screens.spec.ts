import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { openSection, tableRows } from './helpers'

// Spec 3.12: a 1280-pixel window doesn't scroll sideways. Playwright hides Chrome's scrollbars by default,
// and with them the room a vertical scrollbar takes, so this file shows them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

/** Each section, and what shows once its data has loaded. */
const sections: Record<'Dashboard' | 'Organizations' | 'Contacts' | 'Deals' | 'Pipeline', (page: Page) => Locator> = {
  Dashboard: (page) => page.getByTestId('won-total'),
  Organizations: (page) => tableRows(page).first(),
  Contacts: (page) => tableRows(page).first(),
  Deals: (page) => tableRows(page).first(),
  Pipeline: (page) => page.getByTestId('deal-card').first(),
}

function widths(page: Page) {
  return page.evaluate(() => ({
    window: window.innerWidth,
    inside: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
}

test('no section scrolls sideways in a 1280-pixel window, scrollbar included', async ({ page }) => {
  await page.goto('/')
  await expect(sections.Dashboard(page)).toBeVisible()
  // The dashboard is taller than the window, so its scrollbar must take room, or this test proves nothing.
  const dashboard = await widths(page)
  expect(dashboard.inside, 'a vertical scrollbar takes room').toBeLessThan(dashboard.window)

  for (const [name, loaded] of Object.entries(sections)) {
    await openSection(page, name as keyof typeof sections)
    await expect(loaded(page)).toBeVisible()
    const { inside, content } = await widths(page)
    expect.soft(content, `${name} is ${content - inside} pixels wider than the window`).toBeLessThanOrEqual(inside)
  }
})

test('the band’s date stays on one line and the menu button stays round, in a 1280-pixel window', async ({ page }) => {
  // The band is full at 1280 wide: the search field narrows so that nothing else is squeezed.
  await page.goto('/')
  await expect(sections.Dashboard(page)).toBeVisible()
  const band = page.getByTestId('band')
  const date = await band.locator('time').boundingBox()
  expect(date!.height, 'the date is on one line').toBeLessThan(20)
  const menu = await band.getByRole('button', { name: 'Menu for Maya Ito' }).boundingBox()
  expect([menu!.width, menu!.height]).toEqual([32, 32])
  const search = await band.getByRole('combobox').boundingBox()
  expect(search!.width).toBeGreaterThanOrEqual(140)
})

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('the sign-in screen doesn’t scroll sideways in a 1280-pixel window either', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('form', { name: 'Sign in' })).toBeVisible()
    const { inside, content } = await widths(page)
    expect(content).toBeLessThanOrEqual(inside)
  })
})
