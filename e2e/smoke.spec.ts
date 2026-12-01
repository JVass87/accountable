import { expect, test } from './fixtures'
import { openSection, tableRows } from './helpers'

test('the dashboard is the landing page, with its figures and charts', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('band')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  for (const label of ['Revenue won this month', 'Open pipeline', 'Expected revenue', 'Win rate, last 90 days']) {
    await expect(page.getByTestId(`figure-${label}`).getByTestId('figure-value')).toHaveText(/\d/)
  }
  await expect(page.getByRole('img', { name: /^Revenue won by month/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Deals won and lost by month/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Follow-ups' }).getByRole('checkbox').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem')).toHaveCount(10)
})

test('every section shows the sample data', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Organizations')
  await expect.poll(() => tableRows(page).count()).toBeGreaterThanOrEqual(14)
  await openSection(page, 'Contacts')
  await expect.poll(() => tableRows(page).count()).toBeGreaterThanOrEqual(44)
  await openSection(page, 'Deals')
  await expect.poll(() => tableRows(page).count()).toBeGreaterThanOrEqual(44)
  await openSection(page, 'Pipeline')
  await expect(page.getByTestId('deal-card')).toHaveCount(29)
  await openSection(page, 'Dashboard')
})

test('nothing is fetched from the internet, fonts included', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol !== 'data:') outside.push(request.url())
  })
  for (const path of [
    '/',
    '/organizations',
    '/contacts',
    '/deals',
    '/pipeline',
    '/organizations/1',
    '/contacts/1',
    '/deals/1',
  ]) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
  }
  expect(outside).toEqual([])
  expect(await page.evaluate(() => document.fonts.check('16px "Instrument Sans"'))).toBe(true)
})

test('an unknown address shows Page not found', async ({ page }) => {
  await page.goto('/nowhere')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to the dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
})
