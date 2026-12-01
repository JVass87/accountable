import { currentSession } from '../auth/session'
import type { Ref } from './types'

/**
 * What to say when the server can't be reached (spec 3.12): on the web, or from `npm run dev`,
 * whose Vite dev server is what runs it on this computer.
 */
export function unreachableMessage(fromDevServer: boolean = import.meta.env.DEV): string {
  return fromDevServer
    ? "Accountable can't reach its server. Check that npm run dev is still running."
    : "Accountable can't reach its server. Check your internet connection."
}

export const SIGN_IN_TO_CONTINUE = 'Sign in to continue.'

let sessionEnded = () => {}

/** What to do when the API refuses the session: SessionProvider shows the sign-in screen (spec 4.9). */
export function onSessionEnded(handler: () => void): void {
  sessionEnded = handler
}

/** An error from the API, with the plain message to show and one message per field. */
export class ApiError extends Error {
  readonly status: number
  readonly detail: string
  readonly fields: Record<string, string>
  readonly deals: Ref[]
  /** True when the server couldn't be reached at all. */
  readonly unreachable: boolean

  constructor(
    status: number,
    detail: string,
    fields: Record<string, string> = {},
    deals: Ref[] = [],
    unreachable = false,
  ) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.fields = fields
    this.deals = deals
    this.unreachable = unreachable
  }
}

export function isUnreachable(error: unknown): boolean {
  return error instanceof ApiError && error.unreachable
}

/** The message to show for any error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.detail
  return 'Something went wrong. Try again.'
}

type ErrorBody = { detail?: unknown; fields?: unknown; deals?: unknown }

/** The signed-in person's token, which every request carries, and the body's type when there is one. */
function headersFor(body: unknown): Record<string, string> | undefined {
  const token = currentSession()?.access_token
  const headers: Record<string, string> = {
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
  return Object.keys(headers).length > 0 ? headers : undefined
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: headersFor(body),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, unreachableMessage(), {}, [], true)
  }

  if (response.status === 401) {
    sessionEnded()
    throw new ApiError(401, SIGN_IN_TO_CONTINUE)
  }
  if (response.status === 204) return undefined as T
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    const error = (data ?? {}) as ErrorBody
    if (typeof error.detail !== 'string') {
      // No answer from the backend itself: Vite's proxy couldn't reach it.
      if (response.status >= 500) throw new ApiError(response.status, unreachableMessage(), {}, [], true)
      throw new ApiError(response.status, 'Something went wrong. Try again.')
    }
    throw new ApiError(
      response.status,
      error.detail,
      (error.fields as Record<string, string>) ?? {},
      Array.isArray(error.deals) ? (error.deals as Ref[]) : [],
    )
  }
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
}
