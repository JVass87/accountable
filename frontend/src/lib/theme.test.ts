import { afterEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../../index.html?raw'
import { applyMode, chooseTheme, currentChoice, deviceMode, resolveTheme, storeChoice, THEME_KEY } from './theme'

const html = document.documentElement
const refuse = () => {
  throw new DOMException('The browser refused local storage.', 'SecurityError')
}

/** A device set to light or dark, which can change while the page is open. */
function device(initial: 'light' | 'dark') {
  let dark = initial === 'dark'
  const listeners: (() => void)[] = []
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      get matches() {
        return dark
      },
      addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
    })),
  )
  return {
    switchTo(mode: 'light' | 'dark') {
      dark = mode === 'dark'
      listeners.forEach((listener) => listener())
    },
  }
}

/** Runs the script in index.html that sets the theme before the first paint, as the browser does. */
function runIndexHtmlScript() {
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)![1]!
  new Function(script)()
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the three choices', () => {
  it('are kept under accountable-theme', () => {
    for (const choice of ['dark', 'system', 'light'] as const) {
      chooseTheme(choice)
      expect(localStorage.getItem(THEME_KEY)).toBe(choice)
      expect(currentChoice()).toBe(choice)
    }
  })

  it('draw the page light, dark, or as the device is set', () => {
    device('dark')
    expect(resolveTheme('light')).toBe('light')
    expect(resolveTheme('dark')).toBe('dark')
    expect(resolveTheme('system')).toBe('dark')
    expect(resolveTheme('system', 'light')).toBe('light')
    expect(deviceMode()).toBe('dark')
  })

  it('change the whole page at once', () => {
    device('light')
    chooseTheme('dark')
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(html.style.colorScheme).toBe('dark')
    chooseTheme('system')
    expect(html).not.toHaveAttribute('data-theme')
    expect(html.style.colorScheme).toBe('light')
  })

  it('read light where the browser can’t say how the device is set', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(deviceMode()).toBe('light')
  })
})

describe('applyMode', () => {
  it('sets data-theme and color-scheme on <html> for dark mode, and puts both back for light mode', () => {
    applyMode('dark')
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(html.style.colorScheme).toBe('dark')
    applyMode('light')
    expect(html).not.toHaveAttribute('data-theme')
    expect(html.style.colorScheme).toBe('light')
  })
})

describe('when the browser won’t keep the choice', () => {
  it('still changes the theme, until the page closes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    expect(() => chooseTheme('dark')).not.toThrow()
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(currentChoice()).toBe('dark')
    expect(() => storeChoice('light')).not.toThrow()
  })
})

describe('the script in index.html', () => {
  it('opens in light mode when nothing is kept, whatever the device', () => {
    device('dark')
    runIndexHtmlScript()
    expect(currentChoice()).toBe('light')
    expect(html).not.toHaveAttribute('data-theme')
  })

  it('opens in the kept choice, with System as the device is set', () => {
    device('dark')
    localStorage.setItem(THEME_KEY, 'system')
    runIndexHtmlScript()
    expect(currentChoice()).toBe('system')
    expect(html).toHaveAttribute('data-theme', 'dark')
    expect(html.style.colorScheme).toBe('dark')
  })

  it('follows the device both ways while the choice is System, and not once another is chosen', () => {
    const settings = device('light')
    localStorage.setItem(THEME_KEY, 'system')
    runIndexHtmlScript()
    expect(html).not.toHaveAttribute('data-theme')
    settings.switchTo('dark')
    expect(html).toHaveAttribute('data-theme', 'dark')
    settings.switchTo('light')
    expect(html).not.toHaveAttribute('data-theme')

    chooseTheme('light')
    settings.switchTo('dark')
    expect(html).not.toHaveAttribute('data-theme')
  })

  it('opens in light mode when the browser refuses local storage', () => {
    device('dark')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    runIndexHtmlScript()
    expect(currentChoice()).toBe('light')
    expect(html).not.toHaveAttribute('data-theme')
  })
})
