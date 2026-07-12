import type { Page } from '@playwright/test';
import { frontdoorUrl, OrgConnection } from './org.js';

export interface WaitForReadyOptions {
  /** Overall timeout in ms (default 30000). */
  timeout?: number;
  /** How long spinners must stay absent to consider the page settled (default 400ms). */
  settleMs?: number;
}

/**
 * Lightning-aware helpers bound to a Playwright page. Complements UTAM page
 * objects with the org-level chores: session establishment, URL navigation,
 * waiting out Lightning's spinners, and toast assertions.
 */
export class SalesforcePage {
  constructor(
    readonly page: Page,
    readonly org: OrgConnection
  ) {}

  /**
   * Establish a browser session via frontdoor.jsp using the CLI access token,
   * then wait for Lightning to render.
   */
  async login(startUrl = '/lightning/page/home'): Promise<void> {
    await this.page.goto(frontdoorUrl(this.org, startUrl), { waitUntil: 'domcontentloaded' });
    // frontdoor.jsp chains several redirects before Lightning renders.
    await this.page.waitForURL(/\/(lightning|one)\//, { timeout: 60_000 });
    await this.waitForReady();
  }

  /** Navigate to an org-relative path, e.g. '/lightning/o/Account/list'. */
  async goToPath(path: string): Promise<void> {
    await this.page.goto(new URL(path, this.org.instanceUrl).href, {
      waitUntil: 'domcontentloaded',
    });
    await this.waitForReady();
  }

  /** Open a record page: /lightning/r/{object}/{id}/{action}. */
  async goToRecord(
    objectApiName: string,
    recordId: string,
    action: 'view' | 'edit' = 'view'
  ): Promise<void> {
    await this.goToPath(`/lightning/r/${objectApiName}/${recordId}/${action}`);
  }

  /** Open an object home page: /lightning/o/{object}/{page}. */
  async goToObjectHome(objectApiName: string, pageName = 'list'): Promise<void> {
    await this.goToPath(`/lightning/o/${objectApiName}/${pageName}`);
  }

  /** Open an app by its developer name via /lightning/app/{appId-or-devName}. */
  async goToApp(appDeveloperName: string): Promise<void> {
    await this.goToPath(`/lightning/app/${appDeveloperName}`);
  }

  /**
   * Wait until the Lightning shell has rendered and no spinner has been
   * visible for `settleMs`. Lightning renders through several async passes,
   * so a single load event is not a reliable ready signal.
   */
  async waitForReady(options?: WaitForReadyOptions): Promise<void> {
    const timeout = options?.timeout ?? 30_000;
    const settleMs = options?.settleMs ?? 400;
    const deadline = Date.now() + timeout;
    await this.page.waitForLoadState('load', { timeout });
    let settledSince: number | null = null;
    for (;;) {
      // Treat a destroyed execution context (in-flight navigation) as "busy".
      const busy = await this.page
        .evaluate(() => {
          const spinners = document.querySelectorAll<HTMLElement>(
            '.slds-spinner, lightning-spinner, .loadingIndicator, .auraLoadingBox'
          );
          return [...spinners].some((spinner) => {
            const rect = spinner.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && spinner.checkVisibility?.() !== false;
          });
        })
        .catch(() => true);
      const now = Date.now();
      if (!busy) {
        settledSince ??= now;
        if (now - settledSince >= settleMs) {
          return;
        }
      } else {
        settledSince = null;
      }
      if (now > deadline) {
        throw new Error(`Lightning page did not settle within ${timeout}ms`);
      }
      await this.page.waitForTimeout(100);
    }
  }

  /**
   * Wait for a Lightning toast and return its message text.
   * Playwright's shadow-piercing locators reach into the notification shadow DOM.
   */
  async waitForToast(options?: { timeout?: number }): Promise<string> {
    const toast = this.page.locator('.slds-notify_toast, .slds-notify--toast').first();
    await toast.waitFor({ state: 'visible', timeout: options?.timeout ?? 15_000 });
    const message = toast.locator('.toastMessage, .slds-notify__content').first();
    return (await message.innerText()).trim();
  }
}
