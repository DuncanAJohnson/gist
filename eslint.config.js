import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // 'dist' is the build output. The rest are read-only evidence/capture folders:
  // the VM test agent's dated run artifacts (git-ignored by `Input_docs_.../*`,
  // 838 MB on disk), Bill-stashed exhibits (NOT git-ignored — 2 files tracked),
  // and the dated decision consoles. The run artifacts carry Playwright TRACE
  // BUNDLES (minified vendor JS), which added ~7,690 errors to `npm run lint` on
  // 2026-12-06 and buried the real baseline of 4 react-refresh warnings. None of
  // it is project code; none of it should ever be linted.
  globalIgnores([
    'dist',
    'dist-wordpress',
    'wordpress-plugin/build',
    'Input_docs_for_local_testing_eval_brainstorming_etc',
    'user_exhibits_for_dev_and_debugging',
    'Decision_Console_2026-12-06',
  ]),
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      // Core no-unused-vars can't parse TS declarations (flags every param
      // name in interface/.d.ts signatures) — use the TS-aware rule instead.
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
])

