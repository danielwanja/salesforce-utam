import { test, expect } from 'playwright-utam';
import DragDemo from '../page-objects/__generated__/dragDemo.js';
import { fixtureUrl } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto(fixtureUrl('drag.html'));
});

test('draggable element drops onto a target element', async ({ utam }) => {
  const demo = await utam.load(DragDemo);
  const box = await demo.getBox();
  const zone = await demo.getDropZone();

  await box.dragAndDrop(zone);

  const status = await demo.getStatus();
  expect(await status.getText()).toBe('dropped-on-target');
});

test('draggable element drags by offset', async ({ utam }) => {
  const demo = await utam.load(DragDemo);
  const box = await demo.getBox();
  const before = await box.getRect();

  await box.dragAndDropByOffset(120, 60);

  const after = await box.getRect();
  expect(after.x - before.x).toBeGreaterThan(100);
  expect(after.y - before.y).toBeGreaterThan(40);
  const status = await demo.getStatus();
  expect(await status.getText()).toBe('dropped-outside');
});
