import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { unreachableMessage } from '../api/client'
import { offline, renderApp, reply } from '../pages/pages-test-helpers'
import { organization } from '../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
})

const larkspur = organization(1, 'Larkspur Learning')

describe('ConnectionBanner', () => {
  it('says so when the server can’t be reached', async () => {
    renderApp('/organizations', { routes: { 'GET /api/organizations': offline, 'GET /api/health': offline } })
    expect(await screen.findByRole('alert')).toHaveTextContent(unreachableMessage(true))
  })

  it('says so in the words for the web in the built app', async () => {
    vi.stubEnv('DEV', false)
    renderApp('/organizations', { routes: { 'GET /api/organizations': offline, 'GET /api/health': offline } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Accountable can't reach its server. Check your internet connection.",
    )
    vi.unstubAllEnvs()
  })

  it('stays away while the server answers, even with an error', async () => {
    renderApp('/organizations', {
      routes: { 'GET /api/organizations': () => reply(400, { detail: 'Something is off.', fields: {} }) },
    })
    expect(await screen.findByText('No organizations yet. Add the first one.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('goes away, and everything is fetched again, once the server answers', async () => {
    let calls = 0
    const { sent } = renderApp('/organizations', {
      routes: {
        // Down for the first request only, as when the backend restarts.
        'GET /api/organizations': () => (calls++ === 0 ? offline() : reply(200, [larkspur])),
        'GET /api/health': { status: 'ok' },
      },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(unreachableMessage(true))
    expect(await screen.findByRole('link', { name: 'Larkspur Learning' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const paths = sent.map((request) => request.path)
    expect(paths.filter((path) => path === '/api/organizations')).toHaveLength(2)
    expect(paths.indexOf('/api/health')).toBeLessThan(paths.lastIndexOf('/api/organizations'))
  })
})
