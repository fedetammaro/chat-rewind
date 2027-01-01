import { existsSync } from 'node:fs';
import { defineConfig, devices, webkit } from '@playwright/test';
import type { PlaywrightTestConfig } from '@playwright/test';

const projects: PlaywrightTestConfig['projects'] = [
  { name: 'chromium', testIgnore: '**/admin*.e2e.ts', use: { ...devices['Pixel 7'] } },
  { name: 'desktop', testMatch: '**/admin*.e2e.ts', use: { ...devices['Desktop Chrome'] } },
];
// WebKit is best-effort: opt in with E2E_WEBKIT=1 where the browser and its host libraries are installed.
if (process.env.E2E_WEBKIT && existsSync(webkit.executablePath())) projects.push({ name: 'webkit', testIgnore: '**/admin*.e2e.ts', use: { ...devices['iPhone 13'] } });

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  globalSetup: './e2e/global-setup.ts',
  // The screenshot spec only runs through `npm run screenshots`; a config grepInvert would also veto the CLI --grep.
  grepInvert: process.env.E2E_SCREENSHOTS ? undefined : /@screenshots/,
  projects,
});
