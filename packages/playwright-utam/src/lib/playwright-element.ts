import type { ElementHandle, Frame, Page } from '@playwright/test';
import { checkLocator, wait } from '@utam/core';
import type { By, Element as UtamElement, ElementRectangle } from '@utam/core';
import type { PlaywrightDriver } from './playwright-driver.js';

export type DomElementHandle = ElementHandle<SVGElement | HTMLElement>;

/** Identity marker used instead of `instanceof`, which breaks across module realms. */
const CLASS_IDENTITY = '__playwright_utam_element__';

/** Attribute names aliased to differently-cased DOM property names. */
const PROPERTY_ALIASES: Record<string, string> = {
  class: 'className',
  readonly: 'readOnly',
};

/**
 * Boolean attributes, per the WebDriver spec's `getAttribute` contract:
 * they resolve to the string 'true' or null.
 */
const BOOLEAN_PROPERTIES = new Set([
  'allowfullscreen', 'allowpaymentrequest', 'allowusermedia', 'async', 'autofocus',
  'autoplay', 'checked', 'compact', 'complete', 'controls', 'declare', 'default',
  'defaultchecked', 'defaultselected', 'defer', 'disabled', 'ended', 'formnovalidate',
  'hidden', 'indeterminate', 'iscontenteditable', 'ismap', 'itemscope', 'loop',
  'multiple', 'muted', 'nohref', 'nomodule', 'noresize', 'noshade', 'novalidate',
  'nowrap', 'open', 'paused', 'playsinline', 'pubdate', 'readonly', 'required',
  'reversed', 'scoped', 'seamless', 'seeking', 'selected', 'truespeed',
  'typemustmatch', 'willvalidate',
]);

export function extractCssSelector(locator: By): string {
  const by = checkLocator(locator) as By;
  if (by.using !== 'css selector') {
    throw new Error(
      `playwright-utam supports only css selectors, got locator strategy '${by.using}'`
    );
  }
  return by.value;
}

/**
 * Adapter that implements the UTAM `Element` contract on top of a Playwright
 * `ElementHandle`. Element handles are used (rather than locators) because the
 * UTAM runtime's model is find-then-act on resolved element references.
 */
export class PlaywrightElement implements UtamElement {
  static readonly classIdentity = CLASS_IDENTITY;
  readonly instanceIdentity = CLASS_IDENTITY;

  constructor(
    readonly element: DomElementHandle,
    readonly frame: Frame,
    readonly driver: PlaywrightDriver
  ) {}

  static isPlaywrightElement(value: unknown): value is PlaywrightElement {
    return (
      typeof value === 'object' &&
      value !== null &&
      (value as PlaywrightElement).instanceIdentity === CLASS_IDENTITY
    );
  }

  get page(): Page {
    return this.frame.page();
  }

  protected __supplier__(element: DomElementHandle): PlaywrightElement {
    return new PlaywrightElement(element, this.frame, this.driver);
  }

  private get actionTimeout(): number | undefined {
    return this.driver.config.explicitTimeout;
  }

  /**
   * Light-DOM descendant query (`el.querySelectorAll`). Deliberately does NOT
   * pierce shadow roots: UTAM models shadow boundaries explicitly, so using
   * Playwright's shadow-piercing css engine here would break page-object scoping.
   */
  private async queryAll(selector: string): Promise<DomElementHandle[]> {
    const arrayHandle = await this.element.evaluateHandle(
      (el, css) => Array.from(el.querySelectorAll(css)),
      selector
    );
    const properties = await arrayHandle.getProperties();
    await arrayHandle.dispose();
    const found: Array<[number, DomElementHandle]> = [];
    for (const [key, value] of properties) {
      const el = value.asElement() as DomElementHandle | null;
      if (el && !Number.isNaN(Number(key))) {
        found.push([Number(key), el]);
      } else {
        await value.dispose();
      }
    }
    return found.sort(([a], [b]) => a - b).map(([, el]) => el);
  }

  async findElement(locator: By): Promise<UtamElement> {
    return (await this.findElements(locator))[0];
  }

  async findElements(locator: By): Promise<UtamElement[]> {
    const selector = extractCssSelector(locator);
    const { implicitTimeout, pollingInterval } = this.driver.config;
    let handles = await this.queryAll(selector);
    if (!handles.length && implicitTimeout) {
      try {
        handles = (await wait(
          async () => {
            const found = await this.queryAll(selector);
            return found.length ? found : null;
          },
          { timeout: implicitTimeout, interval: pollingInterval }
        )) as DomElementHandle[];
      } catch {
        handles = [];
      }
    }
    if (!handles.length) {
      throw new Error(`Can't find elements with locator '${selector}' inside its scope element.`);
    }
    return handles.map((handle) => this.__supplier__(handle));
  }

  async containsElement(locator: By): Promise<boolean> {
    return (await this.containsElements(locator)) > 0;
  }

  async containsElements(locator: By): Promise<number> {
    const selector = extractCssSelector(locator);
    return this.element.evaluate((el, css) => el.querySelectorAll(css).length, selector);
  }

  getText(): Promise<string> {
    return this.element.innerText();
  }

  async getCssValue(cssStyleProperty: string): Promise<string> {
    return this.element.evaluate(
      (el, property) => window.getComputedStyle(el).getPropertyValue(property),
      cssStyleProperty
    );
  }

  /**
   * Mirrors the WebDriver/Selenium `getAttribute` contract that UTAM page
   * objects were authored against: property-first resolution with special
   * cases for style, checked/selected, src/href, spellcheck, and boolean
   * attributes. Runs as a single in-page script.
   */
  getAttribute(attributeName: string): Promise<string | null> {
    return this.element.evaluate(
      (el, { attributeName, aliases, booleanProperties }) => {
        const target = el as unknown as Record<string, unknown> & Element;
        const name = attributeName.toLowerCase();
        if (name === 'style') {
          const style = target['style'];
          if (style && typeof style !== 'string') {
            return (style as CSSStyleDeclaration).cssText;
          }
          return (style as string | null) ?? null;
        }
        if (name === 'checked' || name === 'selected') {
          const tag = el.tagName.toLowerCase();
          const type = (target['type'] as string | undefined)?.toLowerCase();
          if (tag === 'option' || (tag === 'input' && (type === 'checkbox' || type === 'radio'))) {
            const propertyName = type === 'checkbox' || type === 'radio' ? 'checked' : 'selected';
            return target[propertyName] ? 'true' : null;
          }
        }
        if ((name === 'src' && el.tagName.toLowerCase() === 'img') ||
            (name === 'href' && el.tagName.toLowerCase() === 'a')) {
          const attr = el.getAttributeNode(name);
          return attr && attr.specified ? String(target[name]) : null;
        }
        if (name === 'spellcheck') {
          const attr = el.getAttribute(name);
          if (attr !== null && (attr.toLowerCase() === 'false' || attr.toLowerCase() === 'true')) {
            return attr.toLowerCase();
          }
          return String(target[name]);
        }
        const propName = aliases[attributeName] ?? attributeName;
        if (booleanProperties.includes(name)) {
          const boolValue = el.getAttribute(attributeName) !== null || Boolean(target[propName]);
          return boolValue ? 'true' : null;
        }
        let property: unknown = null;
        try {
          property = target[propName];
        } catch {
          // fall through to attribute lookup
        }
        const value =
          property === undefined || property === null || typeof property === 'object'
            ? el.getAttribute(attributeName)
            : property;
        return value !== undefined && value !== null ? String(value) : null;
      },
      {
        attributeName,
        aliases: PROPERTY_ALIASES,
        booleanProperties: [...BOOLEAN_PROPERTIES],
      }
    );
  }

  getValue(): Promise<string | null> {
    return this.element.evaluate((el) => {
      const value = (el as unknown as { value?: unknown }).value;
      return value === undefined || value === null ? null : String(value);
    });
  }

  isDisplayed(): Promise<boolean> {
    return this.element.isVisible();
  }

  isEnabled(): Promise<boolean> {
    return this.element.isEnabled();
  }

  async isExisting(): Promise<boolean> {
    try {
      return await this.element.evaluate((el) => el.isConnected);
    } catch {
      // The handle's execution context is gone (navigation) or the node was collected.
      return false;
    }
  }

  hasFocus(): Promise<boolean> {
    return this.element.evaluate((el) => {
      const root = el.getRootNode();
      if (root instanceof ShadowRoot) {
        return (root.activeElement ?? el.ownerDocument.activeElement) === el;
      }
      return el.ownerDocument.activeElement === el;
    });
  }

  async click(): Promise<void> {
    await this.element.click({ timeout: this.actionTimeout });
  }

  async doubleClick(): Promise<void> {
    await this.element.dblclick({ timeout: this.actionTimeout });
  }

  async rightClick(): Promise<void> {
    await this.element.click({ button: 'right', timeout: this.actionTimeout });
  }

  async clickAndHold(durationSec?: number): Promise<void> {
    await this.element.hover({ timeout: this.actionTimeout });
    const mouse = this.page.mouse;
    await mouse.down();
    if (durationSec) {
      await this.page.waitForTimeout(durationSec * 1000);
    }
    await mouse.up();
  }

  async clearValue(): Promise<void> {
    await this.element.fill('', { timeout: this.actionTimeout });
  }

  /** Types with real key events (LWC inputs listen for keydown/keyup/input). */
  async addValue(arg: string): Promise<void> {
    await this.element.type(arg, { timeout: this.actionTimeout });
  }

  async setValue(arg: string): Promise<void> {
    await this.element.fill('', { timeout: this.actionTimeout });
    await this.element.type(arg, { timeout: this.actionTimeout });
  }

  async scrollIntoView(arg?: boolean | { block: ScrollLogicalPosition }): Promise<void> {
    await this.element.evaluate((el, options) => {
      el.scrollIntoView(options ?? { block: 'start', inline: 'nearest' });
    }, arg);
  }

  async moveTo(options?: { xOffset: number; yOffset: number }): Promise<void> {
    await this.element.hover({
      timeout: this.actionTimeout,
      ...(options ? { position: { x: options.xOffset, y: options.yOffset } } : {}),
    });
  }

  async dragAndDrop(
    target: { element?: UtamElement; offset?: { x: number; y: number } },
    durationSec?: number
  ): Promise<void> {
    const { element: targetElement, offset } = target;
    if (!targetElement && !offset) {
      throw new Error('dragAndDrop action requires destination parameter');
    }
    await this.element.hover({ timeout: this.actionTimeout });
    const mouse = this.page.mouse;
    await mouse.down();
    if (targetElement) {
      if (!PlaywrightElement.isPlaywrightElement(targetElement)) {
        throw new Error('dragAndDrop target must be a playwright-utam element');
      }
      await targetElement.element.hover({ timeout: this.actionTimeout });
    } else if (offset) {
      const box = await this.element.boundingBox();
      if (!box) {
        throw new Error('dragAndDrop source element is not visible');
      }
      await mouse.move(box.x + box.width / 2 + offset.x, box.y + box.height / 2 + offset.y, {
        steps: 10,
      });
    }
    if (durationSec) {
      await this.page.waitForTimeout(durationSec * 1000);
    }
    await mouse.up();
  }

  flick(_offset: { x: number; y: number }): Promise<void> {
    throw new Error('flick action is supported only for mobile automation');
  }

  async blur(): Promise<void> {
    await this.element.evaluate((el) => (el as HTMLElement).blur());
  }

  async focus(): Promise<void> {
    await this.element.evaluate((el) => (el as HTMLElement).focus());
  }

  async getRect(): Promise<ElementRectangle> {
    return this.element.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const win = el.ownerDocument.defaultView;
      return {
        x: rect.x + (win?.scrollX ?? 0),
        y: rect.y + (win?.scrollY ?? 0),
        width: rect.width,
        height: rect.height,
      };
    });
  }

  getScreenshot(): Promise<Buffer> {
    return this.element.screenshot() as Promise<Buffer>;
  }
}
