import { expect, test } from './fixtures'
import {
  apiGet,
  columnTexts,
  dialog,
  expectToast,
  fillForm,
  findByName,
  formatDay,
  mainButton,
  openSection,
  row,
  tableRows,
  today,
} from './helpers'

const PIPELINE_ORDER = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Deals')
})

test('adding a deal: the contact picker follows the organization, and a contact is needed', async ({ page }) => {
  await mainButton(page, 'Add deal').click()
  const form = dialog(page, 'Add deal')
  await fillForm(form, { Name: 'Supply chain visibility pilot', Organization: 'Kestrel Foods', 'Value (USD)': '45000' })
  const picker = form.getByLabel('Main contact')
  await expect(picker.getByRole('option')).toHaveText(['Choose a main contact', 'Diego Alvarez', 'Rachel Moore'])
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText('Choose a main contact.')).toBeVisible()

  // Another organization offers its own contacts, and the choice is cleared.
  await fillForm(form, { Organization: 'Silverbirch Insurance' })
  await expect(picker).toHaveValue('')
  await expect(picker.getByRole('option')).toHaveText(['Choose a main contact', 'Martin Shaw', 'Priyanka Das'])
  await fillForm(form, { 'Main contact': 'Martin Shaw' })
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Deal saved')

  await page.reload()
  const added = row(page, 'Supply chain visibility pilot')
  await expect(added).toContainText('Silverbirch Insurance')
  await expect(added).toContainText('Martin Shaw')
  await expect(added).toContainText('New')
  await expect(added).toContainText('$45,000')
  await expect(added).toContainText('5%')
})

test('late deals show the Late pill', async ({ page, request }) => {
  const deals = await apiGet<{ name: string; is_late: boolean }[]>(request, '/deals')
  const late = deals.filter((d) => d.is_late)
  expect(late.length).toBe(4)
  for (const deal of late) {
    await expect(tableRows(page).filter({ hasText: deal.name }).filter({ hasText: 'Late' }).first()).toBeVisible()
  }
  await expect(page.getByText('Late', { exact: true })).toHaveCount(late.length)
})

test('stage sorts in pipeline order', async ({ page }) => {
  const stageRank = (texts: string[]) => texts.map((t) => PIPELINE_ORDER.indexOf(t))
  const ascending = (ranks: number[]) => ranks.every((r, i) => i === 0 || r >= ranks[i - 1]!)
  expect(ascending(stageRank(await columnTexts(page, 3)))).toBe(true)

  await page.getByRole('button', { name: 'Stage' }).click()
  await expect.poll(async () => stageRank(await columnTexts(page, 3))[0]).toBe(PIPELINE_ORDER.indexOf('Lost'))
  const descending = stageRank(await columnTexts(page, 3))
  expect(ascending([...descending].reverse())).toBe(true)
})

test('editing the stage to Won sets 100% and today, and the contact becomes a customer', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit Route planning licences' }).click()
  const form = dialog(page, 'Edit deal')
  await fillForm(form, { Stage: 'Won' })
  await expect(form.getByLabel('Probability (%)')).toHaveValue('100')
  await expect(form.getByLabel('Close date')).toHaveValue(today())
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Marked as won. Dana Whitfield is now a customer.')

  await page.reload()
  const won = row(page, 'Route planning licences')
  await expect(won).toContainText('Won')
  await expect(won).toContainText('100%')
  await expect(won).toContainText(formatDay(today()))
  await openSection(page, 'Contacts')
  await expect(row(page, 'Dana Whitfield')).toContainText('Customer')
})

test('deleting a deal shows its activity count, and the deal is gone after a refresh', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Store rollout, 40 sites')
  const check = await apiGet<{ activities: number }>(request, `/deals/${deal.id}/delete-check`)
  expect(check.activities).toBeGreaterThan(1)

  await page.getByRole('button', { name: 'Delete Store rollout, 40 sites' }).click()
  const confirm = dialog(page, 'Delete Store rollout, 40 sites?')
  await expect(confirm).toContainText(`This also deletes ${check.activities} activities. This can't be undone.`)
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expectToast(page, 'Deal deleted')
  await page.reload()
  await expect(row(page, 'Store rollout, 40 sites')).toHaveCount(0)
})

test('a won deal can’t close in the future', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit Data migration' }).click()
  const form = dialog(page, 'Edit deal')
  await fillForm(form, { Stage: 'Lost', 'Close date': '2099-01-01' })
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText("A won or lost deal can't close in the future.")).toBeVisible()
})
