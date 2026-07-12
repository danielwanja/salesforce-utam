export { getOrgConnection, frontdoorUrl, runSfJson } from './lib/org.js';
export type { OrgConnection } from './lib/org.js';
export { salesforceStorageState } from './lib/auth.js';
export type { StorageStateOptions } from './lib/auth.js';
export { SalesforcePage } from './lib/salesforce-page.js';
export type { WaitForReadyOptions } from './lib/salesforce-page.js';
export { soql, createRecord, deleteRecord } from './lib/data.js';
export { test, expect, SALESFORCE_INJECTION_CONFIGS } from './lib/fixtures.js';
export type { SalesforceFixtures, SalesforceOptions } from './lib/fixtures.js';

// Re-export the generic UTAM-on-Playwright adapter so a single import serves both layers.
export { createUtamLoader, PlaywrightDriver, PlaywrightElement } from 'playwright-utam';
export type { PlaywrightUtamLoader, UtamPlaywrightOptions } from 'playwright-utam';
