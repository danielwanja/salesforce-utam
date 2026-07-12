import RecordHomeFlexipage2 from 'salesforce-pageobjects/global/pageObjects/recordHomeFlexipage2';
import { createRecord, deleteRecord } from 'salesforce-utam';
import { expect, test } from './fixtures.js';

test('opens a record page and traverses the highlights panel', async ({
  sf,
  page,
  utam,
  sfOptions,
}) => {
  const accountName = `UTAM Recipe ${Date.now()}`;
  const accountId = await createRecord('Account', { Name: accountName }, sfOptions.targetOrg);
  try {
    await sf.goToRecord('Account', accountId);
    await expect(page).toHaveTitle(new RegExp(accountName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

    // Official UTAM page objects: record flexipage -> highlights panel -> actions ribbon.
    const recordPage = await utam.load(RecordHomeFlexipage2);
    expect(await recordPage.isPresent()).toBe(true);

    const highlights = await recordPage.getHighlights();
    expect(await highlights.isVisible()).toBe(true);

    const actions = await highlights.getActions();
    expect(await actions.isPresent()).toBe(true);
  } finally {
    await deleteRecord('Account', accountId, sfOptions.targetOrg);
  }
});
