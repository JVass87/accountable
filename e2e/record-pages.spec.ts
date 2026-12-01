import { expect, test } from './fixtures'
import { dialog, expectToast, findByName, openSection, search } from './helpers'

test('an organization’s page shows its contacts, deals and timeline', async ({ page }) => {
  await page.goto('/')
  await openSection(page, 'Organizations')
  await page.getByRole('link', { name: 'Meridian Logistics', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Meridian Logistics' })).toBeVisible()

  const contacts = page.getByRole('region', { name: 'Contacts' })
  for (const name of ['Dana Whitfield', 'Raj Mehta', 'Claire Dubois']) {
    await expect(contacts.getByRole('link', { name })).toBeVisible()
  }
  const deals = page.getByRole('region', { name: 'Deals' })
  await expect(deals.getByRole('link', { name: 'Platform subscription, 3 years' })).toBeVisible()
  await expect(deals.getByRole('link', { name: 'Route planning licences' })).toBeVisible()

  const timeline = page.getByRole('region', { name: 'Timeline' })
  await expect(timeline.getByText('Budget approved for Q1. Decision expected mid-January.')).toBeVisible()
  await expect(timeline.getByText('Intro call. They track customers in a shared spreadsheet today.')).toBeVisible()
  await expect(timeline.getByText('Moved from Proposal to Negotiation').first()).toBeVisible()
  await expect(page.getByTestId('band')).toContainText('Open pipeline')
})

test('adding from an organization’s page fills in the organization', async ({ page, request }) => {
  const meridian = await findByName(request, 'organizations', 'Meridian Logistics')
  await page.goto(`/organizations/${meridian.id}`)
  await page.getByRole('region', { name: 'Contacts' }).getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog(page, 'Add contact').getByLabel('Organization')).toHaveValue(String(meridian.id))
  await page.keyboard.press('Escape')
  await page.getByRole('region', { name: 'Deals' }).getByRole('button', { name: 'Add deal' }).click()
  await expect(dialog(page, 'Add deal').getByLabel('Organization')).toHaveValue(String(meridian.id))
})

test('a contact’s page shows their organization, deals and a timeline that includes their deals’ entries', async ({
  page,
}) => {
  await page.goto('/')
  await openSection(page, 'Contacts')
  await search(page, 'Dana')
  await page.getByRole('link', { name: 'Dana Whitfield', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dana Whitfield' })).toBeVisible()

  const details = page.getByRole('region', { name: 'Details' })
  await expect(details.getByRole('link', { name: 'Meridian Logistics' })).toHaveAttribute(
    'href',
    /\/organizations\/\d+/,
  )
  await expect(details).toContainText('Qualified')
  const deals = page.getByRole('region', { name: 'Deals' })
  await expect(deals.getByRole('link')).toHaveCount(2)

  const timeline = page.getByRole('region', { name: 'Timeline' })
  // Logged on Dana herself, and on a deal where Dana is the main contact.
  await expect(timeline.getByText('Intro call. They track customers in a shared spreadsheet today.')).toBeVisible()
  await expect(timeline.getByText('Budget approved for Q1. Decision expected mid-January.')).toBeVisible()
  await expect(timeline.getByRole('link', { name: 'Platform subscription, 3 years' }).first()).toBeVisible()

  // Add deal from here fills in the organization and the contact.
  await deals.getByRole('button', { name: 'Add deal' }).click()
  const form = dialog(page, 'Add deal')
  await expect(form.getByLabel('Main contact')).not.toHaveValue('')
  await expect(form.getByLabel('Main contact').locator('option:checked')).toHaveText('Dana Whitfield')
})

test('a deal’s page changes stage with the stage selector, and the entry appears', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Route planning licences')
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Route planning licences' })).toBeVisible()
  const stages = page.getByRole('group', { name: 'Stage' })
  await expect(stages.getByRole('button', { name: 'Negotiation' })).toHaveAttribute('aria-pressed', 'true')

  await stages.getByRole('button', { name: 'Proposal' }).click()
  await expectToast(page, 'Moved to Proposal')
  await expect(stages.getByRole('button', { name: 'Proposal' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('band')).toContainText('50%')
  const timeline = page.getByRole('region', { name: 'Timeline' })
  await expect(timeline.getByTestId('timeline-entry').first()).toContainText('Moved from Negotiation to Proposal')

  await page.reload()
  await expect(timeline.getByTestId('timeline-entry').first()).toContainText('Moved from Negotiation to Proposal')
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('Proposal')
})

test('a deleted record’s address says it doesn’t exist any more', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Data migration')
  await page.goto(`/deals/${deal.id}`)
  await page.getByTestId('band').getByRole('button', { name: 'Delete' }).click()
  await dialog(page, 'Delete Data migration?').getByRole('button', { name: 'Delete' }).click()
  await expectToast(page, 'Deal deleted')
  await expect(page).toHaveURL(/\/deals$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Deals' })).toBeVisible()

  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByText("This deal doesn't exist any more.")).toBeVisible()
  await page.getByRole('link', { name: 'Go to Deals' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Deals' })).toBeVisible()

  await page.goto('/contacts/99999')
  await expect(page.getByText("This contact doesn't exist any more.")).toBeVisible()
  await page.goto('/organizations/99999')
  await expect(page.getByText("This organization doesn't exist any more.")).toBeVisible()
})

test('deleting a contact from their page goes back to the table', async ({ page, request }) => {
  const megan = await findByName(request, 'contacts', 'Megan Hale')
  await page.goto(`/contacts/${megan.id}`)
  await page.getByTestId('band').getByRole('button', { name: 'Delete' }).click()
  await dialog(page, 'Delete Megan Hale?').getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/contacts$/)
})

test('a sample record shows which teammate added it, and a contact added in the test shows Maya Ito', async ({
  page,
}) => {
  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Harbor Point Health', exact: true }).click()
  await expect(page.getByTestId('added-by')).toHaveText(/^Added by (Maya Ito|Jordan Hayes|Leo Martins) on /)

  await page.getByRole('region', { name: 'Contacts' }).getByRole('button', { name: 'Add contact' }).click()
  const form = dialog(page, 'Add contact')
  await form.getByLabel('Name').fill('Robin Okafor')
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Contact saved')
  await page.getByRole('region', { name: 'Contacts' }).getByRole('link', { name: 'Robin Okafor' }).click()
  await expect(page.getByTestId('added-by')).toHaveText(/^Added by Maya Ito on [A-Z][a-z]{2} \d+, \d{4}\.$/)
})
