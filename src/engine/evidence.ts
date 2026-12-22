import type { Assumption, Facts } from './types';
import { canonicalize } from './values';
import { requiredEvidence } from './evaluate';

/**
 * Where facts come from. Jira is the first provider; Confluence, GitHub or any other system
 * can be added by implementing these two operations. The engine never calls a network itself.
 */
export interface EvidenceProvider {
  /** Short name used in messages, e.g. "Jira". */
  name: string;
  /** Raw values of the requested fields of one resource (an issue, a page…), or why they can't be read. */
  getFields(resourceId: string, fields: string[]): Promise<{ values: Record<string, unknown> } | { error: string }>;
  /** Exact number of resources a query matches. Throws with a readable message if the query is rejected. */
  count(query: string): Promise<number>;
}

/** Collect every fact the given checks need from a provider, turning failures into readable errors. */
export async function gatherFacts(assumptions: Assumption[], provider: EvidenceProvider, today: string, batch = 8): Promise<Facts & { errors: Record<string, string> }> {
  const { issueFields, jqls } = requiredEvidence(assumptions);
  const issues: Facts['issues'] = {};
  const jqlCounts: Facts['jqlCounts'] = {};
  const errors: Record<string, string> = {};

  const entries = Object.entries(issueFields);
  for (let i = 0; i < entries.length; i += batch) {
    await Promise.all(entries.slice(i, i + batch).map(async ([key, fields]) => {
      try {
        const r = await provider.getFields(key, fields);
        if ('error' in r) { errors[key] = r.error; return; }
        issues[key] = Object.fromEntries(fields.map((f) => [f, canonicalize(r.values[f], f)]));
      } catch (e) {
        errors[key] = e instanceof Error ? e.message : String(e);
      }
    }));
  }
  for (const q of jqls) {
    try {
      jqlCounts[q] = await provider.count(q);
    } catch (e) {
      errors[`jql:${q}`] = e instanceof Error ? e.message : String(e);
    }
  }
  return { issues, jqlCounts, errors, today };
}
