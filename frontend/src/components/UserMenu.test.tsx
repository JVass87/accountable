import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Me } from '../api/types'
import { TestSession } from '../auth/test-session'
import { currentChoice } from '../lib/theme'
import { user } from '../test-utils'
import { UserMenu } from './UserMenu'

const dana: Me = { id: 'user-dana', email: 'dana@example.com', full_name: 'Dana Whitfield' }

function renderMenu(person: Me = dana, signOut = vi.fn(async () => {})) {
  render(
    <TestSession person={person} signOut={signOut}>
      <UserMenu />
    </TestSession>,
  )
  return signOut
}

const button = (name = 'Menu for Dana Whitfield') => screen.getByRole('button', { name })

async function openMenu(name?: string) {
  button(name).focus()
  await user().keyboard('{Enter}')
  return screen.getByRole('menu')
}

describe('UserMenu', () => {
  it('is a button named for the person, showing their initials', () => {
    renderMenu()
    expect(button()).toHaveTextContent('DW')
  })

  it('shows the email’s first letter, and is named by the email, for someone without a name', () => {
    renderMenu({ id: 'user-sam', email: 'sam@example.com', full_name: null })
    expect(button('Menu for sam@example.com')).toHaveTextContent('S')
  })

  it('opens with the person’s name and email, the theme and Sign out', async () => {
    renderMenu()
    const menu = await openMenu()
    expect(menu).toHaveTextContent('Dana Whitfield')
    expect(menu).toHaveTextContent('dana@example.com')
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('shows only the email for someone without a name', async () => {
    renderMenu({ id: 'user-sam', email: 'sam@example.com', full_name: null })
    const menu = await openMenu('Menu for sam@example.com')
    expect(menu).toHaveTextContent('sam@example.com')
    expect(within(menu).getAllByText('sam@example.com')).toHaveLength(1)
  })

  it('offers Light, Dark and System as one group, with the chosen one ticked', async () => {
    renderMenu()
    const menu = await openMenu()
    const theme = within(within(menu).getByRole('group', { name: 'Theme' }))
    const choices = theme.getAllByRole('menuitemradio')
    expect(choices.map((choice) => choice.textContent)).toEqual(['Light', 'Dark', 'System'])
    expect(theme.getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')

    await user().click(theme.getByRole('menuitemradio', { name: 'Dark' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(currentChoice()).toBe('dark')
    const reopened = within(await openMenu())
    expect(reopened.getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
    expect(reopened.getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'false')
  })

  it('closes on Escape and puts the focus back on the button', async () => {
    renderMenu()
    await openMenu()
    await user().keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button()).toHaveFocus()
  })

  it('signs out from "Sign out"', async () => {
    const signOut = renderMenu()
    const menu = await openMenu()
    await user().click(within(menu).getByRole('menuitem', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledOnce()
  })
})
