import { expect, test } from './fixtures'
import {
  apiGet,
  bandFigure,
  card,
  column,
  columnCards,
  dialog,
  dragCard,
  expectToast,
  fillForm,
  findByName,
  formatDay,
  money,
  openSection,
  row,
  search,
  today,
} from './helpers'

type Deal = {
  id: number
  name: string
  stage: string
  probability: number
  close_date: string
  organization_id: number
  contact_id: number
}

test.beforeEach(async ({ page }) => {
  await page.goto('/pipeline')
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await expect(card(page, 'Patient portal licences', 'Harbor Point Health')).toBeVisible()
})

test('dragging New to Qualified changes the figures before the backend answers, and the deal is Qualified at 20%', async ({
  page,
}) => {
  const newTotal = await money(column(page, 'new').getByTestId('column-total'))
  const qualifiedTotal = await money(column(page, 'qualified').getByTestId('column-total'))
  const expected = await bandFigure(page, 'Expected revenue')
  const openPipeline = await bandFigure(page, 'Open pipeline')

  // Hold the backend's answer until the figures have been checked.
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/deals/*/move', async (route) => {
    await held
    await route.continue()
  })

  const portal = card(page, 'Patient portal licences', 'Harbor Point Health')
  await dragCard(page, portal, card(page, 'Platform subscription, 3 years', 'Meridian Logistics'), 'top')

  await expect(
    column(page, 'qualified').getByRole('button', { name: 'Patient portal licences, Harbor Point Health' }),
  ).toBeVisible()
  await expect.poll(() => money(column(page, 'new').getByTestId('column-total'))).toBe(newTotal - 42_000)
  expect(await money(column(page, 'qualified').getByTestId('column-total'))).toBe(qualifiedTotal + 42_000)
  expect(await bandFigure(page, 'Expected revenue')).toBe(expected - 42_000 * 0.05 + 42_000 * 0.2)
  expect(await bandFigure(page, 'Open pipeline')).toBe(openPipeline)

  const answered = page.waitForResponse('**/api/deals/*/move')
  release()
  expect((await answered).status()).toBe(200)
  await page.unroute('**/api/deals/*/move')

  // The backend's figures after a refresh agree with the instant ones.
  await page.reload()
  await expect(
    column(page, 'qualified').getByRole('button', { name: 'Patient portal licences, Harbor Point Health' }),
  ).toBeVisible()
  expect(await bandFigure(page, 'Expected revenue')).toBe(expected - 42_000 * 0.05 + 42_000 * 0.2)
  expect(await money(column(page, 'new').getByTestId('column-total'))).toBe(newTotal - 42_000)

  await openSection(page, 'Deals')
  const deal = row(page, 'Patient portal licences')
  await expect(deal).toContainText('Qualified')
  await expect(deal).toContainText('20%')
})

test('a card dragged higher in its own column stays there after a refresh', async ({ page }) => {
  const before = await columnCards(page, 'new')
  expect(before[2]).toBe('Campus licence, 2 years, Larkspur Learning')
  await dragCard(
    page,
    card(page, 'Campus licence, 2 years', 'Larkspur Learning'),
    card(page, 'Patient portal licences', 'Harbor Point Health'),
    'top',
  )
  const expected = [before[2], before[0], before[1], ...before.slice(3)]
  await expect.poll(() => columnCards(page, 'new')).toEqual(expected)

  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect.poll(() => columnCards(page, 'new')).toEqual(expected)
})

test('a card dropped below the last card goes to the bottom of the column', async ({ page }) => {
  const before = await columnCards(page, 'proposal')
  const last = before[before.length - 1]!
  const lastCard = column(page, 'proposal').getByRole('button', { name: last, exact: true })
  await lastCard.scrollIntoViewIfNeeded()
  await dragCard(page, card(page, 'Fleet analytics add-on', 'Cobalt Freight'), lastCard, 'bottom')
  await expect
    .poll(async () => (await columnCards(page, 'proposal')).at(-1))
    .toBe('Fleet analytics add-on, Cobalt Freight')
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect
    .poll(async () => (await columnCards(page, 'proposal')).at(-1))
    .toBe('Fleet analytics add-on, Cobalt Freight')
})

test('dragging to Won names the new customer, closes the deal today and makes the contact a customer', async ({
  page,
  request,
}) => {
  const route = card(page, 'Route planning licences', 'Meridian Logistics')
  await dragCard(page, route, card(page, 'Mobile banking licences', 'Tidewater Credit Union'), 'top')
  await expectToast(page, 'Marked as won. Dana Whitfield is now a customer.')
  await expect(
    column(page, 'won').getByRole('button', { name: 'Route planning licences, Meridian Logistics' }),
  ).toBeVisible()

  const deal = await findByName(request, 'deals', 'Route planning licences')
  await expect.poll(async () => (await apiGet<Deal>(request, `/deals/${deal.id}`)).close_date).toBe(today())
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByTestId('band')).toContainText(formatDay(today()))
  await expect(page.getByTestId('band')).toContainText('100%')
  await page.getByRole('region', { name: 'Details' }).getByRole('link', { name: 'Dana Whitfield' }).click()
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('Customer')
})

test('when the move is refused, the card goes back and a message says why', async ({ page, expectedConsoleErrors }) => {
  expectedConsoleErrors.push(/Failed to load resource: the server responded with a status of 409/)
  await page.route('**/api/deals/*/move', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ detail: 'That move was refused.', fields: {} }),
    }),
  )
  const before = await columnCards(page, 'new')
  await dragCard(
    page,
    card(page, 'Data migration', 'Fernhill Manufacturing'),
    column(page, 'negotiation').getByTestId('deal-card').first(),
    'top',
  )
  await expectToast(page, 'The card went back where it was. That move was refused.')
  await expect.poll(() => columnCards(page, 'new')).toEqual(before)
  await expect(
    column(page, 'negotiation').getByRole('button', { name: 'Data migration, Fernhill Manufacturing' }),
  ).toHaveCount(0)
})

test('a card moves with the keyboard', async ({ page, request }) => {
  const fleet = card(page, 'Fleet analytics add-on', 'Cobalt Freight')
  await fleet.focus()
  await page.keyboard.press('Space')
  await page.waitForTimeout(150)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(250)
  await page.keyboard.press('Space')
  await expect(
    column(page, 'qualified').getByRole('button', { name: 'Fleet analytics add-on, Cobalt Freight' }),
  ).toBeVisible()

  const deal = await findByName(request, 'deals', 'Fleet analytics add-on')
  await expect.poll(async () => (await apiGet<Deal>(request, `/deals/${deal.id}`)).stage).toBe('qualified')

  // Escape cancels a pick-up.
  const moved = card(page, 'Fleet analytics add-on', 'Cobalt Freight')
  await moved.focus()
  await page.keyboard.press('Space')
  await page.waitForTimeout(150)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(250)
  await page.keyboard.press('Escape')
  await expect(
    column(page, 'qualified').getByRole('button', { name: 'Fleet analytics add-on, Cobalt Freight' }),
  ).toBeVisible()
})

test('Enter or a click on a card opens the deal', async ({ page }) => {
  await card(page, 'Store rollout, 40 sites', 'Bluestem Retail').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Store rollout, 40 sites' })).toBeVisible()
  await page.goBack()
  await card(page, 'Data migration', 'Fernhill Manufacturing').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Data migration' })).toBeVisible()
})

test('"Add deal" in Proposal starts at Proposal, at the top of the column', async ({ page }) => {
  await column(page, 'proposal').getByRole('button', { name: 'Add deal in Proposal' }).click()
  const form = dialog(page, 'Add deal')
  await expect(form.getByLabel('Stage')).toHaveValue('proposal')
  await expect(form.getByLabel('Probability (%)')).toHaveValue('50')
  await fillForm(form, {
    Name: 'Kitchen analytics',
    Organization: 'Kestrel Foods',
    'Main contact': 'Rachel Moore',
    'Value (USD)': '27000',
  })
  await form.getByRole('button', { name: 'Save' }).click()
  await expectToast(page, 'Deal saved')
  await expect.poll(async () => (await columnCards(page, 'proposal'))[0]).toBe('Kitchen analytics, Kestrel Foods')
})

test('late cards show Late', async ({ page, request }) => {
  const late = (await apiGet<{ name: string; is_late: boolean }[]>(request, '/deals')).filter((d) => d.is_late)
  expect(late).toHaveLength(4)
  await expect(page.getByTestId('board').getByText('Late', { exact: true })).toHaveCount(4)
  await expect(card(page, 'Onboarding and training', 'Saltmarsh Media')).toContainText('Late')
  expect(await bandFigure(page, 'Late')).toBe(4)
})

test('a deal won 45 days ago is not on the board but is in the Deals table', async ({ page, request }) => {
  const contact = await findByName(request, 'contacts', 'Martin Shaw')
  const contactDetail = await apiGet<{ organization_id: number }>(request, `/contacts/${contact.id}`)
  const date = new Date()
  date.setDate(date.getDate() - 45)
  const pad = (n: number) => String(n).padStart(2, '0')
  const response = await request.post('/api/deals', {
    data: {
      name: 'Claims portal pilot',
      organization_id: contactDetail.organization_id,
      contact_id: contact.id,
      stage: 'won',
      value_usd: 15000,
      close_date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    },
  })
  expect(response.status()).toBe(201)

  await page.reload()
  await expect(card(page, 'Mobile banking licences', 'Tidewater Credit Union')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Claims portal pilot, Silverbirch Insurance' })).toHaveCount(0)
  await openSection(page, 'Deals')
  await search(page, 'Claims portal')
  await expect(row(page, 'Claims portal pilot')).toContainText('Won')
})
