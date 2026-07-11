import { test, expect } from 'playwright-utam';
import FramePage from '../page-objects/__generated__/framePage.js';
import TodoApp from '../page-objects/__generated__/todoApp.js';
import { fixtureUrl } from './helpers.js';

test('enters an iframe and drives a page object inside it', async ({ page, utam }) => {
  await page.goto(fixtureUrl('frame.html'));
  const framePage = await utam.load(FramePage);
  const frameElement = await framePage.getTodoFrame();

  const app = await utam.enterFrameAndLoad(frameElement, TodoApp);
  await app.addItem('inside the frame');
  const item = await app.getTodoItemByText('inside the frame');
  expect(await item.getText()).toBe('inside the frame');

  await utam.exitFrame();
  // Back at top-level content: the frame page root is findable again.
  const reloaded = await utam.load(FramePage);
  expect(await reloaded.isPresent()).toBe(true);
});

test('document API reports the page URL', async ({ page, utam }) => {
  await page.goto(fixtureUrl('todo.html'));
  const doc = utam.getCurrentDocument();
  expect(await doc.getUrl()).toContain('todo.html');
});
