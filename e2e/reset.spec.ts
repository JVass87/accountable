import { execFileSync } from 'node:child_process'
import { expect, test } from './fixtures'
import { apiGet, findByName, openSection, row, search } from './helpers'

test('npm run seed -- --yes brings back the sample data', async ({ page, request }) => {
  // Change some records.
  const cobalt = await findByName(request, 'organizations', 'Cobalt Freight')
  expect((await request.delete(`/api/organizations/${cobalt.id}`)).status()).toBe(204)
  const larkspur = await findByName(request, 'organizations', 'Larkspur Learning')
  expect((await request.patch(`/api/organizations/${larkspur.id}`, { data: { name: 'Renamed Learning' } })).ok()).toBe(true)

  await page.goto('/organizations')
  await expect(row(page, 'Renamed Learning')).toBeVisible()
  await expect(row(page, 'Cobalt Freight')).toHaveCount(0)

  // The reset command, against the tests' own database, while the app runs.
  const output = execFileSync('npm', ['run', 'seed', '--', '--yes'], {
    cwd: process.cwd(),
    env: { ...process.env, ACCOUNTABLE_DB: 'data/e2e.db' },
    shell: process.platform === 'win32',
    encoding: 'utf-8',
  })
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
