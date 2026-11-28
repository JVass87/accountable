import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  // The backend is Python, checked by ruff. The docs and course material aren't code.
  globalIgnores([
    'backend/',
    'course/',
    'community_contributions/',
    'docs/',
    'assets/',
    '**/coverage/',
    'test-results/',
    'playwright-report/',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.recommended],
    languageOptions: { globals: globals.browser },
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
