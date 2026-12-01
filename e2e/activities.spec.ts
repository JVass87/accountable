import { expect, test } from './fixtures'
import { card, dialog, dragCard, expectToast, findByName, openSection } from './helpers'

function inDays(n: number): string {
  const date = new Date()
  date.setDate(date.getDate() + n)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

test('a call with a follow-up logged on a contact is first in the timeline and comes up on the dashboard, until marked done', async ({
  page,
  request,
}) => {
  const raj = await findByName(request, 'contacts', 'Raj Mehta')
  await page.goto(`/contacts/${raj.id}`)
  await page.getByRole('button', { name: 'Log activity' }).click()
  const form = dialog(page, 'Log activity')
  await expect(form).toContainText('On Raj Mehta')
  await form.getByText('Call', { exact: true }).click()
  await form.getByLabel('Description').fill('Walked through the webhook design with Raj.')
  await form.getByLabel('Follow-up date (optional)').fill(inDays(4))
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Activity logged')

  const timeline = page.getByRole('region', { name: 'Timeline' })
  const first = timeline.getByTestId('timeline-entry').first()
  await expect(first).toContainText('Walked through the webhook design with Raj.')
  await expect(first).toContainText('Call')
  await expect(first).toContainText('Due ')

  await openSection(page, 'Dashboard')
  const comingUp = page.getByRole('region', { name: 'Follow-ups' }).getByRole('region', { name: 'Coming up' })
  await expect(comingUp.getByText('Walked through the webhook design with Raj.')).toBeVisible()

  await page.getByRole('checkbox', { name: 'Mark done: Walked through the webhook design with Raj.' }).check()
  await expectToast(page, 'Follow-up marked done')
  await expect(
    page.getByRole('region', { name: 'Follow-ups' }).getByText('Walked through the webhook design with Raj.'),
  ).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('region', { name: 'Follow-ups' }).getByText('Walked through the webhook design with Raj.'),
  ).toHaveCount(0)

  // Done shows on the timeline, and can be undone there.
  await page.goto(`/contacts/${raj.id}`)
  await expect(first).toContainText('Done')
  await first.getByRole('button', { name: 'Mark not done' }).click()
  await expect(first.getByRole('button', { name: 'Mark done' })).toBeVisible()
})

test('edit and delete an activity', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Route planning licences')
  await page.goto(`/deals/${deal.id}`)
  const timeline = page.getByRole('region', { name: 'Timeline' })
  const entry = timeline.getByTestId('timeline-entry').filter({ hasText: 'Negotiating the term length.' })
  await entry.getByRole('button', { name: /^Edit activity/ }).click()
  const form = dialog(page, 'Edit activity')
  await form.getByLabel('Description').fill('Negotiating the term length. They agreed to two years.')
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Activity saved')
  await page.reload()
  const edited = timeline.getByTestId('timeline-entry').filter({ hasText: 'They agreed to two years.' })
  await expect(edited).toBeVisible()

  await edited.getByRole('button', { name: /^Delete activity/ }).click()
  await dialog(page, 'Delete this activity?').getByRole('button', { name: 'Delete' }).click()
  await expectToast(page, 'Activity deleted')
  await page.reload()
  await expect(timeline.getByText('They agreed to two years.')).toHaveCount(0)
})

test('a stage change shows in the deal’s and the contact’s timelines and in Recent activity, with no Edit or Delete', async ({
  page,
  request,
}) => {
  const deal = await findByName(request, 'deals', 'Document vault licences')
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Proposal' }).click()
  await expectToast(page, 'Moved to Proposal')

  const entry = page.getByRole('region', { name: 'Timeline' }).getByTestId('timeline-entry').first()
  await expect(entry).toContainText('Moved from Qualified to Proposal')
  await expect(entry.getByRole('button')).toHaveCount(0)

  await page.getByRole('region', { name: 'Details' }).getByRole('link', { name: 'Grace Liu' }).click()
  const contactEntry = page.getByRole('region', { name: 'Timeline' }).getByTestId('timeline-entry').first()
  await expect(contactEntry).toContainText('Moved from Qualified to Proposal')
  await expect(contactEntry.getByRole('link', { name: 'Document vault licences' })).toBeVisible()
  await expect(contactEntry.getByRole('button')).toHaveCount(0)

  await openSection(page, 'Dashboard')
  const recent = page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').first()
  await expect(recent).toContainText('Moved from Qualified to Proposal')
  await expect(recent).toContainText('Document vault licences')
  await expect(recent).toContainText('Just now')
})

test('a note logged on a deal shows Maya Ito on its timeline entry', async ({ page, request }) => {
  const deal = await findByName(request, 'deals', 'Compliance module')
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Log activity' }).click()
  const form = dialog(page, 'Log activity')
  await form.getByLabel('Description').fill('Sent the compliance checklist.')
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Activity logged')
  const entry = page
    .getByRole('region', { name: 'Timeline' })
    .getByTestId('timeline-entry')
    .filter({ hasText: 'Sent the compliance checklist.' })
  await expect(entry).toContainText('by Maya Ito')
})

test('a drag to Won shows who moved the deal, on its timeline and its page', async ({ page, request }) => {
  await page.goto('/pipeline')
  const route = card(page, 'Route planning licences', 'Meridian Logistics')
  await dragCard(page, route, card(page, 'Mobile banking licences', 'Tidewater Credit Union'), 'top')
  await expectToast(page, 'Marked as won. Dana Whitfield is now a customer.')

  const deal = await findByName(request, 'deals', 'Route planning licences')
  await page.goto(`/deals/${deal.id}`)
  const move = page
    .getByRole('region', { name: 'Timeline' })
    .getByTestId('timeline-entry')
    .filter({ hasText: /to Won$/ })
  await expect(move).toContainText('by Maya Ito')
  await expect(page.getByTestId('added-by')).toContainText('Last changed by Maya Ito')
})
