import { test, expect } from 'playwright-utam';
import Accordion from 'salesforce-pageobjects/lightning/pageObjects/accordion';
import Card from '../page-objects/__generated__/card.js';
import Greeting from '../page-objects/__generated__/greeting.js';
import TodoApp from '../page-objects/__generated__/todoApp.js';
import { fixtureUrl } from './helpers.js';

test('official container element exposes slotted content (accordion sectionContents)', async ({
  page,
  utam,
}) => {
  await page.goto(fixtureUrl('accordion.html'));
  const accordion = await utam.load(Accordion);
  const section = await accordion.getAccordionSectionByTitle('Section B');

  // A container method constructs the caller-supplied page-object type over
  // whatever fills the slot — here the light-DOM span inside the section.
  const contents = await section.getSectionContents(Greeting);
  expect(contents.length).toBeGreaterThan(0);
  const rootElement = await contents[0].getRoot();
  expect(await rootElement.getText()).toBe('Content B');
});

test('default container (no selector) reaches the default slot filler', async ({
  page,
  utam,
}) => {
  await page.goto(fixtureUrl('slot.html'));
  const card = await utam.load(Card);

  // ':scope > *:first-child' default selector resolves to the slot filler:
  // an entire component we drive through its own page object.
  const app = await card.getSlotContent(TodoApp);
  await app.addItem('slotted item');
  await expect.poll(async () => (await app.getTodoItems()).length).toBe(1);
  const item = await app.getTodoItemByText('slotted');
  expect(await item.getText()).toBe('slotted item');
});
