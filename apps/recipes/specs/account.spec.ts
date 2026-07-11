import HighlightsPanel from 'salesforce-pageobjects/force/pageObjects/highlightsPanel';
import { createRecord, deleteRecord } from 'salesforce-utam';
import { expect, test } from './fixtures.js';

test('opens a record page and reads the highlights panel', async ({ sf, page, utam, sfOptions }) => {
  const accountName = `UTAM Recipe ${Date.now()}`;
  const accountId = await createRecord('Account', { Name: accountName }, sfOptions.targetOrg);
  try {
    await sf.goToRecord('Account', accountId);
    await expect(page).toHaveTitle(new RegExp(accountName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

    // Official UTAM page object for the record highlights panel.
    const highlights = await utam.load(HighlightsPanel);
    expect(await highlights.waitForExpectedPrimaryField(accountName)).toBe(true);
    expect(await highlights.getPrimaryField()).toContain(accountName);
  } finally {
    await deleteRecord('Account', accountId, sfOptions.targetOrg);
  }
});
