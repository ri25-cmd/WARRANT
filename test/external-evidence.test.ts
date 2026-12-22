/** Confluence and GitHub evidence: link parsing, and the engine reacting to a page edit or a merge. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('@forge/api', () => ({ default: {}, route: () => '' }));
vi.mock('../src/store', () => ({ getMeta: async () => null, setMeta: async () => {} }));
import { normalizeRef, fieldsFor, isExternal } from '../src/sources';
import { Assumption, EvidenceProvider, Model, evaluateAll, gatherFacts, snapshotFor } from '../src/engine';

describe('pasting a link', () => {
  it.each([
    ['https://acme.atlassian.net/wiki/spaces/ENG/pages/98765/J3+Actuator+Spec', 'confluence:98765'],
    ['https://acme.atlassian.net/wiki/pages/viewpage.action?pageId=4242', 'confluence:4242'],
    ['confluence:55', 'confluence:55'],
    ['https://github.com/acme/rover-fw/pull/128', 'github:acme/rover-fw#128'],
    ['https://github.com/acme/rover-fw/issues/7', 'github:acme/rover-fw#7'],
    ['https://github.com/acme/rover-fw/tree/release-2', 'github:acme/rover-fw@release-2'],
    ['https://github.com/acme/rover-fw/blob/main/specs/j3-actuator.md', 'github:acme/rover-fw@main:specs/j3-actuator.md'],
    ['https://github.com/acme/rover-fw', 'github:acme/rover-fw@HEAD'],
  ])('%s → %s', (input, id) => {
    expect(normalizeRef(input)).toBe(id);
    expect(isExternal(id)).toBe(true);
  });
  it('ignores Jira keys and nonsense', () => {
    expect(normalizeRef('KLR-12')).toBeNull();
    expect(normalizeRef('https://example.com/x')).toBeNull();
    expect(isExternal('KLR-12')).toBe(false);
  });
  it('offers the right things to check for each source', () => {
    expect(fieldsFor('confluence:1').map((f) => f.id)).toEqual(['body', 'version', 'title', 'status']);
    expect(fieldsFor('github:a/b#1').map((f) => f.id)).toContain('merged');
    expect(fieldsFor('github:a/b@main:x.md')[0]).toMatchObject({ id: 'commit', name: 'Latest commit to this file' });
  });
});

describe('the engine with outside evidence', () => {
  const doc = (t: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
  const spec = 'J3 actuator shall survive 500 thermal cycles between minus 40 and plus 85 degrees Celsius without loss of preload.';
  const world: Record<string, Record<string, unknown>> = {
    'confluence:98765': { body: doc(spec), version: 4 },
    'github:acme/rover-fw#128': { merged: 'true', state: 'closed' },
  };
  const router: EvidenceProvider = {
    name: 'fake',
    async getFields(id, fields) { return world[id] ? { values: Object.fromEntries(fields.map((f) => [f, world[id][f]])) } : { error: 'gone' }; },
    async count() { return 0; },
  };
  const checks: Assumption[] = [
    { id: 'spec', decisionId: 'D', kind: 'PIN', label: 'Actuator spec page not edited', issueKey: 'confluence:98765', field: 'body', tolerance: 0 },
    { id: 'pr', decisionId: 'D', kind: 'THRESHOLD', label: 'Firmware PR merged', issueKey: 'github:acme/rover-fw#128', field: 'merged', op: 'eq', expected: 'true' },
  ];
  const model: Model = { decisions: [{ id: 'D', issueKey: 'KLR-17', title: 'Release PO' }], assumptions: checks, approvals: [] };

  it('valid while the page and PR are as signed; needs review when the spec page is edited', async () => {
    const f0 = await gatherFacts(checks, router, '2026-12-22');
    model.approvals.push({ id: 'a', decisionId: 'D', approverAccountId: 'u', approverName: 'Priya', approvedAt: '2026-12-22T10:00:00Z', snapshot: snapshotFor('D', model, f0, {}) });
    expect(evaluateAll(model, f0).D.state).toBe('WARRANTED');

    world['confluence:98765'].body = doc(spec.replace('500', '300'));
    const ev = evaluateAll(model, await gatherFacts(checks, router, '2026-12-22')).D;
    expect(ev.state).toBe('STALE');
    expect(ev.results.find((r) => r.assumptionId === 'spec')!.reason).toMatch(/Text edited .*300 thermal cycles/);
  });

  it('a deleted page makes the sign-off "can’t check", not silently valid', async () => {
    const m2: Model = { ...model, assumptions: [checks[1]], approvals: [] };
    const f = await gatherFacts([checks[1]], router, '2026-12-22');
    m2.approvals.push({ id: 'b', decisionId: 'D', approverAccountId: 'u', approverName: 'Priya', approvedAt: '2026-12-22T10:00:00Z', snapshot: snapshotFor('D', m2, f, {}) });
    delete world['github:acme/rover-fw#128'];
    expect(evaluateAll(m2, await gatherFacts([checks[1]], router, '2026-12-22')).D.state).toBe('UNVERIFIABLE');
  });
});
