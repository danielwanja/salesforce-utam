import type { ElementHandle, Page } from '@playwright/test';
import { UtamLoader } from '@utam/loader';
import type { Element as UtamElement } from '@utam/core';
import { DomElementHandle, PlaywrightElement } from './playwright-element.js';
import { PlaywrightDriver } from './playwright-driver.js';
import { UtamPlaywrightOptions } from './types.js';

/**
 * Scope elements accepted by `utam.load(PageObject, { element })`:
 * either an element obtained from a page object, or a raw Playwright handle.
 */
export type UtamScopeElement = PlaywrightElement | ElementHandle;

export type PlaywrightUtamLoader = UtamLoader<UtamScopeElement> & {
  /** The Playwright driver adapter backing this loader. */
  driver: PlaywrightDriver;
};

/**
 * Create a UTAM loader bound to a Playwright page. All UTAM page objects
 * compiled for the JavaScript runtime (including the official
 * `salesforce-pageobjects` package) can be loaded through it:
 *
 * ```ts
 * const utam = createUtamLoader(page);
 * const accordion = await utam.load(Accordion);
 * ```
 */
export function createUtamLoader(
  page: Page,
  options?: UtamPlaywrightOptions
): PlaywrightUtamLoader {
  const driver = new PlaywrightDriver(page, options?.driverConfig);
  const elementAdapter = (rawElement: UtamScopeElement): UtamElement => {
    if (PlaywrightElement.isPlaywrightElement(rawElement)) {
      return rawElement;
    }
    // A raw Playwright handle has no frame bookkeeping; associate it with the
    // driver's current frame context.
    return new PlaywrightElement(
      rawElement as DomElementHandle,
      driver.currentFrame,
      driver
    );
  };
  const loader = new UtamLoader<UtamScopeElement>(driver, {
    elementAdapter,
    injectionConfigs: options?.injectionConfigs,
  }) as PlaywrightUtamLoader;
  loader.driver = driver;
  return loader;
}
