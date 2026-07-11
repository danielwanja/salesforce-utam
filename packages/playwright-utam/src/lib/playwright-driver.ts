import type { BrowserContext, Frame, JSHandle, Page } from '@playwright/test';
import { REIFY_SHADOW_ELEMENT_CONSTANT, wait } from '@utam/core';
import type {
  By,
  Driver,
  DriverConfig,
  Element as UtamElement,
  MobileContextType,
  SerializableOrElement,
  WaitForOptions,
  WindowRectangle,
} from '@utam/core';
import { DomElementHandle, extractCssSelector, PlaywrightElement } from './playwright-element.js';
import { DEFAULT_DRIVER_CONFIG, PlaywrightDriverConfig } from './types.js';

/** WebDriver key names that differ from Playwright's keyboard key names. */
const KEY_ALIASES: Record<string, string> = {
  Esc: 'Escape',
  Left: 'ArrowLeft',
  Right: 'ArrowRight',
  Up: 'ArrowUp',
  Down: 'ArrowDown',
  Del: 'Delete',
  Spacebar: 'Space',
};

type ExecuteScript = string | ((...scriptArgs: unknown[]) => unknown);

/**
 * Adapter that implements the UTAM `Driver` contract on top of a Playwright
 * `Page`. Frame navigation is modeled as a stack (WebDriver's switchToFrame /
 * switchToParentFrame), and window handles map onto the pages of the
 * `BrowserContext`.
 */
export class PlaywrightDriver implements Driver {
  readonly config: DriverConfig;
  private currentPage: Page;
  private frameStack: Frame[] = [];
  private readonly handleByPage = new WeakMap<Page, string>();
  private nextHandleId = 0;

  constructor(page: Page, config?: PlaywrightDriverConfig) {
    this.currentPage = page;
    this.config = { ...DEFAULT_DRIVER_CONFIG, ...config };
  }

  get page(): Page {
    return this.currentPage;
  }

  get context(): BrowserContext {
    return this.currentPage.context();
  }

  /** The frame all driver-level finds and scripts currently run against. */
  get currentFrame(): Frame {
    return this.frameStack[this.frameStack.length - 1] ?? this.currentPage.mainFrame();
  }

  __supplier__(element: DomElementHandle, frame: Frame): PlaywrightElement {
    return new PlaywrightElement(element, frame, this);
  }

  async executeScript<T>(script: ExecuteScript, ...args: SerializableOrElement[]): Promise<T> {
    // The trailing argument may carry UTAM's reify marker; it only signals
    // that the script returns DOM nodes, which we detect from the result anyway.
    if (args[args.length - 1] === REIFY_SHADOW_ELEMENT_CONSTANT) {
      args = args.slice(0, -1);
    }
    const contextElement = args.find((arg) => PlaywrightElement.isPlaywrightElement(arg));
    const frame = contextElement?.frame ?? this.currentFrame;
    const unwrappedArgs = args.map((arg) =>
      PlaywrightElement.isPlaywrightElement(arg) ? arg.element : arg
    );
    // Support both function scripts and WebDriver-style script bodies that
    // reference `arguments[n]`. The source is shipped as data because Playwright
    // serializes page functions and closures don't survive, while UTAM scripts
    // take positional arguments that Playwright's single-argument calling
    // convention can't spread.
    const source =
      typeof script === 'function' ? script.toString() : `function () { ${script} }`;
    const resultHandle = await frame.evaluateHandle(
      (payload: { source: string; args: unknown[] }) => {
        const scriptFn = new Function(`return (${payload.source})`)() as (
          ...a: unknown[]
        ) => unknown;
        return scriptFn(...payload.args);
      },
      // Cast: args may contain ElementHandles, which Playwright accepts nested
      // in evaluation arguments but whose types trip deep-instantiation limits.
      { source, args: unwrappedArgs } as unknown as { source: string; args: unknown[] }
    );
    return this.materializeResult(resultHandle as JSHandle, frame) as Promise<T>;
  }

  /** Convert a script result into JSON, a wrapped element, or an array of wrapped elements. */
  private async materializeResult(handle: JSHandle, frame: Frame): Promise<unknown> {
    const kind = await frame.evaluate((result: unknown) => {
      if (result === null || result === undefined) {
        return 'null';
      }
      if (result instanceof Node && result.nodeType === Node.ELEMENT_NODE) {
        return 'element';
      }
      if (Array.isArray(result) || result instanceof NodeList) {
        const items = Array.from(result as ArrayLike<unknown>);
        if (
          items.length > 0 &&
          items.every((item) => item instanceof Node && item.nodeType === Node.ELEMENT_NODE)
        ) {
          return 'elements';
        }
      }
      return 'json';
    }, handle);
    if (kind === 'element') {
      const element = handle.asElement() as DomElementHandle;
      return this.__supplier__(element, frame);
    }
    if (kind === 'elements') {
      const elements = await unpackElementArray(handle);
      return elements.map((element) => this.__supplier__(element, frame));
    }
    if (kind === 'null') {
      await handle.dispose();
      return null;
    }
    const json = await handle.jsonValue();
    await handle.dispose();
    return json;
  }

  waitFor<T>(
    condition: Promise<T> | ((...conditionArgs: SerializableOrElement[]) => T | Promise<T>),
    options?: WaitForOptions,
    ...args: SerializableOrElement[]
  ): Promise<T> {
    return wait(
      condition,
      {
        interval: options?.interval ?? this.config.pollingInterval,
        timeout: options?.timeout ?? this.config.explicitTimeout,
        message: options?.message,
      },
      ...args
    );
  }

  /**
   * Light-DOM query against the current frame's document. Shadow piercing is
   * intentionally avoided — UTAM expresses shadow boundaries explicitly.
   */
  private async queryAll(selector: string): Promise<DomElementHandle[]> {
    const arrayHandle = await this.currentFrame.evaluateHandle(
      (css) => Array.from(document.querySelectorAll(css)),
      selector
    );
    return unpackElementArray(arrayHandle);
  }

  async findElement(locator: By): Promise<UtamElement> {
    return (await this.findElements(locator))[0];
  }

  async findElements(locator: By): Promise<UtamElement[]> {
    const selector = extractCssSelector(locator);
    const { implicitTimeout, pollingInterval } = this.config;
    const frame = this.currentFrame;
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
      throw new Error(`Can't find element with locator '${selector}' in the driver root.`);
    }
    return handles.map((handle) => this.__supplier__(handle, frame));
  }

  getUrl(): Promise<string> {
    return Promise.resolve(this.currentPage.url());
  }

  // -- Frame API

  async enterFrame(element: UtamElement): Promise<void> {
    if (!PlaywrightElement.isPlaywrightElement(element)) {
      throw new Error('enterFrame requires a playwright-utam element');
    }
    const frame = await element.element.contentFrame();
    if (!frame) {
      throw new Error('enterFrame: the given element is not an iframe/frame element');
    }
    this.frameStack.push(frame);
  }

  async exitToParentFrame(): Promise<void> {
    this.frameStack.pop();
  }

  async exitFrame(): Promise<void> {
    this.frameStack = [];
  }

  // -- Navigation API

  async back(): Promise<void> {
    await this.currentPage.goBack();
  }

  async forward(): Promise<void> {
    await this.currentPage.goForward();
  }

  // -- Window API

  private handleFor(page: Page): string {
    let handle = this.handleByPage.get(page);
    if (!handle) {
      handle = `window-${this.nextHandleId++}`;
      this.handleByPage.set(page, handle);
    }
    return handle;
  }

  getWindowHandle(): Promise<string> {
    return Promise.resolve(this.handleFor(this.currentPage));
  }

  getWindowHandles(): Promise<Set<string>> {
    return Promise.resolve(new Set(this.context.pages().map((page) => this.handleFor(page))));
  }

  async switchTo(windowHandle: string): Promise<void> {
    const target = this.context.pages().find((page) => this.handleFor(page) === windowHandle);
    if (!target) {
      throw new Error(`Can't switch to window with handle '${windowHandle}': no such window`);
    }
    this.currentPage = target;
    this.frameStack = [];
    await target.bringToFront().catch(() => undefined);
  }

  getRect(): Promise<WindowRectangle> {
    const viewport = this.currentPage.viewportSize();
    return Promise.resolve({
      x: 0,
      y: 0,
      width: viewport?.width ?? 0,
      height: viewport?.height ?? 0,
    });
  }

  async setRect(rect: WindowRectangle): Promise<void> {
    await this.currentPage.setViewportSize({ width: rect.width, height: rect.height });
  }

  async close(): Promise<void> {
    await this.currentPage.close();
    const remaining = this.context.pages();
    if (remaining.length) {
      this.currentPage = remaining[remaining.length - 1];
      this.frameStack = [];
    }
  }

  async press(key: string, options?: { text?: string }): Promise<void> {
    await this.currentPage.keyboard.press(KEY_ALIASES[key] ?? key);
    if (options?.text) {
      await this.currentPage.keyboard.type(options.text);
    }
  }

  // -- Mobile API (web-only adapter)

  setPageContextToNative(): Promise<void> {
    throw new Error('setPageContextToNative is supported only for mobile automation');
  }

  setPageContextToWebView(_title?: string): Promise<void> {
    throw new Error('setPageContextToWebView is supported only for mobile automation');
  }

  setPageContext(_contextType: MobileContextType): Promise<void> {
    return Promise.resolve();
  }

  isNativeContext(): Promise<boolean> {
    return Promise.resolve(false);
  }

  getPageContext(): Promise<string | null> {
    throw new Error('getPageContext is supported only for mobile automation');
  }
}

/** Unpack a JSHandle to an in-page array of elements into ElementHandles, in order. */
async function unpackElementArray(arrayHandle: JSHandle): Promise<DomElementHandle[]> {
  const properties = await arrayHandle.getProperties();
  await arrayHandle.dispose();
  const found: Array<[number, DomElementHandle]> = [];
  for (const [key, value] of properties) {
    const element = value.asElement() as DomElementHandle | null;
    if (element && !Number.isNaN(Number(key))) {
      found.push([Number(key), element]);
    } else {
      await value.dispose();
    }
  }
  return found.sort(([a], [b]) => a - b).map(([, element]) => element);
}
