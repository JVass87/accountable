/**
 * The theme (spec 3.13): Light, Dark or System, which follows the device's own setting. Light is
 * the default. The choice is kept in this browser (decision 10), and a short script in index.html
 * applies it before the first paint, and follows the device while the choice is System.
 */
export type ThemeChoice = 'light' | 'dark' | 'system'

/** The mode the page is drawn in. */
export type Mode = 'light' | 'dark'

/** Where this browser keeps the choice. The script in index.html reads the same key. */
export const THEME_KEY = 'accountable-theme'

const CHOICES: readonly ThemeChoice[] = ['light', 'dark', 'system']

/** Keeps the choice for the next visit. A browser that refuses keeps it only until the page closes. */
export function storeChoice(choice: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Nothing to do: the theme has changed, and the next visit starts in light mode.
  }
}

/** Whether the device is set to dark. */
export function deviceMode(): Mode {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

/** The mode a choice draws the page in: System's is the device's. */
export function resolveTheme(choice: ThemeChoice, device: Mode = deviceMode()): Mode {
  return choice === 'system' ? device : choice
}

/** The choice the page is following now, as index.html or the menu left it on <html>. */
export function currentChoice(): ThemeChoice {
  const choice = document.documentElement.dataset.themeChoice
  return CHOICES.find((known) => known === choice) ?? 'light'
}

/** Draws the page in `mode`. Every color hangs off this one attribute (spec 4.4), and `color-scheme` sets the browser's own controls. */
export function applyMode(mode: Mode): void {
  const html = document.documentElement
  if (mode === 'dark') html.dataset.theme = 'dark'
  else delete html.dataset.theme
  html.style.colorScheme = mode
}

/** Changes the whole page at once, without a reload, and remembers the choice. */
export function chooseTheme(choice: ThemeChoice): void {
  // index.html's script reads this when the device changes, so System keeps following it.
  document.documentElement.dataset.themeChoice = choice
  storeChoice(choice)
  applyMode(resolveTheme(choice))
}
