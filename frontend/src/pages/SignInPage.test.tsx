import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Config } from '../api/types'
import { user } from '../test-utils'
import { renderApp, reply } from './pages-test-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
})

const SUPABASE: Config = {
  sign_in: 'supabase',
  supabase_url: 'https://project.supabase.example',
  supabase_publishable_key: 'sb_publishable_key',
  time_zone: 'Europe/Paris',
}
const SUPABASE_SIGN_IN = 'POST https://project.supabase.example/auth/v1/token?grant_type=password'
const tokens = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }

const form = () => within(screen.getByRole('form', { name: 'Sign in' }))
const field = (label: string) => form().getByLabelText(label)
const signInButton = () => form().getByRole('button', { name: /^Sign(ing)? in$/ })

async function signIn(email: string, password: string) {
  if (email) await user().type(field('Email'), email)
  if (password) await user().type(field('Password'), password)
  await user().click(signInButton())
}

describe('SignInPage', () => {
  it('has the band with only the logo, the two fields and the help line', () => {
    renderApp('/', { signedIn: false })
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText('Use the email your team added you with')).toBeInTheDocument()
    expect(within(screen.getByTestId('band')).queryByRole('navigation')).not.toBeInTheDocument()
    expect(field('Email')).toHaveAttribute('autocomplete', 'username')
    expect(field('Password')).toHaveAttribute('type', 'password')
    expect(field('Password')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByText('No account, or forgot your password? Ask whoever looks after Accountable.')).toBeVisible()
  })

  it('asks for both fields before sending anything', async () => {
    const { sent } = renderApp('/', { signedIn: false })
    await signIn('', '')
    expect(await screen.findByText('Enter your email.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(sent.filter((request) => request.method === 'POST')).toEqual([])
  })

  it('asks for an email address that looks like one', async () => {
    renderApp('/', { signedIn: false })
    await signIn('dana', 'secret')
    expect(await screen.findByText('Enter an email address like dana@example.com.')).toBeInTheDocument()
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('in test mode, posts to the backend instead of Supabase', async () => {
    const { sent } = renderApp('/', {
      signedIn: false,
      routes: { 'POST /api/testing/sign-in': { access_token: 'token-for-maya', expires_in: 86_400 } },
    })
    await signIn('maya.ito@example.com', 'teammate')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(sent.map((request) => `${request.method} ${request.path}`)).toContain('POST /api/testing/sign-in')
    expect(sent.some((request) => request.path.includes('supabase'))).toBe(false)
  })

  it('signs in with Supabase, and says “Signing in” while it waits', async () => {
    let answer!: (response: Response) => void
    const { sent } = renderApp('/', {
      signedIn: false,
      config: SUPABASE,
      routes: { [SUPABASE_SIGN_IN]: () => new Promise<Response>((resolve) => (answer = resolve)) },
    })
    await signIn('maya.ito@example.com', 'secret')
    expect(signInButton()).toHaveTextContent('Signing in')
    expect(signInButton()).toBeDisabled()
    answer(reply(200, tokens))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(sent.find((request) => request.path.includes('supabase'))?.body).toEqual({
      email: 'maya.ito@example.com',
      password: 'secret',
    })
  })

  it('says when the email and password don’t match, above the button', async () => {
    renderApp('/', {
      signedIn: false,
      config: SUPABASE,
      routes: { [SUPABASE_SIGN_IN]: () => reply(400, { error: 'invalid_grant' }) },
    })
    await signIn('maya.ito@example.com', 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent("That email and password don't match.")
    expect(signInButton()).toHaveTextContent('Sign in')
    expect(signInButton()).toBeEnabled()
  })
})
