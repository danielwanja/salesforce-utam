import AppLauncherHeader from 'salesforce-pageobjects/global/pageObjects/appLauncherHeader';
import { expect, test } from './fixtures.js';

test('logs in via sf CLI session and renders the Lightning shell', async ({ sf, page, utam }) => {
  // The `sf` fixture already navigated through frontdoor.jsp; make sure the
  // shell has fully settled before poking at it.
  await sf.waitForReady();
  expect(page.url()).toContain('/lightning');
  await expect(page).toHaveTitle(/Salesforce/);

  // Drive an official Salesforce UTAM page object through Playwright:
  // the waffle (App Launcher) button in the global header.
  const appLauncherHeader = await utam.load(AppLauncherHeader);
  expect(await appLauncherHeader.isPresent()).toBe(true);
  const waffleButton = await appLauncherHeader.getButton();
  expect(await waffleButton.isVisible()).toBe(true);
});
