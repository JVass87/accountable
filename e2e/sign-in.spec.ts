import { expect, test } from './fixtures'
import { findByName, openSection, signIn, TEAMMATES } from './helpers'

// Spec 3.14. These tests start signed out; test mode's sign-in stands in for Supabase (decision 12).
test.use({ signedIn: false })

const signInScreen = (page: import('@playwright/test').Page) => page.getByRole('form', { name: 'Sign in' })

test('signed out, each section shows the sign-in screen, and the API refuses a request with no token', async ({
  page,
}) => {
  for (const path of ['/', '/organizations', '/contacts', '/deals', '/pipeline']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
    await expect(signInScreen(page).getByLabel('Email')).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe(path)
  }
  // The page's own request context carries no token.
  const refused = await page.request.get('/api/deals')
  expect(refused.status()).toBe(401)
  expect(await refused.json()).toEqual({ detail: 'Sign in to continue.', fields: {} })
})

test('a wrong password is refused with its message', async ({ page, expectedConsoleErrors }) => {
  // Only the server can say a password is wrong, and Chrome logs its refusal, as it would Supabase's.
  expectedConsoleErrors.push(/status of 400/)
  await page.goto('/')
  await signIn(page, TEAMMATES.maya, 'not-the-password')
  await expect(signInScreen(page).getByRole('alert')).toHaveText("That email and password don't match.")
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
})

test('signing in at a deal’s address opens that deal, and the session survives a reload', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Platform subscription, 3 years')
  await page.goto(`/deals/${deal.id}`)
  await signIn(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Platform subscription, 3 years' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Platform subscription, 3 years' })).toBeVisible()
  await openSection(page, 'Pipeline')
})

test.describe('signed in', () => {
  test.use({ signedIn: true })

  test('signing out from the menu shows the sign-in screen, and reaches another tab', async ({ page, context }) => {
    await page.goto('/deals')
    const other = await context.newPage()
    await other.goto('/pipeline')
    await expect(other.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()

    await page.getByTestId('band').getByRole('button', { name: 'Menu for Maya Ito' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page.getByText("You're signed out.")).toBeVisible()
    await expect(page.getByRole('form', { name: 'Sign in' })).toBeVisible()
    await expect(other.getByRole('form', { name: 'Sign in' })).toBeVisible()
  })
})
