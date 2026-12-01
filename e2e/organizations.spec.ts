import { expect, test } from './fixtures'
import {
  apiGet,
  columnTexts,
  dialog,
  expectToast,
  fillForm,
  findByName,
  mainButton,
  openSection,
  row,
  search,
  tableRows,
} from './helpers'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Organizations')
})

test('add, search, sort both ways and edit an organization, and each change is kept', async ({ page, request }) => {
  await mainButton(page, 'Add organization').click()
  const form = dialog(page, 'Add organization')
  await fillForm(form, {
    Name: 'Acme Analytics',
    Website: 'acme.example',
    Industry: 'Software',
    Notes: 'Met at a trade show.',
  })
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Organization saved')
  await expect(form).toBeHidden()
  await expect(row(page, 'Acme Analytics')).toContainText('acme.example')

  await page.reload()
  await expect(row(page, 'Acme Analytics')).toBeVisible()

  // Search ignores capital letters.
  await search(page, 'ACME')
  await expect(tableRows(page)).toHaveCount(1)
  await search(page, 'logistics')
  await expect(tableRows(page)).toHaveCount(2)
  await search(page, 'nothing like this')
  await expect(page.getByText('No organizations match "nothing like this".')).toBeVisible()
  await search(page, '')
  const total = (await apiGet<unknown[]>(request, '/organizations')).length
  await expect(tableRows(page)).toHaveCount(total)

  // Starts sorted by name; a heading click reverses it.
  const ascending = await columnTexts(page, 0)
  expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b)))
  await page.getByRole('button', { name: 'Name' }).click()
  await expect.poll(() => columnTexts(page, 0)).toEqual([...ascending].reverse())
  await page.getByRole('button', { name: 'Open pipeline' }).click()
  const money = async () => (await columnTexts(page, 5)).map((t) => Number(t.replace(/[$,]/g, '')))
  const isSorted = (values: number[]) =>
    values.every((v, i) => i === 0 || v <= values[i - 1]!) || values.every((v, i) => i === 0 || v >= values[i - 1]!)
  await expect.poll(async () => isSorted(await money())).toBe(true)
  const pipeline = await money()

  // The view is kept in the address.
  await page.reload()
  await expect.poll(() => columnTexts(page, 5)).toEqual(pipeline.map((n) => `$${n.toLocaleString('en-US')}`))

  await page.getByRole('button', { name: 'Edit Acme Analytics' }).click()
  const edit = dialog(page, 'Edit organization')
  await expect(edit.getByLabel('Name')).toHaveValue('Acme Analytics')
  await fillForm(edit, { Name: 'Acme Analytics Group' })
  await edit.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Organization saved')
  await expect(row(page, 'Acme Analytics Group')).toBeVisible()
  await page.reload()
  await expect(row(page, 'Acme Analytics Group')).toBeVisible()
  await expect(row(page, 'Acme Analytics Group')).toContainText('Software')
})

test('a duplicate name is refused with its message', async ({ page }) => {
  await mainButton(page, 'Add organization').click()
  const form = dialog(page, 'Add organization')
  await fillForm(form, { Name: 'larkspur LEARNING' })
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText("There's already an organization called Larkspur Learning.")).toBeVisible()
  await form.getByRole('button', { name: 'Cancel' }).click()
  await expect(form).toBeHidden()
})

test('a name is needed', async ({ page }) => {
  await mainButton(page, 'Add organization').click()
  const form = dialog(page, 'Add organization')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText('Enter a name.')).toBeVisible()
})

test('deleting an organization says what else goes, then removes it all', async ({ page, request }) => {
  const larkspur = await findByName(request, 'organizations', 'Larkspur Learning')
  const check = await apiGet<{ contacts: number; deals: number; activities: number }>(
    request,
    `/organizations/${larkspur.id}/delete-check`,
  )
  expect(check.contacts).toBeGreaterThan(0)

  await page.getByRole('button', { name: 'Delete Larkspur Learning' }).click()
  const confirm = dialog(page, 'Delete Larkspur Learning?')
  await expect(confirm).toContainText(
    `Delete Larkspur Learning? This also deletes ${check.contacts} contacts, ${check.deals} deals and ${check.activities} activities. This can't be undone.`,
  )
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expectToast(page, 'Organization deleted')
  await expect(row(page, 'Larkspur Learning')).toHaveCount(0)

  await page.reload()
  await expect(row(page, 'Larkspur Learning')).toHaveCount(0)
  await openSection(page, 'Contacts')
  await search(page, 'Tomás')
  await expect(page.getByText('No contacts match "Tomás".')).toBeVisible()
  await openSection(page, 'Deals')
  await search(page, 'Larkspur')
  await expect(page.getByText('No deals match "Larkspur".')).toBeVisible()
})

test('cancelling a delete changes nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Delete Cobalt Freight' }).click()
  const confirm = dialog(page, 'Delete Cobalt Freight?')
  await expect(confirm).toContainText('This also deletes')
  await page.keyboard.press('Escape')
  await expect(confirm).toBeHidden()
  await page.reload()
  await expect(row(page, 'Cobalt Freight')).toBeVisible()
})
