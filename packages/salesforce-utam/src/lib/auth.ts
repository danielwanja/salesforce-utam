import { chromium } from '@playwright/test';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { frontdoorUrl, getOrgConnection } from './org.js';

export interface StorageStateOptions {
  /** Org alias or username; omit for the CLI's default org. */
  targetOrg?: string;
  /** Where to write the storage state file (default `.auth/<org>.json`). */
  path?: string;
  /** Reuse an existing storage state file younger than this many minutes (default 60). */
  maxAgeMinutes?: number;
}

/**
 * Produce a Playwright storage-state file with an authenticated Salesforce
 * session, for use in `playwright.config.ts`:
 *
 * ```ts
 * // global-setup.ts
 * export default async () => { await salesforceStorageState({ targetOrg: 'my-org' }); };
 * // playwright.config.ts -> use: { storageState: '.auth/my-org.json' }
 * ```
 *
 * The session is established through frontdoor.jsp using the sf CLI's access
 * token — no password ever reaches the test code.
 */
export async function salesforceStorageState(options?: StorageStateOptions): Promise<string> {
  const targetOrg = options?.targetOrg;
  const statePath = resolve(options?.path ?? `.auth/${targetOrg ?? 'default'}.json`);
  const maxAgeMs = (options?.maxAgeMinutes ?? 60) * 60_000;

  const existing = await stat(statePath).catch(() => null);
  if (existing && Date.now() - existing.mtimeMs < maxAgeMs) {
    return statePath;
  }

  const connection = await getOrgConnection(targetOrg);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(frontdoorUrl(connection, '/lightning/page/home'), {
      waitUntil: 'domcontentloaded',
    });
    // Any /lightning URL means the session cookie is set and redirects are done.
    await page.waitForURL(/\/lightning\//, { timeout: 60_000 });
    await mkdir(dirname(statePath), { recursive: true });
    await context.storageState({ path: statePath });
  } finally {
    await browser.close();
  }
  return statePath;
}
