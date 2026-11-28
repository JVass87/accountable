/** Light or dark mode (spec 3.13). Light is the default, whatever the device's own setting. */
export type Theme = 'light' | 'dark'

/** Where this browser keeps the choice (decision 10). The script in index.html reads the same key. */
export const THEME_KEY = 'accountable-theme'

/** The choice kept in this browser: dark only if dark was stored and can be read. */
export function storedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** Keeps the choice for the next visit. A browser that refuses keeps the mode only until the page closes. */
export function storeTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Nothing to do: the mode has changed, and the next visit starts in light mode.
  }
}

/** Every color hangs off this one attribute (spec 4.4), and `color-scheme` sets the browser's own controls. */
export function applyTheme(theme: Theme): void {
  const html = document.documentElement
  if (theme === 'dark') html.dataset.theme = 'dark'
  else delete html.dataset.theme
  html.style.colorScheme = theme
}

/** The mode the page is in now, as index.html or the last click left it. */
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}
