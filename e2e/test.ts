import { randomInt } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { readState } from './fixtures.ts';

export const test = base.extend<{ guard: void }>({
  // The port is only known after global setup, so it can't live in playwright.config.ts.
  // eslint-disable-next-line no-empty-pattern
  baseURL: async ({}, use) => use(readState().baseURL),
  guard: [async ({ page, context }, use) => {
    // The server rate-limits per CF-Connecting-IP; a fresh one per test keeps tests independent.
    const ip = [10, randomInt(256), randomInt(256), randomInt(1, 255)].join('.');
    await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': ip });
    // Collected Node-side: the binding survives navigations, unlike window state.
    const violations: string[] = [];
    await page.exposeBinding('__cspViolation', (_source, v: string) => { violations.push(v); });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        void (window as unknown as { __cspViolation(v: string): Promise<void> }).__cspViolation(`${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    await use();
    await page.waitForTimeout(100); // let a violation queued just before teardown arrive
    expect(violations, 'CSP violations').toEqual([]);
  }, { auto: true }],
});

export { expect };
