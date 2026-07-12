import Header from 'salesforce-pageobjects/global/pageObjects/header';
import { expect, test } from './fixtures.js';

test('logs in via sf CLI session and renders the Lightning shell', async ({ sf, page, utam }) => {
  // The `sf` fixture already navigated through frontdoor.jsp; make sure the
  // shell has fully settled before poking at it.
  await sf.waitForReady();
  expect(page.url()).toContain('/lightning');
  await expect(page).toHaveTitle(/Salesforce/);

  // Drive an official Salesforce UTAM page object through Playwright:
  // the Lightning global header and the user profile trigger inside it.
  const header = await utam.load(Header);
  expect(await header.isPresent()).toBe(true);
  expect(await header.isVisible()).toBe(true);
  const profile = await header.getProfile();
  expect(await profile.isPresent()).toBe(true);
});
