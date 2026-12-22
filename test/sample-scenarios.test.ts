/**
 * Locks every claim made in docs/DEMO_STORYBOARD.md and docs/JUDGE_INSTALLATION_GUIDE.md
 * to the exact condition set created by src/seed.ts (same offsets, buffers, tolerances).
 */
import { describe, expect, it } from 'vitest';
import { Assumption, Facts, Model, addDays, dateValue, evaluateAll, gateFrom, shiftedDate, snapshotFor, whatIf } from '../src/engine';

const T = '2026-12-21';
const JQL = 'project = "KST" AND labels = "ncr" AND labels = "j3-actuator" AND statusCategory != Done';
const decisions = ['D1', 'D2', 'D3', 'D4'].map((id) => ({ id, issueKey: `KST-${id}`, title: id }));
const conds: Assumption[] = [
  { id: 'c1', decisionId: 'D1', kind: 'DATE_ORDER', label: 'drives ≥14 d before qual', issueKey: 'SUP', field: 'duedate', refIssueKey: 'QUAL', refField: 'duedate', bufferDays: 14 },
  { id: 'c2', decisionId: 'D1', kind: 'JQL_COUNT', label: 'no open NCR', jql: JQL, op: 'eq', expected: 0 },
  { id: 'c3', decisionId: 'D1', kind: 'PIN', label: 'qual date ±7', issueKey: 'QUAL', field: 'duedate', tolerance: 7 },
  { id: 'c4', decisionId: 'D2', kind: 'DEPENDS_ON', label: 'ECO valid', upstreamDecisionId: 'D1', tolerateUpstreamDrift: true },
  { id: 'c5', decisionId: 'D2', kind: 'THRESHOLD', label: 'rig done', issueKey: 'RIG', field: 'status', op: 'eq', expected: 'any done' },
  { id: 'c6', decisionId: 'D2', kind: 'DATE_ORDER', label: 'qual ≥10 d before CDR', issueKey: 'QUAL', field: 'duedate', refIssueKey: 'CDR', refField: 'duedate', bufferDays: 10 },
  { id: 'c7', decisionId: 'D3', kind: 'DEPENDS_ON', label: 'ECO strict', upstreamDecisionId: 'D1', tolerateUpstreamDrift: false },
  { id: 'c8', decisionId: 'D3', kind: 'DEPENDS_ON', label: 'qual go', upstreamDecisionId: 'D2', tolerateUpstreamDrift: true },
  { id: 'c9', decisionId: 'D4', kind: 'DEPENDS_ON', label: 'qual go', upstreamDecisionId: 'D2', tolerateUpstreamDrift: true },
  { id: 'c10', decisionId: 'D4', kind: 'PIN', label: 'CDR fixed', issueKey: 'CDR', field: 'duedate', tolerance: 0 },
  { id: 'c11', decisionId: 'D3', kind: 'REVIEW_BY', label: 'PO sign-off valid 30 days', validDays: 30 },
];
const status = (name: string, cat: string) => ({ t: 'status' as const, v: name, display: name, category: cat });
const baseFacts = (): Facts => ({
  issues: {
    SUP: { duedate: dateValue(addDays(T, 40)) },
    QUAL: { duedate: dateValue(addDays(T, 70)) },
    RIG: { status: status('Done', 'done') },
    CDR: { duedate: dateValue(addDays(T, 85)) },
  },
  jqlCounts: { [JQL]: 0 },
  today: T,
});

function seeded() {
  const facts = baseFacts();
  const model: Model = { decisions, assumptions: conds, approvals: [] };
  for (const d of decisions) {
    const states = Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
    model.approvals.push({ id: `a${d.id}`, decisionId: d.id, approverAccountId: 'me', approverName: 'Me', approvedAt: `${T}T10:0${d.id[1]}:00Z`, snapshot: snapshotFor(d.id, model, facts, states) });
  }
  return { model, facts };
}
const states = (model: Model, facts: Facts) => Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
/** Evaluate like the live service does: persist sign-offs that broke as voided, then return states. */
function live(model: Model, facts: Facts) {
  const ev = evaluateAll(model, facts);
  for (const e of Object.values(ev)) for (const ap of model.approvals) if (e.toVoid.includes(ap.id)) ap.voidedAt = ap.voidedAt ?? `${T}T13:00:00Z`;
  return { ev, s: Object.fromEntries(Object.entries(ev).map(([k, v]) => [k, v.state])) };
}

describe('sample program scenarios (as documented)', () => {
  it('starts with 4 WARRANTED decisions and 16 d slack on the supplier condition', () => {
    const { model, facts } = seeded();
    const ev = evaluateAll(model, facts);
    expect(states(model, facts)).toEqual({ D1: 'WARRANTED', D2: 'WARRANTED', D3: 'WARRANTED', D4: 'WARRANTED' });
    expect(ev.D1.results.find((r) => r.assumptionId === 'c1')!.reason).toBe('30 days apart, needs 14 — 16 days to spare');
  });

  it('S1 supplier +20 d → D1 STALE "4 d short", D2/D3/D4 BLOCKED', () => {
    const { model, facts } = seeded();
    facts.issues.SUP.duedate = dateValue(addDays(T, 60));
    const ev = evaluateAll(model, facts);
    expect(states(model, facts)).toEqual({ D1: 'STALE', D2: 'BLOCKED', D3: 'BLOCKED', D4: 'BLOCKED' });
    expect(ev.D1.results.find((r) => r.assumptionId === 'c1')!.reason).toBe('10 days apart, needs 14 — 4 days short');
  });

  it('S2 one open NCR anywhere → D1 STALE via the query, cascade follows', () => {
    const { model, facts } = seeded();
    facts.jqlCounts[JQL] = 1;
    expect(states(model, facts)).toEqual({ D1: 'STALE', D2: 'BLOCKED', D3: 'BLOCKED', D4: 'BLOCKED' });
  });

  it('S3 qualification +5 d → D1 DRIFTED, D2 DRIFTED (slack 5→0), D3 BLOCKED (strict), D4 WARRANTED', () => {
    const { model, facts } = seeded();
    facts.issues.QUAL.duedate = dateValue(addDays(T, 75));
    const ev = evaluateAll(model, facts);
    expect(states(model, facts)).toEqual({ D1: 'DRIFTED', D2: 'DRIFTED', D3: 'BLOCKED', D4: 'WARRANTED' });
    expect(ev.D2.results.find((r) => r.assumptionId === 'c6')!.reason).toMatch(/Spare time went from 5 days to 0 days/);
  });

  it('S3b qualification +10 d → beyond ±7 tolerance and past the CDR buffer: D1 STALE, D2 STALE', () => {
    const { model, facts } = seeded();
    facts.issues.QUAL.duedate = dateValue(addDays(T, 80));
    const s = states(model, facts);
    expect(s.D1).toBe('STALE');
    expect(s.D2).toBe('STALE');
  });

  it('S4 what-if supplier +7 d → only drift; the strict purchase order alone is held; Jira facts untouched', () => {
    const { model, facts } = seeded();
    const before = JSON.stringify(facts);
    const r = whatIf(model, facts, [shiftedDate(facts, 'SUP', 'duedate', 7)!]);
    expect(JSON.stringify(facts)).toBe(before);
    const after = Object.fromEntries(r.impacts.map((i) => [i.decisionId, i.after]));
    expect(after).toEqual({ D1: 'DRIFTED', D2: 'WARRANTED', D3: 'BLOCKED', D4: 'WARRANTED' });
  });

  it('S4 what-if supplier +21 d → 1 invalidated, 3 blocked, with propagation paths', () => {
    const { model, facts } = seeded();
    const r = whatIf(model, facts, [shiftedDate(facts, 'SUP', 'duedate', 21)!]);
    const by = Object.fromEntries(r.impacts.map((i) => [i.decisionId, i]));
    expect(by.D1.after).toBe('STALE');
    expect([by.D2.after, by.D3.after, by.D4.after]).toEqual(['BLOCKED', 'BLOCKED', 'BLOCKED']);
    expect(by.D4.path).toEqual(['D1', 'D2', 'D4']);
  });

  it('S5 re-sign after tolerated drift → D1 WARRANTED again and the strict purchase order unblocks', () => {
    const { model, facts } = seeded();
    facts.issues.QUAL.duedate = dateValue(addDays(T, 75));
    expect(states(model, facts).D3).toBe('BLOCKED');
    const st = Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
    model.approvals.push({ id: 'r1', decisionId: 'D1', approverAccountId: 'me', approverName: 'Me', approvedAt: `${T}T12:00:00Z`, snapshot: snapshotFor('D1', model, facts, st) });
    const s2 = states(model, facts);
    expect(s2.D1).toBe('WARRANTED');
    expect(s2.D3).toBe('WARRANTED');
  });

  it('S5b fixing the evidence does NOT silently restore the approval — a human must re-approve', () => {
    const { model, facts } = seeded();
    facts.issues.SUP.duedate = dateValue(addDays(T, 60));
    expect(live(model, facts).s).toEqual({ D1: 'STALE', D2: 'BLOCKED', D3: 'BLOCKED', D4: 'BLOCKED' });
    facts.issues.SUP.duedate = dateValue(addDays(T, 40));           // supplier recovers
    const after = live(model, facts);
    expect(after.s.D1).toBe('STALE');
    expect(after.ev.D1.needsReapproval).toBe(true);
    expect(after.ev.D1.headline).toMatch(/Needs re-approval/);
    expect(after.s.D2).toBe('BLOCKED');                               // dependents stay held until a human acts
    // re-approval under current facts restores the chain
    const st = Object.fromEntries(Object.entries(after.ev).map(([k, v]) => [k, v.state]));
    model.approvals.push({ id: 'r2', decisionId: 'D1', approverAccountId: 'me', approverName: 'Me', approvedAt: `${T}T14:00:00Z`, snapshot: snapshotFor('D1', model, facts, st) });
    expect(live(model, facts).s).toEqual({ D1: 'WARRANTED', D2: 'WARRANTED', D3: 'WARRANTED', D4: 'WARRANTED' });
  });

  it('a voided sign-off stays struck through after re-approval; drift alone never voids', () => {
    const { model, facts } = seeded();
    facts.issues.QUAL.duedate = dateValue(addDays(T, 75));           // within ±7 → drift, not breach
    const drift = live(model, facts);
    expect(drift.s.D1).toBe('DRIFTED');
    expect(model.approvals.filter((a) => a.voidedAt)).toHaveLength(0);
    facts.issues.QUAL.duedate = dateValue(addDays(T, 70));
    expect(live(model, facts).s.D1).toBe('WARRANTED');               // drift reverting is fine: nothing broke
  });

  it('a breach while voided stays "still broken"; status regression voids only the affected decision', () => {
    const { model, facts } = seeded();
    facts.issues.RIG.status = status('In Progress', 'indeterminate');
    const r = live(model, facts);
    expect(r.s).toEqual({ D1: 'WARRANTED', D2: 'STALE', D3: 'BLOCKED', D4: 'BLOCKED' });
    expect(model.approvals.filter((a) => a.voidedAt).map((a) => a.decisionId)).toEqual(['D2']);
    expect(live(model, facts).ev.D2.headline).toMatch(/still failing/);
  });

  it('re-planning qualification later to absorb the slip collides with the CDR buffer (realistic trade-off)', () => {
    const { model, facts } = seeded();
    facts.issues.SUP.duedate = dateValue(addDays(T, 60));
    facts.issues.QUAL.duedate = dateValue(addDays(T, 76));
    const s = states(model, facts);
    expect(s.D1).toBe('DRIFTED'); // slack restored (2 d), pin within ±7
    expect(s.D2).toBe('STALE');   // qual + 10 d now lands after CDR
  });

  it('S6 rig regresses → only the qualification go-ahead (and its dependents) are affected', () => {
    const { model, facts } = seeded();
    facts.issues.RIG.status = status('In Progress', 'indeterminate');
    expect(states(model, facts)).toEqual({ D1: 'WARRANTED', D2: 'STALE', D3: 'BLOCKED', D4: 'BLOCKED' });
  });

  it('GATE golden journey: slip blocks the PO transition, fixing the date still blocks, re-approval releases', () => {
    const { model, facts } = seeded();
    const key = (id: string) => `KST-${id}`;
    expect(gateFrom('KST-D3', live(model, facts).ev.D3, key, true).allowed).toBe(true);

    facts.issues.SUP.duedate = dateValue(addDays(T, 60));                    // supplier slips 20 d
    const g1 = gateFrom('KST-D3', live(model, facts).ev.D3, key, true);
    expect(g1.allowed).toBe(false);
    expect(g1.message).toMatch(/Relies on KST-D1, which needs review/);

    const g1b = gateFrom('KST-D1', live(model, facts).ev.D1, key, true);
    expect(g1b.message).toMatch(/4 days short/);

    facts.issues.SUP.duedate = dateValue(addDays(T, 40));                    // supplier recovers
    const g2 = gateFrom('KST-D1', live(model, facts).ev.D1, key, true);
    expect(g2.allowed).toBe(false);
    expect(g2.mustReapprove).toBe(true);
    expect(g2.message).toMatch(/approver must sign off/);

    const st = Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
    model.approvals.push({ id: 'r3', decisionId: 'D1', approverAccountId: 'me', approverName: 'Me', approvedAt: `${T}T15:00:00Z`, snapshot: snapshotFor('D1', model, facts, st) });
    expect(gateFrom('KST-D3', live(model, facts).ev.D3, key, true).allowed).toBe(true);
  });

  it('GATE lets drift through but stops a strict dependent and an unsigned decision', () => {
    const { model, facts } = seeded();
    facts.issues.QUAL.duedate = dateValue(addDays(T, 75));
    const ev = live(model, facts).ev;
    expect(gateFrom('KST-D1', ev.D1, (i) => i, true).allowed).toBe(true);   // DRIFTED within tolerance
    expect(gateFrom('KST-D3', ev.D3, (i) => i, true).allowed).toBe(false);  // strict PO held
    const fresh: Model = { decisions: [{ id: 'X', issueKey: 'KST-X', title: 'X' }], assumptions: [], approvals: [] };
    const g = gateFrom('KST-X', evaluateAll(fresh, facts).X, (i) => i, true);
    expect(g.allowed).toBe(false);
    expect(g.reasons).toContain('Nobody has signed off yet');
  });

  it('TIME: looking 31 days ahead expires only the purchase-order sign-off', () => {
    const { model, facts } = seeded();
    const r = whatIf(model, facts, [], {}, addDays(T, 31));
    const changed = r.impacts.filter((x) => x.changed);
    expect(changed.map((x) => [x.decisionId, x.after])).toEqual([['D3', 'STALE']]);
    expect(whatIf(model, facts, [], {}, addDays(T, 29)).impacts.filter((x) => x.changed)).toHaveLength(0);
  });
});
