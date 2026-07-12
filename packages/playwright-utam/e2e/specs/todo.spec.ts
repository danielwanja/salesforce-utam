import { test, expect } from 'playwright-utam';
import TodoApp from '../page-objects/__generated__/todoApp.js';
import { fixtureUrl } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto(fixtureUrl('todo.html'));
});

test('runs a page object compiled from .utam.json: compose, args, filters, implicit waits', async ({
  utam,
}) => {
  const app = await utam.load(TodoApp);
  await app.addItem('buy milk');
  await app.addItem('walk the dog');

  // Items render 300ms after the click. UTAM filters apply once (no retry),
  // so wait for both items before filtering — same pattern as on WebdriverIO.
  await expect.poll(async () => (await app.getTodoItems()).length).toBe(2);

  const milk = await app.getTodoItemByText('milk');
  expect(await milk.getText()).toBe('buy milk');
  const dog = await app.getTodoItemByText('dog');
  expect(await dog.getText()).toBe('walk the dog');

  expect(await app.getCount()).toBe('2');
});

test('editable element supports typing with real key events', async ({ utam }) => {
  const app = await utam.load(TodoApp);
  const input = await app.getNewTodoInput();
  await input.setText('typed text');
  expect(await input.getValue()).toBe('typed text');
  await input.clear();
  expect(await input.getValue()).toBe('');
});

test('page object root respects UtamBase state checks', async ({ utam }) => {
  const app = await utam.load(TodoApp);
  expect(await app.isPresent()).toBe(true);
  expect(await app.isVisible()).toBe(true);
});
