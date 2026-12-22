/** Any system can supply facts by implementing EvidenceProvider; the engine never touches the network. */
import { describe, expect, it } from 'vitest';
import { Assumption, EvidenceProvider, evaluateAll, gatherFacts } from '../src/engine';

const checks: Assumption[] = [
  { id: 'a', decisionId: 'D', kind: 'DATE_ORDER', label: 'parts before test', issueKey: 'P-1', field: 'duedate', refIssueKey: 'P-2', refField: 'duedate', bufferDays: 5 },
  { id: 'b', decisionId: 'D', kind: 'JQL_COUNT', label: 'no open defects', jql: 'open defects', op: 'eq', expected: 0 },
  { id: 'c', decisionId: 'D', kind: 'THRESHOLD', label: 'gone', issueKey: 'P-9', field: 'status', op: 'eq', expected: 'any done' },
];

const fake = (data: Record<string, Record<string, unknown>>, counts: Record<string, number>): EvidenceProvider => ({
  name: 'Fake',
  async getFields(id, fields) {
    if (!data[id]) return { error: `${id} not found or not visible` };
    return { values: Object.fromEntries(fields.map((f) => [f, data[id][f]])) };
  },
  async count(q) {
    if (!(q in counts)) throw new Error('Query rejected');
    return counts[q];
  },
});

describe('EvidenceProvider', () => {
  it('collects exactly the needed facts and turns failures into readable errors', async () => {
    const f = await gatherFacts(checks, fake({ 'P-1': { duedate: '2027-01-01' }, 'P-2': { duedate: '2027-01-20' } }, { 'open defects': 0 }), '2026-12-22');
    expect(f.issues['P-1'].duedate).toMatchObject({ t: 'date', v: '2027-01-01' });
    expect(f.jqlCounts['open defects']).toBe(0);
    expect(f.errors['P-9']).toMatch(/not found/);
    expect(f.today).toBe('2026-12-22');
    const ev = evaluateAll({ decisions: [{ id: 'D', issueKey: 'K-1', title: 'x' }], assumptions: checks, approvals: [] }, f).D;
    expect(ev.results.find((r) => r.assumptionId === 'a')!.status).toBe('HOLDS');
    expect(ev.results.find((r) => r.assumptionId === 'c')!.status).toBe('UNKNOWN'); // not signed yet → unknown, never "passes"
  });

  it('a rejected query is reported, not counted as zero', async () => {
    const f = await gatherFacts(checks, fake({}, {}), '2026-12-22');
    expect(f.jqlCounts['open defects']).toBeUndefined();
    expect(f.errors['jql:open defects']).toBe('Query rejected');
  });
});
