import { runSfJson } from './org.js';

interface SoqlResult<T> {
  result: {
    records: T[];
    totalSize: number;
    done: boolean;
  };
}

interface CreateRecordResult {
  result: { id: string; success: boolean };
}

/** Run a SOQL query through the sf CLI. Handy for assertions and test-data lookups. */
export async function soql<T = Record<string, unknown>>(
  query: string,
  targetOrg?: string
): Promise<T[]> {
  const args = ['data', 'query', '--query', query];
  if (targetOrg) {
    args.push('--target-org', targetOrg);
  }
  const { result } = await runSfJson<SoqlResult<T>>(args);
  return result.records;
}

/** Create a record through the sf CLI (API, not UI) — fast test-data seeding. */
export async function createRecord(
  sobject: string,
  values: Record<string, string | number | boolean>,
  targetOrg?: string
): Promise<string> {
  const fieldValues = Object.entries(values)
    .map(([field, value]) => `${field}='${String(value).replace(/'/g, "\\'")}'`)
    .join(' ');
  const args = ['data', 'create', 'record', '--sobject', sobject, '--values', fieldValues];
  if (targetOrg) {
    args.push('--target-org', targetOrg);
  }
  const { result } = await runSfJson<CreateRecordResult>(args);
  return result.id;
}

/** Delete a record through the sf CLI. */
export async function deleteRecord(
  sobject: string,
  recordId: string,
  targetOrg?: string
): Promise<void> {
  const args = ['data', 'delete', 'record', '--sobject', sobject, '--record-id', recordId];
  if (targetOrg) {
    args.push('--target-org', targetOrg);
  }
  await runSfJson(args);
}
