import { type APIRequestContext, expect, type Locator, type Page } from '@playwright/test'

/** Test mode's password for the made-up teammates (decision 12). It's TEST_PASSWORD in backend/accountable/auth.py. */
export const TEST_PASSWORD = 'teammate'

/** The sample data's made-up teammates (decision 11), whom test mode lets the tests sign in as. */
export const TEAMMATES = {
  maya: 'maya.ito@example.com',
  jordan: 'jordan.hayes@example.com',
  leo: 'leo.martins@example.com',
} as const

/** Signs in through the sign-in screen, as a person would. */
export async function signIn(page: Page, email: string = TEAMMATES.maya, password: string = TEST_PASSWORD) {
  const form = page.getByRole('form', { name: 'Sign in' })
  await form.getByLabel('Email').fill(email)
  await form.getByLabel('Password').fill(password)
  await form.getByRole('button', { name: 'Sign in' }).click()
}

/** Opens a section from the navigation in the band. */
export async function openSection(page: Page, name: 'Dashboard' | 'Organizations' | 'Contacts' | 'Deals' | 'Pipeline') {
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

export function dialog(page: Page, name: string | RegExp): Locator {
  return page.getByRole('dialog', { name })
}

/** Fills a form's fields by their labels: text boxes are typed into, selects are chosen by option label. */
export async function fillForm(form: Locator, fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    const field = form.getByLabel(label, { exact: true })
    const tag = await field.evaluate((el) => el.tagName)
    if (tag === 'SELECT') await field.selectOption({ label: value })
    else await field.fill(value)
  }
}

/** The page's main button in the band, such as "Add deal" on the Deals page (not the one in the navigation). */
export function mainButton(page: Page, name: string): Locator {
  return page.getByTestId('band').getByRole('button', { name }).last()
}

/** The table's rows, without its heading row. */
export function tableRows(page: Page): Locator {
  return page
    .getByRole('table')
    .getByRole('row')
    .filter({ has: page.getByRole('cell') })
}

/** The text of one column, by its position, in every row. */
export async function columnTexts(page: Page, index: number): Promise<string[]> {
  return tableRows(page).evaluateAll(
    (rows, i) => rows.map((row) => (row.querySelectorAll('td')[i]?.textContent ?? '').trim()),
    index,
  )
}

export function row(page: Page, name: string): Locator {
  return tableRows(page).filter({ has: page.getByRole('link', { name, exact: true }) })
}

export async function search(page: Page, text: string) {
  await page.getByRole('searchbox').fill(text)
}

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: text }).first()).toBeVisible()
}

type Record = { id: number; name: string }

export async function apiGet<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`/api${path}`)
  expect(response.ok(), `GET ${path}`).toBe(true)
  return (await response.json()) as T
}

export async function findByName(
  request: APIRequestContext,
  kind: 'organizations' | 'contacts' | 'deals',
  name: string,
): Promise<Record> {
  const records = await apiGet<Record[]>(request, `/${kind}`)
  const found = records.find((r) => r.name === name)
  expect(found, `${kind} called ${name}`).toBeTruthy()
  return found!
}

/** Today for the team, as `YYYY-MM-DD`. */
export function today(): string {
  // The team's day (decision 14): test mode runs in Paris, whatever this computer's zone.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
}

/** `Nov 27, 2026` for a `YYYY-MM-DD` day. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** A pipeline card by its deal's name and organization. */
export function card(page: Page, name: string, organization: string): Locator {
  return page.getByRole('button', { name: `${name}, ${organization}`, exact: true })
}

export function column(page: Page, stage: string): Locator {
  return page.getByTestId(`column-${stage}`)
}

/** Card names in a pipeline column, top to bottom. */
export async function columnCards(page: Page, stage: string): Promise<string[]> {
  return column(page, stage)
    .getByTestId('deal-card')
    .evaluateAll((cards) => cards.map((c) => c.querySelector('[aria-label]')?.getAttribute('aria-label') ?? ''))
}

/** A figure in the pipeline's band, such as "Expected revenue", as a number. */
export async function bandFigure(page: Page, label: string): Promise<number> {
  const text = await page
    .getByTestId('board-figures')
    .locator('div')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator('dd')
    .first()
    .textContent()
  return Number((text ?? '').replace(/[$,]/g, ''))
}

export async function money(locator: Locator): Promise<number> {
  return Number(((await locator.textContent()) ?? '').replace(/[^0-9.]/g, ''))
}

/**
 * Drags a card with the mouse in small steps (dnd-kit ignores a single jump), and drops
 * it on the upper or lower part of `target`.
 */
export async function dragCard(
  page: Page,
  from: Locator,
  target: Locator,
  where: 'top' | 'middle' | 'bottom' = 'middle',
) {
  await from.scrollIntoViewIfNeeded()
  const start = (await from.boundingBox())!
  const x = start.x + start.width / 2
  const y = start.y + start.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 8, y + 8, { steps: 4 })
  const end = (await target.boundingBox())!
  const tx = end.x + end.width / 2
  const ty = where === 'top' ? end.y + 6 : where === 'bottom' ? end.y + end.height - 6 : end.y + end.height / 2
  await page.mouse.move(tx, ty, { steps: 20 })
  await page.mouse.move(tx, ty + 1, { steps: 3 })
  await page.mouse.up()
}
