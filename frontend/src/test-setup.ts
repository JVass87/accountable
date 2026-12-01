import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { setTeamTimeZone } from './lib/dates'

// Testing Library only cleans up by itself when Vitest's globals are on.
afterEach(() => cleanup())

// No test leaves its mode behind for the next: storage emptied, <html> back in light mode,
// and the team back in Paris.
afterEach(() => {
  setTeamTimeZone('Europe/Paris')
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('data-theme-choice')
  document.documentElement.style.removeProperty('color-scheme')
})
