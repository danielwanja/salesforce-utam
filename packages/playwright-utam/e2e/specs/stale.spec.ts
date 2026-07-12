import { test, expect } from 'playwright-utam';
import TodoApp from '../page-objects/__generated__/todoApp.js';
import { fixtureUrl } from './helpers.js';

// The stale-element recipe from the official UTAM guide: after a full page
// refresh, wait for the old page object to become absent, then create a new
// instance with utam.load().
test('stale-element recipe: waitForAbsence, then reload the page object', async ({
  page,
  utam,
}) => {
  await page.goto(fixtureUrl('todo.html'));
  let app = await utam.load(TodoApp);
  expect(await app.isPresent()).toBe(true);

  // Something refreshes the page completely.
  await page.reload();

  // Wait for the old reference to go stale before proceeding.
  await app.waitForAbsence();
  expect(await app.isPresent()).toBe(false);

  // Create a new instance of the root page object; it works again.
  app = await utam.load(TodoApp);
  expect(await app.isPresent()).toBe(true);
  await app.addItem('after reload');
  await expect.poll(async () => (await app.getTodoItems()).length).toBe(1);
});
