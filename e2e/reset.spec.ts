import { execSync, spawnSync } from 'node:child_process'
import { expect, test } from './fixtures'
import { apiGet, findByName, openSection, row, search } from './helpers'

// The reset command in test mode, against the tests' own database (spec section 2, decision 12).
const TEST_MODE = { ...process.env, ACCOUNTABLE_TESTING: '1', ACCOUNTABLE_DB: 'data/e2e.db' }

test('npm run seed -- --yes brings back the sample data', async ({ page, request }) => {
  // Change some records.
  const cobalt = await findByName(request, 'organizations', 'Cobalt Freight')
  expect((await request.delete(`/api/organizations/${cobalt.id}`)).status()).toBe(204)
  const larkspur = await findByName(request, 'organizations', 'Larkspur Learning')
  expect((await request.patch(`/api/organizations/${larkspur.id}`, { data: { name: 'Renamed Learning' } })).ok()).toBe(
    true,
  )

  await page.goto('/organizations')
  await expect(row(page, 'Renamed Learning')).toBeVisible()
  await expect(row(page, 'Cobalt Freight')).toHaveCount(0)

  // The reset command, against the tests' own database, while the app runs.
  const output = execSync('npm run seed -- --yes', { cwd: process.cwd(), env: TEST_MODE, encoding: 'utf-8' })
  expect(output).toContain('The sample data is loaded.')

  await page.reload()
  await expect(row(page, 'Cobalt Freight')).toBeVisible()
  await expect(row(page, 'Larkspur Learning')).toBeVisible()
  await search(page, 'Renamed')
  await expect(page.getByText('No organizations match "Renamed".')).toBeVisible()
  const deals = await apiGet<unknown[]>(request, '/deals')
  expect(deals).toHaveLength(48)
  await openSection(page, 'Pipeline')
})

test('in test mode, npm run seed asks first, naming the test file', async ({ request }) => {
  const reset = spawnSync('npm run seed', { cwd: process.cwd(), env: TEST_MODE, input: 'no\n', shell: true })
  const output = reset.stdout.toString()
  expect(output).toContain('This replaces the test data in data/e2e.db with the sample data. Type yes to continue:')
  expect(output).toContain('Cancelled. Nothing was changed.')
  expect(await apiGet<unknown[]>(request, '/deals')).toHaveLength(48)
})

test('outside test mode, npm run seed refuses, so it never replaces the team’s data', async () => {
  const outside = { ...process.env }
  delete outside.ACCOUNTABLE_TESTING
  const reset = spawnSync('npm run seed -- --yes', { cwd: process.cwd(), env: outside, shell: true })
  expect(reset.status).not.toBe(0)
  expect(reset.stdout.toString()).toContain('npm run seed resets only the test data, with ACCOUNTABLE_TESTING=1.')
})
