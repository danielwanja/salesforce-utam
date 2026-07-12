import { test as utamTest } from 'playwright-utam';
import { getOrgConnection, OrgConnection } from './org.js';
import { SalesforcePage } from './salesforce-page.js';

export interface SalesforceOptions {
  /** Org alias or username; omit for the sf CLI's default org. */
  targetOrg?: string;
  /** Org-relative URL to open on login (default '/lightning/page/home'). */
  startUrl?: string;
  /**
   * Log in automatically when the `sf` fixture is first used (default true).
   * Set false when the Playwright project already injects a storageState.
   */
  autoLogin?: boolean;
}

export interface SalesforceFixtures {
  /** Configure via `test.use({ sfOptions: { targetOrg: 'my-scratch' } })`. */
  sfOptions: SalesforceOptions;
  /** Connection info for the target org (token, instance URL, username). */
  sfOrg: OrgConnection;
  /** Lightning-aware page helper, logged in and ready. */
  sf: SalesforcePage;
}

/**
 * Dependency-injection configs shipped with salesforce-pageobjects. Some
 * official page objects (e.g. RecordHomeFlexipage2) are interfaces whose
 * concrete implementation the UTAM loader resolves through these configs.
 */
export const SALESFORCE_INJECTION_CONFIGS = [
  'salesforce-pageobjects/ui-global-components.config.json',
];

const connectionCache = new Map<string, Promise<OrgConnection>>();

function cachedConnection(targetOrg?: string): Promise<OrgConnection> {
  const key = targetOrg ?? '(default)';
  let connection = connectionCache.get(key);
  if (!connection) {
    connection = getOrgConnection(targetOrg);
    connectionCache.set(key, connection);
  }
  return connection;
}

/**
 * Playwright test with both UTAM and Salesforce fixtures:
 *
 * ```ts
 * import { test, expect } from 'salesforce-utam';
 *
 * test('account home', async ({ sf, utam }) => {
 *   await sf.goToObjectHome('Account');
 *   // drive official page objects through `utam.load(...)`
 * });
 * ```
 */
export const test = utamTest.extend<SalesforceFixtures>({
  // eslint-disable-next-line no-empty-pattern
  utamOptions: async ({}, use) => {
    await use({ injectionConfigs: SALESFORCE_INJECTION_CONFIGS });
  },
  sfOptions: [{}, { option: true }],
  sfOrg: async ({ sfOptions }, use) => {
    await use(await cachedConnection(sfOptions.targetOrg));
  },
  sf: async ({ page, sfOrg, sfOptions }, use) => {
    const salesforce = new SalesforcePage(page, sfOrg);
    if (sfOptions.autoLogin ?? true) {
      await salesforce.login(sfOptions.startUrl);
    }
    await use(salesforce);
  },
});

export { expect } from '@playwright/test';
