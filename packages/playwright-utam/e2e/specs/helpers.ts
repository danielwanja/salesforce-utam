import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** file:// URL for a page in the fixtures directory. */
export function fixtureUrl(name: string): string {
  return pathToFileURL(join(here, '..', 'fixtures', name)).href;
}
