# salesforce-utam

**UTAM page objects on Playwright.** Test Salesforce Lightning pages and components with
[Playwright](https://playwright.dev) using Salesforce's official
[UTAM](https://developer.salesforce.com/docs/platform/utam) page-object model — including
the 1,600+ page objects Salesforce publishes in
[`salesforce-pageobjects`](https://www.npmjs.com/package/salesforce-pageobjects).

UTAM's JavaScript runtime officially supports only WebdriverIO. This monorepo closes that gap:

- **`packages/playwright-utam`** — a Playwright implementation of `@utam/core`'s
  `Driver`/`Element` contracts. Because compiled UTAM page objects depend only on those
  contracts, every official Salesforce page object — and anything you compile from your own
  `.utam.json` with the standard `utam` compiler — runs on Playwright unchanged.
- **`packages/salesforce-utam`** — the Salesforce layer on top: passwordless org auth via
  the `sf` CLI (frontdoor.jsp + storage state), Lightning-aware fixtures and navigation,
  toast/spinner helpers, and CLI-backed test-data seeding.
- **`apps/recipes`** — runnable examples against a real org.

```ts
import { test, expect } from 'salesforce-utam';
import HighlightsPanel from 'salesforce-pageobjects/force/pageObjects/highlightsPanel';

test('reads a record page through official Salesforce page objects', async ({ sf, utam }) => {
  await sf.goToRecord('Account', accountId);                 // logged in via sf CLI, no password in code
  const highlights = await utam.load(HighlightsPanel);       // official UTAM page object, on Playwright
  expect(await highlights.getPrimaryField()).toContain('Acme');
});
```

## Why UTAM + Playwright

- **Shadow DOM, modeled not hacked.** Lightning web components nest shadow roots deeply.
  UTAM page objects declare those boundaries; the adapter traverses them exactly as
  Salesforce's own page objects specify — no brittle deep selectors.
- **Salesforce maintains the page objects.** When Salesforce ships UI changes, updated page
  objects arrive via `npm update salesforce-pageobjects`, not via your selector rewrites.
- **Playwright's runner.** Parallelism, traces, retries, HTML reports, and first-class
  TypeScript — none of which the WebdriverIO-only UTAM stack gives you.

## Quick start

```bash
npm install
npx playwright install chromium

# adapter test suite — no Salesforce org required
npx nx e2e playwright-utam

# recipes against a real org (requires sf CLI auth):
sf org login web --alias my-org
SF_TARGET_ORG=my-org npx nx e2e recipes
```

## Authenticating tests

No credentials live in test code. The `sf` fixture resolves an access token from the
Salesforce CLI (`sf org display`) and establishes the browser session through
`frontdoor.jsp` — the same mechanism as `sf org open`:

```ts
import { test } from 'salesforce-utam';

test.use({ sfOptions: { targetOrg: 'my-scratch-org' } });

test('home', async ({ sf, page }) => {
  // already logged in; sf.goToPath / goToRecord / goToObjectHome / waitForToast ...
});
```

For suite-wide sessions, generate a storage state once in a Playwright setup project via
`salesforceStorageState({ targetOrg })` and reference it from `use.storageState`.

## Using your own page objects

Author `.utam.json` page objects for your LWCs (see the
[JSON grammar reference](https://developer.salesforce.com/docs/platform/utam/references/utam-grammar/grammar.html))
and compile them with the official compiler:

```bash
npx utam -c utam.config.json
```

The compiler also supports the zero-flag conventions from the
[official JavaScript guide](https://developer.salesforce.com/docs/platform/utam/guide/js-guide.html):
put page objects in `__utam__` folders and either add a `utam.config.js` at the project
root (auto-detected, so plain `npx utam` works) or a `"utam"` key in `package.json`.

The generated classes import `@utam/core` only, so they load through the same
`utam.load(...)` call. See [packages/playwright-utam/e2e](packages/playwright-utam/e2e)
for a complete example (JSON source → compiler → Playwright test).

## Finding Salesforce page objects

Discovering which official page object matches a piece of Lightning UI is the most common
newcomer question. Three approaches:

- **[UTAM browser extension](https://developer.salesforce.com/docs/platform/utam/guide/browser-extension.html)** —
  inspect a Lightning page and see which published page objects match each element.
- **Grep the shipped JSON sources.** The npm package includes every page object's
  `.utam.json` source: search `node_modules/salesforce-pageobjects/dist/**/*.utam.json`
  for a CSS selector or component tag you see in devtools (e.g. `lightning-combobox`),
  and the matching file name is the page object to import.
- **Browse the full inventory.** Salesforce publishes the complete API reference only as
  the Maven `salesforce-pageobjects` javadoc jar (classes and methods are identical in
  JavaScript) — see
  [Test Salesforce Applications](https://developer.salesforce.com/docs/platform/utam/guide/test-sf-applications.html).
  The TypeScript declarations in the npm package give the same signatures in your editor.

## Documented UTAM patterns, tested

The adapter's e2e suite covers every pattern in the official UTAM guides — org-free,
against local shadow-DOM fixture pages:

| Official guide topic | Covered by |
| --- | --- |
| Shadow DOM boundaries, filters, compose | [accordion.spec.ts](packages/playwright-utam/e2e/specs/accordion.spec.ts), [todo.spec.ts](packages/playwright-utam/e2e/specs/todo.spec.ts) |
| Frames | [frame.spec.ts](packages/playwright-utam/e2e/specs/frame.spec.ts) |
| Slots & containers (incl. default container) | [container.spec.ts](packages/playwright-utam/e2e/specs/container.spec.ts) |
| Draggable actions | [drag.spec.ts](packages/playwright-utam/e2e/specs/drag.spec.ts) |
| Handle stale elements | [stale.spec.ts](packages/playwright-utam/e2e/specs/stale.spec.ts) |
| Page object load interception (`beforeLoad`) | [before-load.spec.ts](packages/playwright-utam/e2e/specs/before-load.spec.ts) |

## Repository layout

| Path | What it is |
| --- | --- |
| [packages/playwright-utam](packages/playwright-utam) | Generic UTAM-on-Playwright adapter (`Driver`, `Element`, loader, `test` fixture) |
| [packages/salesforce-utam](packages/salesforce-utam) | Salesforce auth, fixtures, navigation, toast and data helpers |
| [apps/recipes](apps/recipes) | Example specs against a real org |
| [sfdx](sfdx) | Minimal sfdx project for scratch-org creation |

## Development

```bash
npx nx run-many -t build test lint   # everything except org-dependent suites
npx nx e2e playwright-utam           # adapter e2e vs local shadow-DOM fixtures
```

`salesforce-pageobjects` is Salesforce-licensed; it is consumed as a regular npm
dependency and never vendored. Our packages are MIT.
