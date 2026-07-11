import { test, expect } from 'playwright-utam';
import Accordion from 'salesforce-pageobjects/lightning/pageObjects/accordion';
import { fixtureUrl } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto(fixtureUrl('accordion.html'));
});

test('loads official Salesforce accordion page object and lists sections', async ({ utam }) => {
  const accordion = await utam.load(Accordion);
  const sections = await accordion.getAccordionSections();
  expect(sections).toHaveLength(3);
  const labels = await Promise.all(sections.map((section) => section.getLabel()));
  expect(labels).toEqual(['Section A', 'Section B', 'Section C']);
});

test('filters a section by title through shadow DOM and toggles it', async ({ utam }) => {
  const accordion = await utam.load(Accordion);
  const section = await accordion.getAccordionSectionByTitle('Section B');
  expect(await section.getLabel()).toBe('Section B');
  expect(await section.isActive()).toBe(false);
  await section.toggle();
  expect(await section.isActive()).toBe(true);
  await section.toggle();
  expect(await section.isActive()).toBe(false);
});
