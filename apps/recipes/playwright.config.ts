import { defineConfig } from '@playwright/test';

/**
 * Recipes run against a real Salesforce org. Select the org with
 * SF_TARGET_ORG=<alias-or-username> (defaults to the sf CLI's default org).
 */
export default defineConfig({
  testDir: './specs',
  timeout: 90_000,
  // Salesforce sessions are per-org; keep workers modest to avoid API churn.
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    viewport: { width: 1536, height: 960 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Lightning pages ship a strict CSP; UTAM script evaluation is exempt in
    // Chromium, but bypassing CSP keeps Firefox/WebKit on the table.
    bypassCSP: true,
  },
});
