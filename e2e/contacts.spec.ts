import { expect, test } from './fixtures'
import {
  apiGet,
  columnTexts,
  dialog,
  expectToast,
  fillForm,
  mainButton,
  openSection,
  row,
  search,
  tableRows,
} from './helpers'

type Contact = { id: number; name: string; status: 'lead' | 'qualified' | 'customer' }

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Contacts')
})

test('saving without an organization shows its message', async ({ page }) => {
  await mainButton(page, 'Add contact').click()
  const form = dialog(page, 'Add contact')
  await fillForm(form, { Name: 'Nina Larsen' })
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText('Choose an organization.')).toBeVisible()
  await expect(form).toBeVisible()
})

test('the status filter and its counts', async ({ page, request }) => {
  const contacts = await apiGet<Contact[]>(request, '/contacts')
  const count = (status: Contact['status']) => contacts.filter((c) => c.status === status).length
  const filter = page.getByRole('group', { name: 'Filter by status' })
  await expect(filter.getByRole('button', { name: `All ${contacts.length}` })).toBeVisible()
  await expect(filter.getByRole('button', { name: `Leads ${count('lead')}` })).toBeVisible()
  await expect(filter.getByRole('button', { name: `Qualified ${count('qualified')}` })).toBeVisible()
  await expect(filter.getByRole('button', { name: `Customers ${count('customer')}` })).toBeVisible()

  await filter.getByRole('button', { name: /^Customers/ }).click()
  await expect(tableRows(page)).toHaveCount(count('customer'))
  expect(new Set(await columnTexts(page, 5))).toEqual(new Set(['Customer']))
  await expect(page).toHaveURL(/status=customer/)

  await page.reload()
  await expect(tableRows(page)).toHaveCount(count('customer'))
  await filter.getByRole('button', { name: /^Leads/ }).click()
  await expect(tableRows(page)).toHaveCount(count('lead'))
  await filter.getByRole('button', { name: /^All/ }).click()
  await expect(tableRows(page)).toHaveCount(contacts.length)
})

test('add, edit and delete a contact who is not a main contact, and each change is kept', async ({ page }) => {
  await mainButton(page, 'Add contact').click()
  const form = dialog(page, 'Add contact')
  await fillForm(form, {
    Name: 'Nina Larsen',
    Organization: 'Kestrel Foods',
    'Job title': 'Head of Procurement',
    Email: 'nina.larsen@kestrelfoods.example',
    Phone: '(312) 555-0188',
  })
  await expect(form.getByLabel('Status')).toHaveValue('lead')
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Contact saved')
  await page.reload()
  await expect(row(page, 'Nina Larsen')).toContainText('Kestrel Foods')
  await expect(row(page, 'Nina Larsen')).toContainText('Lead')

  await page.getByRole('button', { name: 'Edit Nina Larsen' }).click()
  const edit = dialog(page, 'Edit contact')
  await fillForm(edit, { Status: 'Qualified', 'Job title': 'Procurement Director' })
  await edit.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Contact saved')
  await page.reload()
  await expect(row(page, 'Nina Larsen')).toContainText('Procurement Director')
  await expect(row(page, 'Nina Larsen')).toContainText('Qualified')

  await page.getByRole('button', { name: 'Delete Nina Larsen' }).click()
  const confirm = dialog(page, 'Delete Nina Larsen?')
  await expect(confirm).toContainText("Delete Nina Larsen? This can't be undone.")
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expectToast(page, 'Contact deleted')
  await page.reload()
  await search(page, 'Nina')
  await expect(page.getByText('No contacts match "Nina".')).toBeVisible()
})

test('an invalid email is refused', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit Megan Hale' }).click()
  const form = dialog(page, 'Edit contact')
  await fillForm(form, { Email: 'megan at harbor' })
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText('Enter an email address like name@example.com.')).toBeVisible()
})

test('deleting a main contact is blocked, and the dialog lists their deals as links', async ({ page }) => {
  await page.getByRole('button', { name: 'Delete Dana Whitfield' }).click()
  const blocked = dialog(page, "Dana Whitfield can't be deleted yet")
  await expect(blocked).toContainText(
    "Dana Whitfield is the main contact on 2 deals, so can't be deleted yet. Give each deal another main contact first:",
  )
  await expect(blocked.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  await expect(blocked.getByRole('link', { name: 'Route planning licences' })).toBeVisible()
  await blocked.getByRole('link', { name: 'Platform subscription, 3 years' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Platform subscription, 3 years' })).toBeVisible()
  await expect(page).toHaveURL(/\/deals\/\d+$/)

  await openSection(page, 'Contacts')
  await expect(row(page, 'Dana Whitfield')).toBeVisible()
})

test('moving a main contact to another organization is blocked too', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit Dana Whitfield' }).click()
  const form = dialog(page, 'Edit contact')
  await fillForm(form, { Organization: 'Cobalt Freight' })
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByRole('alert')).toContainText(
    "Dana Whitfield is the main contact on 2 deals, so can't move to another organization yet.",
  )
  await expect(form.getByRole('link', { name: 'Route planning licences' })).toBeVisible()
  await form.getByRole('button', { name: 'Cancel' }).click()
  await page.reload()
  await expect(row(page, 'Dana Whitfield')).toContainText('Meridian Logistics')
})
