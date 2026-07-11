import type { DriverConfig } from '@utam/core';

/**
 * Timeouts (in milliseconds) governing UTAM waits.
 *
 * - `explicitTimeout` — used by `waitFor` and page-object `beforeLoad` waits.
 * - `implicitTimeout` — used when locating elements (`findElement`/`findElements`).
 * - `pollingInterval` — delay between condition re-evaluations.
 */
export type PlaywrightDriverConfig = Pick<
  DriverConfig,
  'explicitTimeout' | 'implicitTimeout' | 'pollingInterval'
>;

export interface UtamPlaywrightOptions {
  driverConfig?: PlaywrightDriverConfig;
  /** Dependency-injection config paths, forwarded to the UTAM loader. */
  injectionConfigs?: string[];
}

export const DEFAULT_DRIVER_CONFIG: Required<PlaywrightDriverConfig> = {
  explicitTimeout: 20_000,
  implicitTimeout: 5_000,
  pollingInterval: 200,
};
