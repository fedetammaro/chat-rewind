import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/', 'coverage/', 'dist/', 'test-results/', 'playwright-report/', 'e2e/.state.json'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Core must stay browser-safe so raw messages never leave the page.
    files: ['src/core/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['node:*'], paths: ['fs', 'buffer', 'crypto', 'path', 'fs/promises', 'os', 'util', 'child_process'] }],
    },
  },
);
