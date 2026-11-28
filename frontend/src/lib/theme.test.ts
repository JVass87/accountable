import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, currentTheme, storedTheme, storeTheme } from './theme'

const html = document.documentElement
const refuse = () => {
  throw new DOMException('The browser refused local storage.', 'SecurityError')
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('storedTheme', () => {
  it('reads a stored dark choice as dark, and a stored light choice as light', () => {
    localStorage.setItem('accountable-theme', 'dark')
    expect(storedTheme()).toBe('dark')
    localStorage.setItem('accountable-theme', 'light')
    expect(storedTheme()).toBe('light')
  })

  it('reads light when nothing is stored', () => {
    expect(storedTheme()).toBe('light')
  })

  it('reads light when the stored value is unknown', () => {
    localStorage.setItem('accountable-theme', 'sepia')
    expect(storedTheme()).toBe('light')
  })

  it('reads light when local storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    expect(storedTheme()).toBe('light')
  })
})

describe('storeTheme', () => {
  it('stores the choice under accountable-theme', () => {
    storeTheme('dark')
    expect(localStorage.getItem('accountable-theme')).toBe('dark')
    storeTheme('light')
    expect(localStorage.getItem('accountable-theme')).toBe('light')
  })

  it('doesn’t throw when local storage refuses to store it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    expect(() => storeTheme('dark')).not.toThrow()
  })
})

describe('applyTheme', () => {
  it('sets data-theme and color-scheme on <html> for dark mode, and puts both back for light mode', () => {
    applyTheme('dark')
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(html.style.colorScheme).toBe('dark')

    applyTheme('light')
    expect(html).not.toHaveAttribute('data-theme')
    expect(html.style.colorScheme).toBe('light')
  })
})

describe('currentTheme', () => {
  it('says which mode the page is in', () => {
    expect(currentTheme()).toBe('light')
    applyTheme('dark')
    expect(currentTheme()).toBe('dark')
    applyTheme('light')
    expect(currentTheme()).toBe('light')
  })
})
