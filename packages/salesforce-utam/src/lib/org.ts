import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Connection details for an authenticated Salesforce org, as reported by the sf CLI. */
export interface OrgConnection {
  accessToken: string;
  instanceUrl: string;
  username: string;
  orgId: string;
  alias?: string;
}

interface SfOrgDisplayResult {
  status: number;
  result: {
    accessToken: string;
    instanceUrl: string;
    username: string;
    id: string;
    alias?: string;
    connectedStatus?: string;
  };
}

/**
 * Run an sf CLI command and parse its JSON output.
 * Requires the Salesforce CLI (`npm install --global @salesforce/cli`).
 */
export async function runSfJson<T>(args: string[]): Promise<T> {
  try {
    const { stdout } = await execFileAsync('sf', [...args, '--json'], {
      maxBuffer: 50 * 1024 * 1024,
    });
    return JSON.parse(stdout) as T;
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string };
    if (err.code === 'ENOENT') {
      throw new Error(
        "Salesforce CLI not found. Install it with 'npm install --global @salesforce/cli' " +
          "and authenticate with 'sf org login web'."
      );
    }
    // sf exits non-zero but still prints JSON diagnostics on stdout.
    if (err.stdout) {
      try {
        const parsed = JSON.parse(err.stdout) as { message?: string; name?: string };
        throw new Error(`sf ${args.join(' ')} failed: ${parsed.message ?? err.stdout}`);
      } catch (parseError) {
        if (parseError instanceof SyntaxError) {
          throw new Error(`sf ${args.join(' ')} failed: ${err.stderr || err.stdout}`);
        }
        throw parseError;
      }
    }
    throw error;
  }
}

/**
 * Resolve the access token and instance URL for an authenticated org via
 * `sf org display`. The CLI refreshes expired tokens automatically, so the
 * returned token is ready to use.
 *
 * @param targetOrg org alias or username; omit to use the CLI's default org
 */
export async function getOrgConnection(targetOrg?: string): Promise<OrgConnection> {
  const args = ['org', 'display'];
  if (targetOrg) {
    args.push('--target-org', targetOrg);
  }
  const { result } = await runSfJson<SfOrgDisplayResult>(args);
  if (!result?.accessToken || !result?.instanceUrl) {
    throw new Error(
      `Could not resolve credentials for org '${targetOrg ?? '(default)'}' — ` +
        "authenticate it first with 'sf org login web'."
    );
  }
  return {
    accessToken: result.accessToken,
    instanceUrl: result.instanceUrl.replace(/\/$/, ''),
    username: result.username,
    orgId: result.id,
    alias: result.alias,
  };
}

/**
 * Build a frontdoor.jsp URL that establishes a browser session from the CLI's
 * access token — the same mechanism `sf org open` uses. No password is involved.
 *
 * @param startUrl org-relative path to land on after login (e.g. '/lightning/page/home')
 */
export function frontdoorUrl(connection: OrgConnection, startUrl?: string): string {
  const url = new URL('/secur/frontdoor.jsp', connection.instanceUrl);
  url.searchParams.set('sid', connection.accessToken);
  if (startUrl) {
    url.searchParams.set('retURL', startUrl);
  }
  return url.href;
}
