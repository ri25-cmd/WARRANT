import {
  Approval, Assumption, AssumptionResult, CanonicalValue, Decision, DecisionEvaluation,
  DecisionState, Facts, Override, WhatIfImpact,
} from './types';
import {
  OP_TEXT, addDays, coerceOperand, compare, dateToDays, dateValue, delta, describeDelta, fmtDate, missing, numberValue,
  sameValue, stringValue,
} from './values';

/** Plain words for each state, used in reasons and messages. */
export const PLAIN_STATE: Record<DecisionState, string> = {
  WARRANTED: 'valid', DRIFTED: 'changed but still OK', STALE: 'needs review', BLOCKED: 'on hold', PENDING: 'not signed yet',
  UNVERIFIABLE: 'can’t be checked',
};
const days = (n: number) => `${n} day${Math.abs(n) === 1 ? '' : 's'}`;
const checks = (n: number) => `${n} check${n === 1 ? '' : 's'}`;
/** A sign-off is "expiring soon" when it runs out within this many days. */
export const EXPIRY_WARNING_DAYS = 7;

export interface Model {
  decisions: Decision[];
  assumptions: Assumption[];
  approvals: Approval[];
}

/** Which Jira data must be fetched to evaluate these assumptions. */
export function requiredEvidence(assumptions: Assumption[]): { issueFields: Record<string, string[]>; jqls: string[] } {
  const issueFields: Record<string, Set<string>> = {};
  const jqls = new Set<string>();
  const need = (k?: string, f?: string) => {
    if (!k || !f) return;
    (issueFields[k] ??= new Set()).add(f);
  };
  for (const a of assumptions) {
    if (a.kind === 'PIN' || a.kind === 'THRESHOLD') need(a.issueKey, a.field);
    if (a.kind === 'DATE_ORDER') { need(a.issueKey, a.field); need(a.refIssueKey, a.refField); }
    if (a.kind === 'JQL_COUNT' && a.jql) jqls.add(a.jql);
  }
  return {
    issueFields: Object.fromEntries(Object.entries(issueFields).map(([k, s]) => [k, [...s].sort()])),
    jqls: [...jqls].sort(),
  };
}

export function evidenceIssueKeys(a: Assumption): string[] {
  return [a.issueKey, a.kind === 'DATE_ORDER' ? a.refIssueKey : undefined].filter((x): x is string => !!x);
}

const fieldOf = (facts: Facts, key?: string, field?: string): CanonicalValue => {
  if (!key || !field) return missing('not configured');
  const issue = facts.issues[key];
  if (!issue) return missing(facts.errors?.[key] ?? `${key} not found or not visible`);
  return issue[field] ?? missing('empty');
};

/** The value an assumption "observes" — this is what gets signed into an approval snapshot. */
export function observe(a: Assumption, facts: Facts, upstreamStates: Record<string, DecisionState> = {}): CanonicalValue {
  switch (a.kind) {
    case 'PIN':
    case 'THRESHOLD':
      return fieldOf(facts, a.issueKey, a.field);
    case 'DATE_ORDER': {
      const av = fieldOf(facts, a.issueKey, a.field);
      const bv = fieldOf(facts, a.refIssueKey, a.refField);
      if (av.t !== 'date' || bv.t !== 'date') return av.t === 'missing' ? av : bv.t === 'missing' ? bv : missing('not a date');
      const slack = (delta(av, bv) ?? 0) - (a.bufferDays ?? 0);
      return { t: 'number', v: slack, display: `${av.display} vs ${bv.display}` };
    }
    case 'JQL_COUNT': {
      const n = a.jql !== undefined ? facts.jqlCounts[a.jql] : undefined;
      return n === undefined ? missing(facts.errors?.[`jql:${a.jql}`] ?? 'query not evaluated') : numberValue(n);
    }
    case 'DEPENDS_ON': {
      const s = a.upstreamDecisionId ? upstreamStates[a.upstreamDecisionId] : undefined;
      return s ? stringValue(s) : missing('the decision it relies on was deleted');
    }
    case 'REVIEW_BY':
      // Time-based: nothing to record from Jira. The deadline is worked out from each sign-off.
      return stringValue(a.expiresOn ? `until ${fmtDate(a.expiresOn)}` : `${days(a.validDays ?? 0)} after sign-off`);
    default:
      return missing('unknown kind');
  }
}

/** The date a sign-off stops being valid for a REVIEW_BY check, or undefined if it cannot be known yet. */
export function expiryDate(a: Assumption, approval?: Approval): string | undefined {
  if (a.expiresOn) return a.expiresOn;
  if (approval && a.validDays !== undefined) return addDays(approval.approvedAt.slice(0, 10), a.validDays);
  return undefined;
}

function evaluateExpiry(a: Assumption, facts: Facts, approval: Approval | undefined, base: Omit<AssumptionResult, 'status' | 'reason'>): AssumptionResult {
  const deadline = expiryDate(a, approval);
  if (!deadline) return { ...base, status: 'HOLDS', reason: `Counts ${days(a.validDays ?? 0)} from each sign-off` };
  if (!facts.today) return { ...base, status: 'UNKNOWN', reason: 'Today’s date not available' };
  const left = dateToDays(deadline) - dateToDays(facts.today);
  const observed = { t: 'number' as const, v: left, display: left < 0 ? `expired ${fmtDate(deadline)}` : `until ${fmtDate(deadline)}` };
  if (left < 0) return { ...base, observed, status: 'FAILS', reason: `Expired on ${fmtDate(deadline)} (${days(-left)} ago) — someone must sign off again` };
  if (left === 0) return { ...base, observed, status: 'HOLDS', reason: `Expires today (${fmtDate(deadline)})` };
  if (left <= EXPIRY_WARNING_DAYS) return { ...base, observed, status: 'HOLDS', reason: `Expires in ${days(left)} (${fmtDate(deadline)})` };
  return { ...base, observed, status: 'HOLDS', reason: `Valid until ${fmtDate(deadline)} (${days(left)} left)` };
}

/** Approvals that still count: not revoked, latest per approver. */
export function activeApprovals(approvals: Approval[], decisionId: string): Approval[] {
  const latest = new Map<string, Approval>();
  for (const ap of approvals) {
    if (ap.decisionId !== decisionId || ap.revokedAt) continue;
    const cur = latest.get(ap.approverAccountId);
    if (!cur || cur.approvedAt < ap.approvedAt) latest.set(ap.approverAccountId, ap);
  }
  return [...latest.values()].sort((x, y) => x.approvedAt.localeCompare(y.approvedAt));
}

function conditionHolds(a: Assumption, observed: CanonicalValue): { ok: boolean | null; reason: string } {
  if (a.kind === 'DATE_ORDER') {
    if (observed.t !== 'number') return { ok: null, reason: observed.display };
    const ok = observed.v >= 0;
    const need = a.bufferDays ?? 0;
    const gap = observed.v + need;
    const apart = gap < 0
      ? `${days(-gap)} after instead of ${need ? `${days(need)} before` : 'before'}`
      : need ? `${days(gap)} apart, needs ${need}` : `${days(gap)} apart`;
    return {
      ok,
      reason: ok
        ? `${apart} — ${days(observed.v)} to spare`
        : `${apart} — ${days(-observed.v)} short`,
    };
  }
  if (a.kind === 'THRESHOLD' || a.kind === 'JQL_COUNT') {
    const op = a.op ?? 'eq';
    const operand = coerceOperand(a.expected ?? null, observed.t === 'missing' ? numberValue(0) : observed);
    const ok = compare(observed, op, operand);
    return { ok, reason: ok ? `Is ${observed.display} — OK (must be ${OP_TEXT[op]} ${operand.display})` : `Is ${observed.display} — must be ${OP_TEXT[op]} ${operand.display}` };
  }
  return { ok: true, reason: '' };
}

function evaluateAssumption(
  a: Assumption,
  facts: Facts,
  approval: Approval | undefined,
  upstreamStates: Record<string, DecisionState>,
): AssumptionResult {
  const observed = observe(a, facts, upstreamStates);
  const base = { assumptionId: a.id, kind: a.kind, label: a.label, observed, evidenceIssueKeys: evidenceIssueKeys(a) };
  const atApproval = approval?.snapshot[a.id];

  if (a.kind === 'DEPENDS_ON') {
    const s = observed.t === 'string' ? (observed.v as DecisionState) : undefined;
    if (!s) return { ...base, status: 'UNKNOWN', reason: observed.display };
    if (s === 'WARRANTED') return { ...base, status: 'HOLDS', reason: 'The decision it relies on is valid' };
    if (s === 'DRIFTED' && a.tolerateUpstreamDrift !== false) {
      return { ...base, status: 'DRIFTED', reason: 'The decision it relies on changed, but is still OK — accepted' };
    }
    const verb = s === 'STALE' ? 'needs review' : s === 'UNVERIFIABLE' ? 'can’t be checked' : s === 'DRIFTED' ? 'changed — not accepted here (strict)' : `is ${PLAIN_STATE[s]}`;
    return { ...base, status: 'FAILS', reason: `The decision it relies on ${verb}` };
  }

  if (a.kind === 'REVIEW_BY') return evaluateExpiry(a, facts, approval, base);

  if (observed.t === 'missing') {
    return { ...base, atApproval, status: approval ? 'FAILS' : 'UNKNOWN', reason: `Can’t read this any more: ${observed.display}` };
  }

  // 1. Hard conditions (thresholds, counts, date ordering)
  const cond = conditionHolds(a, observed);
  if (cond.ok === false) return { ...base, atApproval, status: 'FAILS', reason: cond.reason };
  if (cond.ok === null) return { ...base, atApproval, status: 'UNKNOWN', reason: cond.reason || 'Not comparable' };

  // 2. Evidence drift against what the approver signed
  if (!approval || !atApproval) {
    return { ...base, status: 'HOLDS', reason: a.kind === 'PIN' ? 'Recorded when someone signs off' : cond.reason };
  }
  if (sameValue(atApproval, observed)) {
    return { ...base, atApproval, status: 'HOLDS', reason: a.kind === 'PIN' ? 'Unchanged since sign-off' : cond.reason };
  }
  const moved = describeDelta(atApproval, observed);
  if (a.kind === 'PIN') {
    const d = delta(atApproval, observed);
    const tol = a.tolerance ?? 0;
    const unit = atApproval.t === 'date' ? ' days' : '';
    if (d !== null && Math.abs(d) <= tol) {
      return { ...base, atApproval, status: 'DRIFTED', reason: `${moved} — within the allowed ±${tol}${unit}` };
    }
    return { ...base, atApproval, status: 'FAILS', reason: tol ? `${moved} — more than the allowed ±${tol}${unit}` : `${moved} — changed since sign-off` };
  }
  const what = a.kind === 'DATE_ORDER' && atApproval.t === 'number' && observed.t === 'number'
    ? `Spare time went from ${days(atApproval.v)} to ${days(observed.v)}`
    : `${moved} since sign-off`;
  return { ...base, atApproval, status: 'DRIFTED', reason: `${what} — still OK (${cond.reason})` };
}

/** Topological order over DEPENDS_ON edges. Returns order plus ids that are in a cycle. */
export function dependencyOrder(model: Model): { order: string[]; cyclic: Set<string> } {
  const ids = model.decisions.map((d) => d.id);
  const deps = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const a of model.assumptions) {
    if (a.kind === 'DEPENDS_ON' && a.upstreamDecisionId && deps.has(a.decisionId) && deps.has(a.upstreamDecisionId)) {
      deps.get(a.decisionId)!.push(a.upstreamDecisionId);
    }
  }
  const order: string[] = [];
  const mark = new Map<string, 0 | 1 | 2>();
  const cyclic = new Set<string>();
  const visit = (id: string, stack: string[]) => {
    const m = mark.get(id);
    if (m === 2) return;
    if (m === 1) {
      const i = stack.indexOf(id);
      stack.slice(i).forEach((c) => cyclic.add(c));
      return;
    }
    mark.set(id, 1);
    for (const up of deps.get(id) ?? []) visit(up, [...stack, id]);
    mark.set(id, 2);
    order.push(id);
  };
  [...ids].sort().forEach((id) => visit(id, []));
  return { order, cyclic };
}

export function evaluateDecision(
  d: Decision,
  model: Model,
  facts: Facts,
  upstreamStates: Record<string, DecisionState>,
): DecisionEvaluation {
  const own = model.assumptions.filter((a) => a.decisionId === d.id);
  const approvals = activeApprovals(model.approvals, d.id);
  // Voided sign-offs stay on record (struck through) but never count again: re-approval is a human act.
  const valid = approvals.filter((a) => !a.voidedAt);
  const latest = valid[valid.length - 1] ?? approvals[approvals.length - 1];

  const results = own.map((a) => evaluateAssumption(a, facts, latest, upstreamStates));

  // A sign-off is superseded when it was voided earlier, or when a condition it signed fails now.
  const superseded: string[] = approvals.filter((a) => a.voidedAt).map((a) => a.id);
  const toVoid: string[] = [];
  for (const ap of valid) {
    const r = own.map((a) => evaluateAssumption(a, facts, ap, upstreamStates));
    if (r.some((x) => x.kind !== 'DEPENDS_ON' && x.status === 'FAILS')) { superseded.push(ap.id); toVoid.push(ap.id); }
  }

  const upstream = own
    .filter((a) => a.kind === 'DEPENDS_ON' && a.upstreamDecisionId)
    .map((a) => {
      const s = upstreamStates[a.upstreamDecisionId!] ?? 'PENDING';
      const acceptable = s === 'WARRANTED' || (s === 'DRIFTED' && a.tolerateUpstreamDrift !== false);
      return { decisionId: a.upstreamDecisionId!, state: s, acceptable };
    });

  const ownFails = results.filter((r) => r.kind !== 'DEPENDS_ON' && r.status === 'FAILS');
  // Tolerated upstream drift is informational only: the dependent's own evidence did not move.
  const ownDrift = results.filter((r) => r.kind !== 'DEPENDS_ON' && r.status === 'DRIFTED');
  const blockedBy = upstream.filter((u) => !u.acceptable);

  const needsReapproval = approvals.length > 0 && valid.length === 0;
  let state: DecisionState;
  let headline: string;
  const expiring = results
    .filter((r) => r.kind === 'REVIEW_BY' && r.status === 'HOLDS' && r.observed.t === 'number' && r.observed.v <= EXPIRY_WARNING_DAYS)
    .map((r) => r.observed.v as number);
  const soon = expiring.length ? Math.min(...expiring) : null;
  const expiryNote = soon === null ? '' : soon === 0 ? ' — sign-off expires today' : ` — sign-off expires in ${days(soon)}`;
  // Failures caused only by facts that vanished (deleted, hidden, unreadable) are "can't check", not "broken".
  const unreadable = ownFails.length > 0 && ownFails.every((r) => r.observed.t === 'missing');
  if (valid.length && ownFails.length) {
    state = unreadable ? 'UNVERIFIABLE' : 'STALE';
    headline = unreadable
      ? `Can’t check — ${ownFails.length === 1 ? 'a fact this sign-off depends on was' : `${ownFails.length} facts this sign-off depends on were`} deleted or can’t be read`
      : `Needs review — ${checks(ownFails.length)} failed since sign-off`;
  } else if (needsReapproval) {
    state = unreadable ? 'UNVERIFIABLE' : 'STALE';
    headline = unreadable
      ? `Can’t check — ${checks(ownFails.length)} can’t be read; someone must check and sign off again`
      : ownFails.length
        ? `Needs review — ${checks(ownFails.length)} still failing`
        : 'Needs re-approval — checks pass again, but someone must sign off again';
  } else if (blockedBy.length) {
    state = 'BLOCKED';
    headline = `On hold — waiting on ${blockedBy.length} decision${blockedBy.length > 1 ? 's' : ''} that need${blockedBy.length > 1 ? '' : 's'} attention`;
  } else if (!approvals.length) {
    state = 'PENDING';
    headline = ownFails.length
      ? `Not signed yet — ${checks(ownFails.length)} failing`
      : 'Not signed yet — all checks pass';
  } else if (ownDrift.length) {
    state = 'DRIFTED';
    headline = `Still OK — ${ownDrift.length} value${ownDrift.length > 1 ? 's' : ''} moved, but within the allowed range${expiryNote}`;
  } else {
    state = 'WARRANTED';
    headline = `Valid — all ${checks(results.length)} pass, nothing changed since sign-off${expiryNote}`;
  }

  return { decisionId: d.id, state, headline, results, activeApprovals: approvals, supersededApprovalIds: superseded, toVoid, needsReapproval, upstream };
}

/** Evaluate every decision in dependency order. Cycles are reported as STALE (never silently ok). */
export function evaluateAll(model: Model, facts: Facts): Record<string, DecisionEvaluation> {
  const { order, cyclic } = dependencyOrder(model);
  const states: Record<string, DecisionState> = {};
  const out: Record<string, DecisionEvaluation> = {};
  const byId = new Map(model.decisions.map((d) => [d.id, d]));
  for (const id of order) {
    const d = byId.get(id)!;
    if (cyclic.has(id)) {
      out[id] = {
        decisionId: id, state: 'STALE', headline: 'Needs review — these decisions rely on each other in a cycle',
        results: [], activeApprovals: activeApprovals(model.approvals, id), supersededApprovalIds: [], toVoid: [], needsReapproval: false, upstream: [],
      };
    } else {
      out[id] = evaluateDecision(d, model, facts, states);
    }
    states[id] = out[id].state;
  }
  return out;
}

/** Snapshot the evidence an approver is signing right now. */
export function snapshotFor(decisionId: string, model: Model, facts: Facts, upstreamStates: Record<string, DecisionState>): Record<string, CanonicalValue> {
  const snap: Record<string, CanonicalValue> = {};
  for (const a of model.assumptions.filter((x) => x.decisionId === decisionId)) {
    snap[a.id] = observe(a, facts, upstreamStates);
  }
  return snap;
}

export function applyOverrides(facts: Facts, overrides: Override[], jqlOverrides: Record<string, number> = {}, today?: string): Facts {
  const issues: Facts['issues'] = {};
  for (const [k, v] of Object.entries(facts.issues)) issues[k] = { ...v };
  for (const o of overrides) (issues[o.issueKey] ??= {})[o.field] = o.value;
  return { issues, jqlCounts: { ...facts.jqlCounts, ...jqlOverrides }, errors: facts.errors, today: today ?? facts.today };
}

/**
 * Read-only simulation: evaluate the same model against hypothetical facts and
 * report every decision whose state would change, with the propagation path.
 */
export function whatIf(model: Model, facts: Facts, overrides: Override[], jqlOverrides: Record<string, number> = {}, today?: string): {
  impacts: WhatIfImpact[];
  before: Record<string, DecisionEvaluation>;
  after: Record<string, DecisionEvaluation>;
} {
  const before = evaluateAll(model, facts);
  const after = evaluateAll(model, applyOverrides(facts, overrides, jqlOverrides, today));

  const touched = new Set(overrides.map((o) => `${o.issueKey}|${o.field}`));
  const direct = new Set(
    model.assumptions
      .filter((a) =>
        (a.issueKey && a.field && touched.has(`${a.issueKey}|${a.field}`)) ||
        (a.kind === 'DATE_ORDER' && a.refIssueKey && a.refField && touched.has(`${a.refIssueKey}|${a.refField}`)) ||
        (a.kind === 'JQL_COUNT' && a.jql && a.jql in jqlOverrides) ||
        (a.kind === 'REVIEW_BY' && today !== undefined && today !== facts.today))
      .map((a) => a.decisionId),
  );
  const parents = new Map<string, string[]>();
  for (const a of model.assumptions) {
    if (a.kind === 'DEPENDS_ON' && a.upstreamDecisionId) (parents.get(a.decisionId) ?? parents.set(a.decisionId, []).get(a.decisionId)!).push(a.upstreamDecisionId);
  }
  const pathTo = (id: string, seen = new Set<string>()): string[] => {
    if (direct.has(id)) return [id];
    if (seen.has(id)) return [id];
    seen.add(id);
    for (const p of parents.get(id) ?? []) {
      if (before[p]?.state !== after[p]?.state) return [...pathTo(p, seen), id];
    }
    return [id];
  };

  const impacts: WhatIfImpact[] = model.decisions.map((d) => {
    const b = before[d.id]?.state ?? 'PENDING';
    const a = after[d.id]?.state ?? 'PENDING';
    return {
      decisionId: d.id,
      before: b,
      after: a,
      changed: a !== b,
      failing: (after[d.id]?.results ?? []).filter((r) => r.status === 'FAILS'),
      path: a !== b ? pathTo(d.id) : [],
    };
  });
  return { impacts, before, after };
}

/** Utility for what-if: shift a date override by N days from the current fact. */
export function shiftedDate(facts: Facts, issueKey: string, field: string, days: number): Override | null {
  const cur = facts.issues[issueKey]?.[field];
  if (!cur || cur.t !== 'date') return null;
  return { issueKey, field, value: dateValue(addDays(cur.v, days)) };
}

export const ACCEPTABLE: DecisionState[] = ['WARRANTED', 'DRIFTED'];

/**
 * Who may sign off again after a sign-off was cancelled: the people whose sign-offs were cancelled.
 * (Project admins may also re-sign; that permission check lives outside the engine.)
 * Returns an empty list when nothing was cancelled — then anyone allowed to edit can sign.
 */
export function originalSigners(e: Pick<DecisionEvaluation, 'activeApprovals' | 'toVoid'>): { accountId: string; name: string }[] {
  const cancelled = e.activeApprovals.filter((a) => a.voidedAt || e.toVoid.includes(a.id));
  return [...new Map(cancelled.map((a) => [a.approverAccountId, a.approverName])).entries()].map(([accountId, name]) => ({ accountId, name }));
}
