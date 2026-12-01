import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

/** A hex, rgb() or hsl() color written into a string or template, rather than a token used by name. */
function colorLiterals() {
  const color = String.raw`/#[0-9a-fA-F]{3,8}\b|\b(rgb|hsl)a?\(/`
  const message = 'Use a color token from frontend/src/styles.css, such as var(--color-ink) or bg-panel.'
  return [
    { selector: `Literal[value=${color}]`, message },
    { selector: `TemplateElement[value.raw=${color}]`, message },
  ]
}

export default defineConfig([
  // The backend is Python, checked by ruff. The docs and course material aren't code.
  globalIgnores([
    'backend/',
    'course/',
    'community_contributions/',
    'docs/',
    'assets/',
    '**/coverage/',
    'frontend/dist/',
    'test-results/',
    'playwright-report/',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      // Every color is a token in styles.css, with a light and a dark value (spec 4.4).
      'no-restricted-syntax': ['error', ...colorLiterals()],
    },
  },
  {
    files: ['scripts/**', 'e2e/**', '.claude/hooks/**', '*.{js,ts}', 'frontend/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    rules: {
      complexity: ['error', 15],
    },
  },
  prettier,
])
