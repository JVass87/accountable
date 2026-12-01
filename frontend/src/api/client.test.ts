import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveSession } from '../auth/session'
import { ApiError, api, errorMessage, isUnreachable, onSessionEnded, unreachableMessage } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
})

/** Answers every request with one response, and keeps what was sent. */
function answer(status: number, body?: string | object) {
  const text = typeof body === 'object' ? JSON.stringify(body) : body
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(text ?? null, { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** The error a request fails with. */
async function failureOf(request: Promise<unknown>): Promise<ApiError> {
  const error = await request.then(
    () => null,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

describe('api', () => {
  it('reads JSON from the backend under /api', async () => {
    const fetchMock = answer(200, [{ id: 1, name: 'Meridian Logistics' }])
    await expect(api.get('/organizations')).resolves.toEqual([{ id: 1, name: 'Meridian Logistics' }])
    const [path, init] = fetchMock.mock.calls[0]!
    expect(path).toBe('/api/organizations')
    expect(init).toMatchObject({ method: 'GET', body: undefined })
  })

  it('sends a body as JSON', async () => {
    const fetchMock = answer(200, { id: 4 })
    await api.patch('/deals/4', { stage: 'won' })
    const [path, init] = fetchMock.mock.calls[0]!
    expect(path).toBe('/api/deals/4')
    expect(init).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ stage: 'won' }),
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('sends an empty object when a post has no body', async () => {
    const fetchMock = answer(200, { ok: true })
    await api.post('/testing/reset')
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: '{}' })
  })

  it('gives nothing back for a delete that has no content', async () => {
    const fetchMock = answer(204)
    await expect(api.delete('/activities/9')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'DELETE' })
  })

  it('gives null back for a success whose body is not JSON', async () => {
    answer(200, 'ok')
    await expect(api.get('/health')).resolves.toBeNull()
  })

  it('carries a refusal’s message for each field', async () => {
    answer(422, { detail: 'Check the highlighted fields.', fields: { name: 'Enter a name.' } })
    const error = await failureOf(api.post('/organizations', { name: '' }))
    expect(error.status).toBe(422)
    expect(error.fields).toEqual({ name: 'Enter a name.' })
    expect(errorMessage(error)).toBe('Check the highlighted fields.')
    expect(isUnreachable(error)).toBe(false)
  })

  it('carries the deals that block a change', async () => {
    const deals = [{ id: 7, name: 'Platform subscription, 3 years' }]
    answer(409, { detail: 'Dana Whitfield is the main contact on 1 deal.', fields: {}, deals })
    const error = await failureOf(api.patch('/contacts/3', { organization_id: 2 }))
    expect(error.status).toBe(409)
    expect(error.deals).toEqual(deals)
  })

  it('says when a record is missing, with no fields or deals', async () => {
    answer(404, { detail: "That deal doesn't exist any more." })
    const error = await failureOf(api.get('/deals/99'))
    expect(error.status).toBe(404)
    expect(errorMessage(error)).toBe("That deal doesn't exist any more.")
    expect(error.fields).toEqual({})
    expect(error.deals).toEqual([])
  })

  it('says the server is unreachable when the proxy answers without the backend', async () => {
    answer(502, 'Bad gateway')
    const error = await failureOf(api.get('/dashboard'))
    expect(isUnreachable(error)).toBe(true)
    expect(errorMessage(error)).toBe(unreachableMessage())
  })

  it('says something went wrong for a refusal it cannot read', async () => {
    answer(400, 'Bad request')
    const error = await failureOf(api.get('/deals'))
    expect(error.status).toBe(400)
    expect(isUnreachable(error)).toBe(false)
    expect(errorMessage(error)).toBe('Something went wrong. Try again.')
  })

  it('says the server is unreachable when the request never gets an answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    const error = await failureOf(api.get('/contacts'))
    expect(error.status).toBe(0)
    expect(isUnreachable(error)).toBe(true)
    expect(errorMessage(error)).toBe(unreachableMessage())
  })
})

describe('errorMessage', () => {
  it('has a plain message for an error that is not from the API', () => {
    expect(errorMessage(new Error('boom'))).toBe('Something went wrong. Try again.')
    expect(isUnreachable(new Error('boom'))).toBe(false)
  })
})

describe('signed in', () => {
  const session = { access_token: 'token-for-maya', refresh_token: null, expires_at: 2_000_000_000 }

  it('sends the token with every request', async () => {
    saveSession(session)
    const fetchMock = answer(200, [])
    await api.get('/deals')
    await api.post('/activities', { kind: 'note' })
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ Authorization: 'Bearer token-for-maya' })
    }
    expect(fetchMock.mock.calls[1]![1]?.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it('ends the session when the API refuses it', async () => {
    saveSession(session)
    const ended = vi.fn()
    onSessionEnded(ended)
    answer(401, { detail: 'Sign in to continue.', fields: {} })
    const error = await failureOf(api.get('/deals'))
    expect(error.status).toBe(401)
    expect(errorMessage(error)).toBe('Sign in to continue.')
    expect(ended).toHaveBeenCalledOnce()
    onSessionEnded(() => {})
  })
})

describe('the connection message', () => {
  it('says to check the internet on the web, and npm run dev on this computer', () => {
    expect(unreachableMessage(false)).toBe("Accountable can't reach its server. Check your internet connection.")
    expect(unreachableMessage(true)).toBe(
      "Accountable can't reach its server. Check that npm run dev is still running.",
    )
  })
})
