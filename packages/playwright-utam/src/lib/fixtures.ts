import { test as base } from '@playwright/test';
import { createUtamLoader, PlaywrightUtamLoader } from './loader.js';
import { UtamPlaywrightOptions } from './types.js';

export interface UtamFixtures {
  /** UTAM loader bound to the current page. */
  utam: PlaywrightUtamLoader;
  /** Configure via `test.use({ utamOptions: { driverConfig: {...} } })`. */
  utamOptions: UtamPlaywrightOptions;
}

/**
 * Drop-in replacement for Playwright's `test` that adds a `utam` fixture:
 *
 * ```ts
 * import { test, expect } from 'playwright-utam';
 * import Accordion from 'salesforce-pageobjects/lightning/pageObjects/accordion';
 *
 * test('accordion sections', async ({ page, utam }) => {
 *   await page.goto(url);
 *   const accordion = await utam.load(Accordion);
 *   expect(await accordion.getAccordionSections()).toHaveLength(3);
 * });
 * ```
 */
export const test = base.extend<UtamFixtures>({
  utamOptions: [{}, { option: true }],
  utam: async ({ page, utamOptions }, use) => {
    await use(createUtamLoader(page, utamOptions));
  },
});

export { expect } from '@playwright/test';
