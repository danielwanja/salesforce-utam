import { test as base } from 'salesforce-utam';
import type { SalesforceOptions } from 'salesforce-utam';

/** Recipes read the target org from SF_TARGET_ORG (falls back to the CLI default). */
export const test = base.extend({
  // eslint-disable-next-line no-empty-pattern
  sfOptions: async ({}, use): Promise<void> => {
    const options: SalesforceOptions = { targetOrg: process.env['SF_TARGET_ORG'] };
    await use(options);
  },
});

export { expect } from 'salesforce-utam';
