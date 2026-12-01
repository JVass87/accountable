import { expect, test } from './fixtures'
import { apiGet, dialog, expectToast, findByName, openSection, today } from './helpers'

type Deal = { id: number; name: string; stage: string; value_usd: number; expected_revenue: number; close_date: string }

const OPEN = ['new', 'qualified', 'proposal', 'negotiation']
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

function daysAgo(n: number): string {
  const date = new Date()
  date.setDate(date.getDate() - n)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function figure(page: import('@playwright/test').Page, label: string) {
  return page.getByTestId(`figure-${label}`).getByTestId('figure-value')
}

test('the band’s figures equal those worked out from the deals', async ({ page, request }) => {
  const deals = await apiGet<Deal[]>(request, '/deals')
  const now = today()
  const monthStart = `${now.slice(0, 8)}01`
  const wonThisMonth = deals
    .filter((d) => d.stage === 'won' && d.close_date >= monthStart && d.close_date <= now)
    .reduce((s, d) => s + d.value_usd, 0)
  const open = deals.filter((d) => OPEN.includes(d.stage))
  const openPipeline = open.reduce((s, d) => s + d.value_usd, 0)
  const expected = open.reduce((s, d) => s + d.expected_revenue, 0)
  const closed = deals.filter(
    (d) => (d.stage === 'won' || d.stage === 'lost') && d.close_date >= daysAgo(90) && d.close_date <= now,
  )
  const won = closed.filter((d) => d.stage === 'won').length

  await page.goto('/')
  await expect(figure(page, 'Revenue won this month')).toHaveText(usd(wonThisMonth))
  await expect(figure(page, 'Open pipeline')).toHaveText(usd(openPipeline))
  await expect(figure(page, 'Expected revenue')).toHaveText(usd(expected))
  await expect(figure(page, 'Win rate, last 90 days')).toHaveText(`${Math.round((won / closed.length) * 100)}%`)
  await expect(page.getByTestId('figure-Win rate, last 90 days')).toContainText(`${won} won of ${closed.length} closed`)
  await expect(page.getByTestId('figure-Open pipeline')).toContainText(`${open.length} open deals`)
})

test('winning a deal raises "Revenue won this month" by its value', async ({ page, request }) => {
  await page.goto('/')
  const before = Number(((await figure(page, 'Revenue won this month').textContent()) ?? '').replace(/[$,]/g, ''))

  const deal = await findByName(request, 'deals', 'Route planning licences')
  const { value_usd } = await apiGet<Deal>(request, `/deals/${deal.id}`)
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Won' }).click()
  await expectToast(page, 'Marked as won. Dana Whitfield is now a customer.')

  await openSection(page, 'Dashboard')
  await expect(figure(page, 'Revenue won this month')).toHaveText(usd(before + value_usd))
})

test('a new follow-up shows in the list', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Compliance module')
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Log activity' }).click()
  const form = dialog(page, 'Log activity')
  await form.getByLabel('Description').fill('Send the compliance checklist')
  await form.getByLabel('Follow-up date (optional)').fill(today())
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Activity logged')

  await openSection(page, 'Dashboard')
  const dueToday = page.getByRole('region', { name: 'Follow-ups' }).getByRole('region', { name: 'Today' })
  await expect(dueToday.getByText('Send the compliance checklist')).toBeVisible()
  await expect(dueToday.getByRole('link', { name: 'Compliance module' }).first()).toBeVisible()
})

test('the overdue badge matches the Overdue group', async ({ page }) => {
  await page.goto('/')
  const overdue = page
    .getByRole('region', { name: 'Follow-ups' })
    .getByRole('region', { name: 'Overdue' })
    .getByRole('listitem')
  const count = await overdue.count()
  expect(count).toBe(4)
  const badge = page.getByTestId('overdue-badge')
  await expect(badge).toHaveText(`${count} overdue follow-ups`)
  await expect(page.getByRole('region', { name: 'Follow-ups' })).toContainText(`${count} overdue`)

  await overdue.first().getByRole('checkbox').check()
  await expectToast(page, 'Follow-up marked done')
  await expect(overdue).toHaveCount(count - 1)
  await expect(badge).toHaveText(`${count - 1} overdue follow-ups`)
})

test('the charts show the last 12 months and the funnel', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('img', { name: /^Revenue won by month/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Deals won and lost by month/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Sales funnel/ })).toBeVisible()
  const steps = page.getByRole('list', { name: 'Value that reached each stage' }).getByRole('listitem')
  await expect(steps).toHaveCount(5)
  await expect(steps.first()).toContainText('New')
  await expect(steps.last()).toContainText('Won')
})

test('recent activity shows who added each entry', async ({ page }) => {
  await page.goto('/')
  const entries = page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem')
  await expect(entries).toHaveCount(10)
  for (const entry of await entries.all()) {
    await expect(entry).toContainText(/by (Maya Ito|Jordan Hayes|Leo Martins)/)
  }
})
