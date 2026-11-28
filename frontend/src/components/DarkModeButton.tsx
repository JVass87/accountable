import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { applyTheme, currentTheme, storeTheme, type Theme } from '../lib/theme'
import { buttonClass } from './Button'

/**
 * The band's "Dark mode" button, pressed while dark mode is on (spec 3.13, 4.7). It starts from
 * the mode the page opened in, and each click switches the whole page and remembers the choice.
 */
export function DarkModeButton() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  const dark = theme === 'dark'

  const toggle = () => {
    const next: Theme = dark ? 'light' : 'dark'
    applyTheme(next)
    storeTheme(next)
    setTheme(next)
  }

  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      title="Dark mode"
      onClick={toggle}
      className={buttonClass('onDark', 'square')}
    >
      {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  )
}
