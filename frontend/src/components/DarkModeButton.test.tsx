import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DarkModeButton } from './DarkModeButton'

const html = document.documentElement
const button = () => screen.getByRole('button', { name: 'Dark mode' })

afterEach(() => {
  vi.restoreAllMocks()
})

describe('DarkModeButton', () => {
  it('is a button named Dark mode, not pressed while light mode is on', () => {
    render(<DarkModeButton />)
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(html).not.toHaveAttribute('data-theme')
  })

  it('turns dark mode on: pressed, the page in dark mode, and the choice stored', async () => {
    render(<DarkModeButton />)
    await userEvent.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(html.style.colorScheme).toBe('dark')
    expect(localStorage.getItem('accountable-theme')).toBe('dark')
  })

  it('turns dark mode off again with a second click', async () => {
    render(<DarkModeButton />)
    await userEvent.click(button())
    await userEvent.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(html).not.toHaveAttribute('data-theme')
    expect(html.style.colorScheme).toBe('light')
    expect(localStorage.getItem('accountable-theme')).toBe('light')
  })

  it('starts pressed when the page opened in dark mode', () => {
    html.dataset.theme = 'dark'
    render(<DarkModeButton />)
    expect(button()).toHaveAttribute('aria-pressed', 'true')
  })

  it('still switches the mode when local storage throws, without an error', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The browser refused local storage.', 'SecurityError')
    })
    const consoleError = vi.spyOn(console, 'error')
    render(<DarkModeButton />)
    await userEvent.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(consoleError).not.toHaveBeenCalled()
  })
})
