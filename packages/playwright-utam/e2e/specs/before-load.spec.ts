import { test, expect } from 'playwright-utam';
import Greeting from '../page-objects/__generated__/greeting.js';
import SlowPage from '../page-objects/__generated__/slowPage.js';
import { fixtureUrl } from './helpers.js';

// beforeLoad interception: utam.load() must not return until the criteria in
// the page object's beforeLoad array are met (document ready + spinner gone).
test('beforeLoad gates load() on document readiness and spinner absence', async ({
  page,
  utam,
}) => {
  await page.goto(fixtureUrl('slow.html'));
  const loadStart = Date.now();

  const slowPage = await utam.load(SlowPage);

  // The spinner is removed ~600ms after page scripts run; load() returning
  // proves the beforeLoad waits completed.
  expect(Date.now() - loadStart).toBeGreaterThanOrEqual(300);
  expect(await page.locator('.boot-spinner').count()).toBe(0);

  // No extra waiting needed — the app content is already there.
  const greetingElement = await slowPage.getGreeting();
  expect(await greetingElement.isPresent()).toBe(true);

  const greeting = await utam.load(Greeting);
  expect(await greeting.getGreetingText()).toBe('ready to test');
});
