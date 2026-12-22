import { describe, expect, it } from 'vitest';
import {
  Approval, Assumption, Decision, Facts, Model, canonicalize, compare, dateValue, evaluateAll,
  fingerprint, numberValue, requiredEvidence, sameValue, shiftedDate, snapshotFor, stringValue, whatIf,
  applyOverrides, dependencyOrder,
} from '../src/engine';

// ---------- fixture: a small hardware program --------------------------------------------
const decisions: Decision[] = [
  { id: 'D1', issueKey: 'KST-1', title: 'Adopt Rev C harmonic drive for J3 actuator' },
  { id: 'D2', issueKey: 'KST-2', title: 'Proceed to J3 qualification testing' },
  { id: 'D3', issueKey: 'KST-3', title: 'Freeze arm mass budget for CDR' },
];
const JQL_NCR = 'project = KST AND labels = ncr AND component = J3 AND statusCategory != Done';
const assumptions: Assumption[] = [
  { id: 'A1', decisionId: 'D1', kind: 'DATE_ORDER', label: 'Supplier delivers ≥14 d before qual start',
    issueKey: 'SUP-12', field: 'duedate', refIssueKey: 'QT-7', refField: 'duedate', bufferDays: 14 },
  { id: 'A2', decisionId: 'D1', kind: 'JQL_COUNT', label: 'No open J3 nonconformances', jql: JQL_NCR, op: 'eq', expected: 0 },
  { id: 'A3', decisionId: 'D1', kind: 'PIN', label: 'Unit cost as quoted', issueKey: 'SUP-12', field: 'customfield_cost', tolerance: 50 },
  { id: 'A4', decisionId: 'D2', kind: 'DEPENDS_ON', label: 'Rev C adoption valid', upstreamDecisionId: 'D1' },
  { id: 'A5', decisionId: 'D2', kind: 'THRESHOLD', label: 'Test rig ready', issueKey: 'RIG-2', field: 'status', op: 'eq', expected: 'Done' },
  { id: 'A6', decisionId: 'D3', kind: 'DEPENDS_ON', label: 'Rev C adoption valid (strict)', upstreamDecisionId: 'D1', tolerateUpstreamDrift: false },
  { id: 'A7', decisionId: 'D3', kind: 'THRESHOLD', label: 'Arm mass ≤ 4.2 kg', issueKey: 'KST-9', field: 'customfield_mass', op: 'lte', expected: 4.2 },
];

const baseFacts = (): Facts => ({
  issues: {
    'SUP-12': { duedate: dateValue('2027-02-03'), customfield_cost: numberValue(1840) },
    'QT-7': { duedate: dateValue('2027-03-01') },
    'RIG-2': { status: { t: 'status', v: '10002', display: 'Done', category: 'done' } },
    'KST-9': { customfield_mass: numberValue(4.05) },
  },
  jqlCounts: { [JQL_NCR]: 0 },
});

const approve = (model: Model, facts: Facts, decisionId: string, who: string, at: string): Approval => {
  const states = Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
  return {
    id: `${decisionId}-${who}-${at}`, decisionId, approverAccountId: who, approverName: who, approvedAt: at,
    snapshot: snapshotFor(decisionId, model, facts, states),
  };
};

const approvedModel = () => {
  const facts = baseFacts();
  const model: Model = { decisions, assumptions, approvals: [] };
  model.approvals.push(approve(model, facts, 'D1', 'priya', '2026-12-09T10:00:00Z'));
  model.approvals.push(approve(model, facts, 'D1', 'marco', '2026-12-09T11:00:00Z'));
  model.approvals.push(approve(model, facts, 'D2', 'priya', '2026-12-10T10:00:00Z'));
  model.approvals.push(approve(model, facts, 'D3', 'lena', '2026-12-10T12:00:00Z'));
  return { model, facts };
};

// ---------- values ---------------------------------------------------------------------------
describe('canonicalize', () => {
  it('handles dates, datetimes, numbers, status, users, lists, options', () => {
    expect(canonicalize('2027-02-03')).toMatchObject({ t: 'date', v: '2027-02-03', display: '3 Feb 2027' });
    expect(canonicalize('2027-02-03T10:00:00.000+0000')).toMatchObject({ t: 'date', v: '2027-02-03' });
    expect(canonicalize(4.2)).toMatchObject({ t: 'number', v: 4.2 });
    expect(canonicalize('12.5')).toMatchObject({ t: 'number', v: 12.5 });
    expect(canonicalize({ id: '3', name: 'In Progress', statusCategory: { key: 'indeterminate' } }, 'status'))
      .toMatchObject({ t: 'status', v: '3', display: 'In Progress', category: 'indeterminate' });
    expect(canonicalize({ accountId: 'abc', displayName: 'Priya' })).toMatchObject({ t: 'user', v: 'abc' });
    expect(canonicalize(['b', 'a'])).toMatchObject({ t: 'list', v: ['a', 'b'] });
    expect(canonicalize({ value: 'High', id: '1' })).toMatchObject({ t: 'string', v: 'High' });
    expect(canonicalize(null).t).toBe('missing');
    expect(canonicalize('KST-12 summary 2027', 'summary').t).toBe('string');
  });
  it('compares with operators and types', () => {
    expect(compare(numberValue(4.3), 'lte', numberValue(4.2))).toBe(false);
    expect(compare(dateValue('2027-02-03'), 'lt', dateValue('2027-03-01'))).toBe(true);
    expect(compare(canonicalize(['ncr', 'j3']), 'contains', stringValue('NCR'))).toBe(true);
    expect(compare(canonicalize(null), 'eq', numberValue(1))).toBeNull();
    // status compared by id or name, case-insensitive
    expect(sameValue({ t: 'status', v: '10002', display: 'Done' }, { t: 'status', v: 'done', display: 'done' })).toBe(true);
  });
  it('fingerprint is stable under key order', () => {
    expect(fingerprint({ a: 1, b: { c: 2, d: 3 } })).toBe(fingerprint({ b: { d: 3, c: 2 }, a: 1 }));
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
  });
});

// ---------- evaluation -----------------------------------------------------------------------
describe('evaluateAll', () => {
  it('reports PENDING before sign-off, WARRANTED after', () => {
    const facts = baseFacts();
    const pending = evaluateAll({ decisions, assumptions, approvals: [] }, facts);
    expect(pending.D1.state).toBe('PENDING');
    const { model } = approvedModel();
    const ev = evaluateAll(model, facts);
    expect(ev.D1.state).toBe('WARRANTED');
    expect(ev.D2.state).toBe('WARRANTED');
    expect(ev.D3.state).toBe('WARRANTED');
    expect(ev.D1.activeApprovals).toHaveLength(2);
  });

  it('scenario 1 — supplier slip breaks cross-issue date order: D1 STALE, D2 + D3 BLOCKED', () => {
    const { model, facts } = approvedModel();
    facts.issues['SUP-12'].duedate = dateValue('2027-03-17');
    const ev = evaluateAll(model, facts);
    expect(ev.D1.state).toBe('STALE');
    const a1 = ev.D1.results.find((r) => r.assumptionId === 'A1')!;
    expect(a1.status).toBe('FAILS');
    expect(a1.reason).toMatch(/16 days after instead of 14 days before — 30 days short/);
    expect(ev.D1.supersededApprovalIds).toHaveLength(2);
    expect(ev.D2.state).toBe('BLOCKED');
    expect(ev.D3.state).toBe('BLOCKED');
  });

  it('scenario 2 — aggregate JQL condition: one reopened NCR invalidates D1', () => {
    const { model, facts } = approvedModel();
    facts.jqlCounts[JQL_NCR] = 1;
    const ev = evaluateAll(model, facts);
    expect(ev.D1.state).toBe('STALE');
    expect(ev.D1.results.find((r) => r.assumptionId === 'A2')!.reason).toMatch(/Is 1 — must be = 0/);
  });

  it('scenario 3 — selective invalidation: drift within tolerance blocks only strict dependents', () => {
    const { model, facts } = approvedModel();
    facts.issues['SUP-12'].customfield_cost = numberValue(1870); // +30 within ±50
    const ev = evaluateAll(model, facts);
    expect(ev.D1.state).toBe('DRIFTED');
    expect(ev.D1.results.find((r) => r.assumptionId === 'A3')!.reason).toMatch(/1840 → 1870 \(\+30\).*±50/);
    expect(ev.D2.state).toBe('WARRANTED'); // tolerates upstream drift
    expect(ev.D3.state).toBe('BLOCKED');   // strict dependency
  });

  it('PIN beyond tolerance is STALE', () => {
    const { model, facts } = approvedModel();
    facts.issues['SUP-12'].customfield_cost = numberValue(2100);
    expect(evaluateAll(model, facts).D1.state).toBe('STALE');
  });

  it('date drift that still satisfies the condition is DRIFTED with slack shown', () => {
    const { model, facts } = approvedModel();
    facts.issues['SUP-12'].duedate = dateValue('2027-02-10'); // slack 26-14=12 → 5
    const ev = evaluateAll(model, facts);
    expect(ev.D1.state).toBe('DRIFTED');
    expect(ev.D1.results.find((r) => r.assumptionId === 'A1')!.reason).toMatch(/Spare time went from 12 days to 5 days/);
  });

  it('missing / unreadable evidence never passes silently', () => {
    const { model, facts } = approvedModel();
    delete facts.issues['QT-7'];
    const ev = evaluateAll(model, facts);
    expect(ev.D1.state).toBe('UNVERIFIABLE');                      // never silently valid
    expect(ev.D1.headline).toMatch(/^Can’t check/);
    expect(ev.D1.toVoid.length).toBeGreaterThan(0);                // a person must check and sign off again
    expect(ev.D1.results.find((r) => r.assumptionId === 'A1')!.reason).toMatch(/QT-7 not found/);
    expect(['BLOCKED']).toContain(ev.D2.state);                    // dependents go on hold
  });

  it('a real failure together with an unreadable fact is "needs review", not "can’t check"', () => {
    const { model, facts } = approvedModel();
    delete facts.issues['QT-7'];
    facts.issues['SUP-12'].customfield_cost = numberValue(2100);
    expect(evaluateAll(model, facts).D1.state).toBe('STALE');
  });

  it('re-approval under new facts restores WARRANTED; revocation removes approval', () => {
    const { model, facts } = approvedModel();
    facts.issues['SUP-12'].customfield_cost = numberValue(2100);
    expect(evaluateAll(model, facts).D1.state).toBe('STALE');
    model.approvals.push(approve(model, facts, 'D1', 'priya', '2026-12-21T10:00:00Z'));
    model.approvals.push(approve(model, facts, 'D1', 'marco', '2026-12-21T10:05:00Z'));
    expect(evaluateAll(model, facts).D1.state).toBe('WARRANTED');
    model.approvals.forEach((a) => { if (a.decisionId === 'D3') a.revokedAt = '2026-12-21T11:00:00Z'; });
    expect(evaluateAll(model, facts).D3.state).toBe('PENDING');
  });

  it('status threshold fails when rig regresses', () => {
    const { model, facts } = approvedModel();
    facts.issues['RIG-2'].status = { t: 'status', v: '3', display: 'In Progress', category: 'indeterminate' };
    const ev = evaluateAll(model, facts);
    expect(ev.D2.state).toBe('STALE');
    expect(ev.D1.state).toBe('WARRANTED');
  });

  it('dependency cycles are detected and reported, never ok', () => {
    const cyc: Model = {
      decisions: [{ id: 'X', issueKey: 'A-1', title: 'x' }, { id: 'Y', issueKey: 'A-2', title: 'y' }],
      assumptions: [
        { id: 'c1', decisionId: 'X', kind: 'DEPENDS_ON', label: '', upstreamDecisionId: 'Y' },
        { id: 'c2', decisionId: 'Y', kind: 'DEPENDS_ON', label: '', upstreamDecisionId: 'X' },
      ],
      approvals: [],
    };
    expect([...dependencyOrder(cyc).cyclic].sort()).toEqual(['X', 'Y']);
    const ev = evaluateAll(cyc, { issues: {}, jqlCounts: {} });
    expect(ev.X.state).toBe('STALE');
    expect(ev.X.headline).toMatch(/cycle/);
  });

  it('handles a 4-level chain in dependency order regardless of input order', () => {
    const chain: Model = {
      decisions: ['D', 'C', 'B', 'A'].map((id) => ({ id, issueKey: `K-${id}`, title: id })),
      assumptions: [
        { id: 'p', decisionId: 'A', kind: 'THRESHOLD', label: '', issueKey: 'K-1', field: 'n', op: 'lte', expected: 10 },
        { id: 'b', decisionId: 'B', kind: 'DEPENDS_ON', label: '', upstreamDecisionId: 'A' },
        { id: 'c', decisionId: 'C', kind: 'DEPENDS_ON', label: '', upstreamDecisionId: 'B' },
        { id: 'd', decisionId: 'D', kind: 'DEPENDS_ON', label: '', upstreamDecisionId: 'C' },
      ],
      approvals: [],
    };
    const f: Facts = { issues: { 'K-1': { n: numberValue(5) } }, jqlCounts: {} };
    for (const id of ['A', 'B', 'C', 'D']) chain.approvals.push(approve(chain, f, id, 'u', `2026-12-0${'ABCD'.indexOf(id) + 1}T00:00:00Z`));
    expect(Object.values(evaluateAll(chain, f)).map((e) => e.state)).toEqual(['WARRANTED', 'WARRANTED', 'WARRANTED', 'WARRANTED']);
    f.issues['K-1'].n = numberValue(11);
    const ev = evaluateAll(chain, f);
    expect([ev.A.state, ev.B.state, ev.C.state, ev.D.state]).toEqual(['STALE', 'BLOCKED', 'BLOCKED', 'BLOCKED']);
  });
});

// ---------- what-if --------------------------------------------------------------------------
describe('whatIf', () => {
  it('previews the cascade without mutating facts and returns propagation paths', () => {
    const { model, facts } = approvedModel();
    const frozen = JSON.stringify(facts);
    const o = shiftedDate(facts, 'SUP-12', 'duedate', 21)!;
    const res = whatIf(model, facts, [o]);
    expect(JSON.stringify(facts)).toBe(frozen); // read-only
    const byId = Object.fromEntries(res.impacts.map((i) => [i.decisionId, i]));
    expect(byId.D1).toMatchObject({ before: 'WARRANTED', after: 'STALE', changed: true, path: ['D1'] });
    expect(byId.D2).toMatchObject({ after: 'BLOCKED', path: ['D1', 'D2'] });
    expect(byId.D3).toMatchObject({ after: 'BLOCKED', path: ['D1', 'D3'] });
  });

  it('a small slip is absorbed by the buffer — drift only; only the strict dependent is held', () => {
    const { model, facts } = approvedModel();
    const res = whatIf(model, facts, [shiftedDate(facts, 'SUP-12', 'duedate', 3)!]);
    const byId = Object.fromEntries(res.impacts.map((i) => [i.decisionId, i]));
    expect(res.impacts.filter((i) => i.after === 'STALE')).toHaveLength(0);
    expect(byId.D1.after).toBe('DRIFTED');
    expect(byId.D2.after).toBe('WARRANTED');
    expect(byId.D3).toMatchObject({ after: 'BLOCKED', path: ['D1', 'D3'] });
  });

  it('supports JQL count overrides and moving the reference date', () => {
    const { model, facts } = approvedModel();
    expect(whatIf(model, facts, [], { [JQL_NCR]: 2 }).impacts.find((i) => i.decisionId === 'D1')!.after).toBe('STALE');
    const pullIn = shiftedDate(facts, 'QT-7', 'duedate', -20)!;
    expect(whatIf(model, facts, [pullIn]).impacts.find((i) => i.decisionId === 'D1')!.after).toBe('STALE');
  });

  it('applyOverrides copies rather than mutates', () => {
    const f = baseFacts();
    const g = applyOverrides(f, [{ issueKey: 'NEW-1', field: 'duedate', value: dateValue('2027-01-01') }]);
    expect(f.issues['NEW-1']).toBeUndefined();
    expect(g.issues['NEW-1'].duedate.v).toBe('2027-01-01');
  });
});

describe('requiredEvidence', () => {
  it('collects the minimal set of issue fields and JQL queries', () => {
    const r = requiredEvidence(assumptions);
    expect(r.issueFields).toEqual({
      'SUP-12': ['customfield_cost', 'duedate'], 'QT-7': ['duedate'], 'RIG-2': ['status'], 'KST-9': ['customfield_mass'],
    });
    expect(r.jqls).toEqual([JQL_NCR]);
  });
});
