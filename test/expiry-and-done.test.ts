/**
 * "Review by" expiry and "any Done status" checks.
 */
import { describe, expect, it } from 'vitest';
import { Assumption, Facts, Model, addDays, canonicalize, coerceOperand, evaluateAll, gateFrom, originalSigners, sameValue, snapshotFor, whatIf } from '../src/engine';

const T = '2026-12-22';
const status = (name: string, cat: string) => ({ t: 'status' as const, v: name, display: name, category: cat });

function setup(expiry: Partial<Assumption>, today = T) {
  const decisions = [{ id: 'D1', issueKey: 'K-1', title: 'Release PO' }, { id: 'D2', issueKey: 'K-2', title: 'Ship' }];
  const assumptions: Assumption[] = [
    { id: 'e1', decisionId: 'D1', kind: 'REVIEW_BY', label: 'Sign-off expires', ...expiry },
    { id: 'd1', decisionId: 'D2', kind: 'DEPENDS_ON', label: 'PO valid', upstreamDecisionId: 'D1', tolerateUpstreamDrift: true },
  ];
  const facts: Facts = { issues: {}, jqlCounts: {}, today };
  const model: Model = { decisions, assumptions, approvals: [] };
  const sign = (id: string, decisionId: string, at: string) => {
    const st = Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
    model.approvals.push({ id, decisionId, approverAccountId: 'me', approverName: 'Me', approvedAt: `${at}T09:00:00Z`, snapshot: snapshotFor(decisionId, model, facts, st) });
  };
  sign('a1', 'D1', T);
  sign('a2', 'D2', T);
  return { model, facts, sign };
}
function live(model: Model, facts: Facts) {
  const ev = evaluateAll(model, facts);
  for (const e of Object.values(ev)) for (const ap of model.approvals) if (e.toVoid.includes(ap.id)) ap.voidedAt ??= `${facts.today}T12:00:00Z`;
  return ev;
}

describe('Review by (expiry)', () => {
  it('is valid with days left, warns in the last week, and says so in the headline', () => {
    const { model, facts } = setup({ validDays: 30 });
    let ev = live(model, facts);
    expect(ev.D1.state).toBe('WARRANTED');
    expect(ev.D1.results[0].reason).toBe('Valid until 21 Jan 2027 (30 days left)');

    facts.today = addDays(T, 27);
    ev = live(model, facts);
    expect(ev.D1.state).toBe('WARRANTED');
    expect(ev.D1.results[0].reason).toBe('Expires in 3 days (21 Jan 2027)');
    expect(ev.D1.headline).toMatch(/sign-off expires in 3 days/);
  });

  it('expires after the deadline, holds dependent decisions, and stays expired until someone signs again', () => {
    const { model, facts, sign } = setup({ validDays: 30 });
    facts.today = addDays(T, 31);
    let ev = live(model, facts);
    expect(ev.D1.state).toBe('STALE');
    expect(ev.D1.results[0].reason).toMatch(/^Expired on 21 Jan 2027 \(1 day ago\)/);
    expect(ev.D2.state).toBe('BLOCKED');
    expect(gateFrom('K-1', ev.D1, (i) => i, true).allowed).toBe(false);

    // Re-signing renews the 30 days from the new sign-off
    sign('a3', 'D1', facts.today!);
    ev = live(model, facts);
    expect(ev.D1.state).toBe('WARRANTED');
    expect(ev.D1.results[0].reason).toMatch(/30 days left/);
    expect(ev.D2.state).toBe('WARRANTED');
  });

  it('supports a fixed expiry date', () => {
    const { model, facts } = setup({ expiresOn: '2027-01-15' });
    expect(live(model, facts).D1.results[0].reason).toBe('Valid until 15 Jan 2027 (24 days left)');
    facts.today = '2027-01-15';
    expect(live(model, facts).D1.results[0].reason).toBe('Expires today (15 Jan 2027)');
    facts.today = '2027-01-16';
    expect(live(model, facts).D1.state).toBe('STALE');
  });

  it('what-if can move today forward without changing anything', () => {
    const { model, facts } = setup({ validDays: 30 });
    const r = whatIf(model, facts, [], {}, addDays(T, 45));
    const byId = Object.fromEntries(r.impacts.map((i) => [i.decisionId, i]));
    expect(byId.D1).toMatchObject({ before: 'WARRANTED', after: 'STALE', changed: true, path: ['D1'] });
    expect(byId.D2).toMatchObject({ after: 'BLOCKED', path: ['D1', 'D2'] });
    expect(model.approvals.every((a) => !a.voidedAt)).toBe(true); // read-only
    expect(whatIf(model, facts, [], {}, addDays(T, 10)).impacts.filter((i) => i.changed)).toHaveLength(0);
  });

  it('is unknown (not silently valid) when today is not supplied', () => {
    const { model, facts } = setup({ validDays: 30 });
    delete facts.today;
    expect(evaluateAll(model, facts).D1.results[0].status).toBe('UNKNOWN');
  });
});

describe('any Done status', () => {
  const anyDone = coerceOperand('any done', status('Done', 'done'));
  it('matches every status in the Done category, whatever it is called', () => {
    expect(anyDone).toMatchObject({ t: 'status', v: '@done' });
    expect(sameValue(status('Closed', 'done'), anyDone)).toBe(true);
    expect(sameValue(status('Verified', 'done'), anyDone)).toBe(true);
    expect(sameValue(status('In Progress', 'indeterminate'), anyDone)).toBe(false);
  });

  it('keeps a "rig is finished" check valid when Done becomes Closed, and fails on reopen', () => {
    const model: Model = {
      decisions: [{ id: 'D', issueKey: 'K-9', title: 'Qualify' }],
      assumptions: [{ id: 's', decisionId: 'D', kind: 'THRESHOLD', label: 'Rig finished', issueKey: 'RIG', field: 'status', op: 'eq', expected: 'any done' }],
      approvals: [],
    };
    const facts: Facts = { issues: { RIG: { status: status('Done', 'done') } }, jqlCounts: {}, today: T };
    model.approvals.push({ id: 'a', decisionId: 'D', approverAccountId: 'me', approverName: 'Me', approvedAt: `${T}T09:00:00Z`, snapshot: snapshotFor('D', model, facts, {}) });
    expect(evaluateAll(model, facts).D.state).toBe('WARRANTED');

    facts.issues.RIG.status = status('Closed', 'done');
    const moved = evaluateAll(model, facts).D;
    expect(moved.state).not.toBe('STALE');
    expect(moved.results[0].status).not.toBe('FAILS');

    facts.issues.RIG.status = status('In Progress', 'indeterminate');
    expect(evaluateAll(model, facts).D.state).toBe('STALE');
  });
});

describe('rich text (e.g. Description)', () => {
  const doc = (...paras: string[]) => ({ type: 'doc', version: 1, content: paras.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) });
  const spec = 'The actuator shall survive 500 thermal cycles between minus 40 and plus 85 degrees Celsius without loss of preload.';

  it('compares the words, not the JSON, and ignores formatting-only changes', () => {
    const a = canonicalize(doc(spec), 'description');
    expect(a).toMatchObject({ t: 'string', v: spec });
    expect(a.display).toMatch(/^“The actuator shall survive 500 thermal cycles.*…” \(19 words\)$/);
    const sameWords = canonicalize({ ...doc(spec), content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The actuator shall survive 500 thermal cycles  between minus 40 and plus 85 degrees Celsius' }, { type: 'text', text: ' without loss of preload.', marks: [{ type: 'strong' }] }] }] }, 'description');
    expect(sameValue(a, sameWords)).toBe(true);
  });

  it('a "must not change" check on the description explains the edit in plain words', () => {
    const model: Model = {
      decisions: [{ id: 'D', issueKey: 'K-1', title: 'Spec frozen' }],
      assumptions: [{ id: 'p', decisionId: 'D', kind: 'PIN', label: 'Spec unchanged', issueKey: 'REQ', field: 'description', tolerance: 0 }],
      approvals: [],
    };
    const facts: Facts = { issues: { REQ: { description: canonicalize(doc(spec), 'description') } }, jqlCounts: {}, today: T };
    model.approvals.push({ id: 'a', decisionId: 'D', approverAccountId: 'me', approverName: 'Me', approvedAt: `${T}T09:00:00Z`, snapshot: snapshotFor('D', model, facts, {}) });
    facts.issues.REQ.description = canonicalize(doc(spec.replace('500', '300')), 'description');
    const ev = evaluateAll(model, facts).D;
    expect(ev.state).toBe('STALE');
    expect(ev.results[0].reason).toMatch(/^Text edited \(19 → 19 words\) — changed: “.*300 thermal cycles/);
    expect(ev.results[0].reason).not.toMatch(/"type"/);
  });
});

describe('who may sign off again', () => {
  it('after a cancellation, only the people who signed before are named; with nothing cancelled, nobody is restricted', () => {
    const { model, facts, sign } = setup({ validDays: 30 });
    expect(originalSigners(live(model, facts).D1)).toEqual([]);
    facts.today = addDays(T, 31);                       // expires → sign-off a1 (by "me") is cancelled
    const ev = live(model, facts).D1;
    expect(originalSigners(ev)).toEqual([{ accountId: 'me', name: 'Me' }]);
    sign('a3', 'D1', facts.today!);                     // the original signer renews it
    expect(originalSigners(live(model, facts).D1)).toEqual([]);   // renewed: no restriction any more
    expect(live(model, facts).D1.state).toBe('WARRANTED');
  });
});
