import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

// Spec 3.16: the search in the band finds any organization, contact or deal by part of its name.

const field = (page: Page) => page.getByRole('combobox', { name: 'Search organizations, contacts and deals' })
const matches = (page: Page) => page.getByRole('listbox', { name: 'Matches' })

test('finds an organization, a contact and a deal by part of the name, in any case, and opens each', async ({
  page,
}) => {
  await page.goto('/')
  for (const [typed, name] of [
    ['LARKSPUR', 'Larkspur Learning'],
    ['whitf', 'Dana Whitfield'],
    ['ampus licence', 'Campus licence, 2 years'],
  ]) {
    await field(page).fill(typed)
    await matches(page)
      .getByRole('option', { name: new RegExp(`^${name}`) })
      .click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(field(page)).toHaveValue('')
  }
})

test('"See all" opens the table searched for the same text', async ({ page }) => {
  await page.goto('/')
  await field(page).fill('a')
  const contacts = matches(page).getByRole('group', { name: 'Contacts' })
  await contacts.getByRole('option', { name: /^See all \d+ contacts$/ }).click()
  await expect(page).toHaveURL(/\/contacts\?q=a$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Contacts' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('a')
})

test('the keyboard alone finds and opens a record', async ({ page }) => {
  await page.goto('/')
  await field(page).focus()
  await page.keyboard.type('whitfield')
  await expect(matches(page).getByRole('option')).toHaveCount(1)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Dana Whitfield' })).toBeVisible()
})

test('says when nothing matches', async ({ page }) => {
  await page.goto('/')
  await field(page).fill('zzzz')
  await expect(
    page.getByTestId('search-matches').getByText('No matches for "zzzz".', { exact: true }).first(),
  ).toBeVisible()
})
