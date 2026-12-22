import {
  Approval, Assumption, AssumptionKind, CanonicalValue, DecisionEvaluation, DecisionState, Facts, Model, Op, Override,
  PLAIN_STATE, addDays, originalSigners, canonicalize, coerceOperand, dateValue, evaluateAll, evidenceIssueKeys, fingerprint, snapshotFor, whatIf,
} from './engine';
import * as store from './store';
import { gateFrom as gateFromEngine } from './engine/gate';
import * as jira from './jira';
import * as sources from './sources';

export class UserError extends Error {
  constructor(message: string, public code = 'BAD_REQUEST') { super(message); }
}

const STATE_EMOJI: Record<DecisionState, string> = { WARRANTED: '✅', DRIFTED: '🟡', STALE: '⛔', BLOCKED: '🚧', PENDING: '⏳', UNVERIFIABLE: '❓' };

// ------------------------------------------------------------------ model loading
export interface StoredModel extends Model { decisions: store.StoredDecision[] }
export async function loadModel(projectKey: string): Promise<StoredModel> {
  const decisions = await store.listDecisions(projectKey);
  const ids = decisions.map((d) => d.id);
  const [assumptions, approvals] = await Promise.all([store.listAssumptions(ids), store.listApprovals(ids)]);
  return { decisions, assumptions, approvals };
}

// ------------------------------------------------------------------ evaluation + write-back
export interface EvalResult {
  model: StoredModel;
  facts: Facts;
  evals: Record<string, DecisionEvaluation>;
  transitions: { decisionId: string; from: DecisionState; to: DecisionState }[];
}

/**
 * Evaluate every decision of a project against live Jira data, persist state changes with
 * compare-and-set (so concurrent evaluators never double-post), log events and write the
 * result back into native Jira objects (labels + an explanatory comment).
 */
export async function evaluateProject(projectKey: string, cause: string, opts: { writeBack?: boolean } = {}): Promise<EvalResult> {
  await store.ensureSchema();
  const model = await loadModel(projectKey);
  if (!model.decisions.length) return { model, facts: { issues: {}, jqlCounts: {} }, evals: {}, transitions: [] };
  const facts = await jira.fetchFacts(model.assumptions);
  const evals = evaluateAll(model, facts);
  const at = store.nowIso();
  const transitions: EvalResult['transitions'] = [];
  const titleOf = new Map(model.decisions.map((d) => [d.id, d]));

  for (const d of model.decisions) {
    const e = evals[d.id];
    if (!e) continue;
    if (e.toVoid.length) {
      await store.voidApprovals(e.toVoid, at);
      for (const ap of model.approvals) if (e.toVoid.includes(ap.id)) ap.voidedAt = at;
    }
    if (e.state === d.state) {
      if (e.headline !== d.headline) {
        await store.updateDecisionState(d.id, e.state, e.headline, at);
        if (opts.writeBack !== false) {
          await jira.setWarrantProperty(d.issueKey, { state: e.state, needsReapproval: e.needsReapproval, headline: e.headline, evaluatedAt: at })
            .catch((err) => console.warn('property write failed', d.issueKey, String(err)));
        }
      }
      continue;
    }
    const won = await store.casDecisionState(d.id, d.state, e.state, e.headline, at);
    if (!won) continue;
    transitions.push({ decisionId: d.id, from: d.state, to: e.state });
    const changed = e.results.filter((r) => r.status === 'FAILS' || r.status === 'DRIFTED');
    await store.insertEvent({
      id: store.newId('ev'), projectKey, decisionId: d.id, at, fromState: d.state, toState: e.state, cause,
      detail: {
        headline: e.headline,
        results: changed.map((r) => ({ label: r.label, status: r.status, reason: r.reason, from: r.atApproval?.display, to: r.observed.display })),
        upstream: e.upstream.filter((u) => !u.acceptable).map((u) => ({ issueKey: titleOf.get(u.decisionId)?.issueKey, state: u.state })),
      },
    });
    d.state = e.state;
    if (opts.writeBack === false) continue;
    try {
      await jira.syncLabels(d.issueKey, e.state);
      await jira.setWarrantProperty(d.issueKey, { state: e.state, needsReapproval: e.needsReapproval, headline: e.headline, evaluatedAt: at });
      const worsened = e.state === 'STALE' || e.state === 'BLOCKED' || e.state === 'UNVERIFIABLE';
      const recovered = (e.state === 'WARRANTED' || e.state === 'DRIFTED') && ['STALE', 'BLOCKED', 'UNVERIFIABLE'].includes(transitions.at(-1)!.from);
      if (worsened || recovered) {
        const lines = e.state === 'BLOCKED'
          ? e.upstream.filter((u) => !u.acceptable).map((u) => `${titleOf.get(u.decisionId)?.issueKey} · ${titleOf.get(u.decisionId)?.title} ${u.state === 'STALE' ? 'needs review' : u.state === 'UNVERIFIABLE' ? 'can’t be checked' : `is ${PLAIN_STATE[u.state]}`}`)
          : changed.map((r) => `${r.label}: ${r.reason}`);
        const signers = e.state === 'STALE' || e.state === 'UNVERIFIABLE'
          ? [...new Map(e.activeApprovals.map((a) => [a.approverAccountId, a.approverName])).entries()].map(([id, name]) => ({ accountId: id, name }))
          : [];
        await jira.postStateComment(d.issueKey, {
          mention: signers,
          emoji: STATE_EMOJI[e.state],
          title: e.state === 'STALE' ? 'This sign-off needs review' : e.state === 'UNVERIFIABLE' ? 'This sign-off can’t be checked any more' : e.state === 'BLOCKED' ? 'On hold — a decision this one relies on needs attention' : 'Sign-off is valid again',
          headline: e.headline,
          lines,
          footer: `What changed: ${cause}. Checked ${at.replace('T', ' ').slice(0, 16)} UTC against live Jira and Confluence data.`,
        });
      }
    } catch (err) {
      console.warn('write-back failed', d.issueKey, String(err));
    }
  }
  return { model, facts, evals, transitions };
}

/** The names people see in the app, for agents to use when they talk to people. */
export const PLAIN_STATE_LABEL: Record<DecisionState, string> = {
  WARRANTED: 'Valid', DRIFTED: 'Changed but OK', STALE: 'Needs review', BLOCKED: 'On hold', PENDING: 'Not signed', UNVERIFIABLE: 'Can’t check',
};

// ------------------------------------------------------------------ gate (workflow validator + agent pre-check)
export { gateFrom } from './engine/gate';
export type { GateResult } from './engine/gate';

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

/** Used by the workflow validator. Re-checks live (bounded), falling back to the last recorded state. */
export async function gateCheck(issueKey: string): Promise<import('./engine/gate').GateResult> {
  await store.ensureSchema();
  const key = issueKey.toUpperCase();
  const d = await store.getDecisionByIssue(key);
  if (!d) return { allowed: true, isDecision: false, issueKey: key, state: null, headline: '', reasons: [], mustReapprove: false, fresh: true, message: `${key} carries no warrant.` };
  try {
    const r = await withTimeout(evaluateProject(d.projectKey, `Transition check on ${key}`), 8000);
    const e = r.evals[d.id];
    if (e) {
      const byId = new Map(r.model.decisions.map((x) => [x.id, x.issueKey]));
      return gateFromEngine(key, e, (id) => byId.get(id) ?? id, true);
    }
  } catch (err) {
    console.warn('gateCheck: live re-check unavailable, using last recorded state', key, String(err));
  }
  const allowed = d.state === 'WARRANTED' || d.state === 'DRIFTED';
  return {
    allowed, isDecision: true, issueKey: key, state: d.state, headline: d.headline, reasons: [], mustReapprove: false, fresh: false,
    message: allowed ? `${key}: sign-off valid.` : `WARRANT: ${key} cannot move on — ${d.headline}. Open the WARRANT panel for details.`,
  };
}

// ------------------------------------------------------------------ views (permission-aware)
export interface ResultView {
  assumptionId: string; kind: AssumptionKind; label: string; status: string; reason: string;
  observed: string; atApproval: string | null; evidence: string[]; restricted: boolean; spec: Partial<Assumption>;
}
export interface DecisionView {
  id: string; issueKey: string; title: string; state: DecisionState; headline: string; sample: boolean;
  results: ResultView[];
  approvals: { id: string; name: string; accountId: string; at: string; fingerprint: string; superseded: boolean; voided: boolean; note?: string }[];
  needsReapproval: boolean;
  /** After a cancellation, only these people (or a project admin) may sign off again. */
  resignBy: string[];
  upstream: { decisionId: string; issueKey: string; title: string; state: DecisionState; acceptable: boolean }[];
  downstream: { decisionId: string; issueKey: string; title: string; state: DecisionState; tolerant: boolean }[];
  evaluatedAt: string | null;
}

function toView(
  d: store.StoredDecision, e: DecisionEvaluation, model: EvalResult['model'], visible: Set<string>,
): DecisionView {
  const byId = new Map(model.decisions.map((x) => [x.id, x]));
  const specs = new Map(model.assumptions.map((a) => [a.id, a]));
  const approvalsRaw = model.approvals as (Approval & { fingerprint?: string })[];
  return {
    id: d.id, issueKey: d.issueKey, title: d.title, state: e.state, headline: e.headline, sample: d.sample, evaluatedAt: d.evaluatedAt,
    resignBy: originalSigners(e).map((s) => s.name),
    results: e.results.map((r) => {
      const restricted = r.evidenceIssueKeys.some((k) => !visible.has(k));
      const spec = specs.get(r.assumptionId)!;
      return {
        assumptionId: r.assumptionId, kind: r.kind, label: r.label, status: r.status,
        reason: restricted ? 'Evidence is in an issue you do not have permission to view' : r.reason,
        observed: restricted ? 'Restricted' : r.observed.display,
        atApproval: restricted ? null : r.atApproval?.display ?? null,
        evidence: r.evidenceIssueKeys, restricted,
        spec: {
          kind: spec.kind, issueKey: spec.issueKey, field: spec.field, op: spec.op, expected: spec.expected, tolerance: spec.tolerance,
          jql: spec.jql, refIssueKey: spec.refIssueKey, refField: spec.refField, bufferDays: spec.bufferDays,
          upstreamDecisionId: spec.upstreamDecisionId, tolerateUpstreamDrift: spec.tolerateUpstreamDrift,
        },
      };
    }),
    approvals: e.activeApprovals.map((a) => ({
      id: a.id, name: a.approverName, accountId: a.approverAccountId, at: a.approvedAt,
      fingerprint: (approvalsRaw.find((x) => x.id === a.id)?.fingerprint ?? '').slice(0, 12),
      superseded: e.supersededApprovalIds.includes(a.id), voided: !!a.voidedAt, note: a.note,
    })),
    needsReapproval: e.needsReapproval,
    upstream: e.upstream.map((u) => ({ ...u, issueKey: byId.get(u.decisionId)?.issueKey ?? '?', title: byId.get(u.decisionId)?.title ?? 'Unknown decision' })),
    downstream: model.assumptions
      .filter((a) => a.kind === 'DEPENDS_ON' && a.upstreamDecisionId === d.id)
      .map((a) => {
        const dd = byId.get(a.decisionId)!;
        return { decisionId: dd.id, issueKey: dd.issueKey, title: dd.title, state: dd.state, tolerant: a.tolerateUpstreamDrift !== false };
      }),
  };
}

async function requireBrowse(projectKey: string) {
  if (!(await jira.userCan('BROWSE_PROJECTS', { projectKey }))) {
    throw new UserError(`You do not have permission to browse project ${projectKey}.`, 'FORBIDDEN');
  }
}
async function requireEdit(issueKey: string) {
  if (!(await jira.userCan('EDIT_ISSUES', { issueKey }))) {
    throw new UserError(`You need Edit permission on ${issueKey} to change its warrant.`, 'FORBIDDEN');
  }
}

export async function projectView(projectKey: string, cause = 'Viewed in WARRANT') {
  await requireBrowse(projectKey);
  const r = await evaluateProject(projectKey, cause);
  const allKeys = new Set<string>();
  r.model.decisions.forEach((d) => allKeys.add(d.issueKey));
  r.model.assumptions.forEach((a) => evidenceIssueKeys(a).forEach((k) => allKeys.add(k)));
  const external = [...allKeys].filter(sources.isExternal);
  const visible = await jira.visibleToUser([...allKeys].filter((k) => !sources.isExternal(k)));
  const summaries: Record<string, { summary: string; status: string; statusCategory?: string; dueDate: string | null; link?: string | null }> =
    await jira.getIssueSummaries([...visible]);
  for (const k of external) {
    const dsc = await sources.describe(k);
    if (dsc.visible) { visible.add(k); summaries[k] = { summary: dsc.summary, status: dsc.status, dueDate: null, link: sources.linkFor(k) }; }
  }
  const decisions = r.model.decisions.filter((d) => r.evals[d.id]).map((d) => toView(d, r.evals[d.id], r.model, visible));
  const events = (await store.listEvents(projectKey, 60)).map((ev) => ({ ...ev, issueKey: r.model.decisions.find((d) => d.id === ev.decisionId)?.issueKey ?? '' }));
  const counts: Record<DecisionState, number> = { WARRANTED: 0, DRIFTED: 0, STALE: 0, BLOCKED: 0, PENDING: 0, UNVERIFIABLE: 0 };
  decisions.forEach((d) => counts[d.state]++);
  let tryThis: string[] = [];
  if (decisions.some((d) => d.sample)) {
    try { tryThis = JSON.parse((await store.getMeta(`tryThis:${projectKey}`)) ?? '[]'); } catch { tryThis = []; }
  }
  return {
    projectKey, generatedAt: store.nowIso(), decisions, counts, events, tryThis,
    evidence: Object.fromEntries([...allKeys].map((k) => [k, visible.has(k) ? { ...summaries[k], visible: true } : { visible: false }])),
    jqlErrors: Object.entries((r.facts as Facts).errors ?? {}).filter(([k]) => k.startsWith('jql:')).map(([k, v]) => ({ jql: k.slice(4), message: v })),
  };
}

export async function issueView(issueKey: string, projectKey: string) {
  await store.ensureSchema();
  const basics = await jira.getIssueBasics(issueKey);
  if (!basics) throw new UserError(`You do not have permission to view ${issueKey}.`, 'FORBIDDEN');
  const decision = await store.getDecisionByIssue(issueKey);
  const watchers = await store.watchersOf(issueKey);
  const projects = new Set<string>([projectKey, ...(decision ? [decision.projectKey] : []), ...watchers.map((w) => w.projectKey)]);
  const views: Record<string, Awaited<ReturnType<typeof projectView>>> = {};
  for (const p of projects) {
    const has = (await store.listDecisions(p)).length > 0;
    if (has && (await jira.userCan('BROWSE_PROJECTS', { projectKey: p }))) views[p] = await projectView(p, `${issueKey} viewed`);
  }
  const all = Object.values(views).flatMap((v) => v.decisions);
  const self = decision ? all.find((d) => d.id === decision.id) ?? null : null;
  const affects = all
    .filter((d) => d.results.some((r) => r.evidence.includes(issueKey)))
    .map((d) => ({ ...d, results: d.results.filter((r) => r.evidence.includes(issueKey)) }));
  const canEdit = await jira.userCan('EDIT_ISSUES', { issueKey });
  const me = await jira.currentUser();
  const history = self && decision ? await store.listEvents(decision.projectKey, 30, decision.id) : [];
  return {
    issue: basics, canEdit, me,
    decision: self,
    history,
    project: decision ? views[decision.projectKey] ?? null : views[projectKey] ?? null,
    affects,
  };
}

// ------------------------------------------------------------------ mutations
/** Start tracking an issue if it is not tracked yet. Returns true when tracking started now. */
export async function ensureDecision(issueKey: string): Promise<boolean> {
  await store.ensureSchema();
  if (await store.getDecisionByIssue(issueKey)) return false;
  await createDecision(issueKey);
  return true;
}

export async function createDecision(issueKey: string, title?: string) {
  await store.ensureSchema();
  await requireEdit(issueKey);
  const basics = await jira.getIssueBasics(issueKey);
  if (!basics) throw new UserError(`Issue ${issueKey} not found.`);
  if (await store.getDecisionByIssue(issueKey)) throw new UserError(`${issueKey} already has a warrant.`);
  const me = await jira.currentUser();
  const d: store.StoredDecision = {
    id: store.newId('dec'), projectKey: basics.projectKey, issueKey: basics.key, title: (title || basics.summary).slice(0, 500),
    state: 'PENDING', headline: 'Add the conditions this sign-off depends on', evaluatedAt: null,
    createdBy: me.accountId, createdAt: store.nowIso(), sample: false,
  };
  await store.insertDecision(d);
  await store.insertEvent({ id: store.newId('ev'), projectKey: d.projectKey, decisionId: d.id, at: d.createdAt, fromState: 'PENDING', toState: 'PENDING', cause: `Warrant created by ${me.displayName}`, detail: null });
  return d;
}

const OPS: Op[] = ['eq', 'neq', 'lt', 'lte', 'gt', 'gte', 'contains', 'not_contains'];
const KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

const OP_WORDS: Record<string, string> = { eq: 'is', neq: 'is not', lt: 'is below', lte: 'is at most', gt: 'is above', gte: 'is at least', contains: 'contains', not_contains: 'does not contain' };

export interface AssumptionInput {
  kind: AssumptionKind; label?: string; issueKey?: string; field?: string; op?: Op; expected?: string | number | null;
  tolerance?: number | string; jql?: string; refIssueKey?: string; refField?: string; bufferDays?: number | string;
  upstreamIssueKey?: string; tolerateUpstreamDrift?: boolean;
  validDays?: number | string; expiresOn?: string;
}

export async function addAssumption(decisionIssueKey: string, input: AssumptionInput) {
  await store.ensureSchema();
  await requireEdit(decisionIssueKey);
  const d = await store.getDecisionByIssue(decisionIssueKey);
  if (!d) throw new UserError('Create a warrant for this issue first.');
  const a: Assumption = { id: store.newId('cond'), decisionId: d.id, kind: input.kind, label: (input.label ?? '').trim().slice(0, 200) };
  const upper = (k?: string) => sources.normalizeRef(k ?? '') ?? (k ?? '').trim().toUpperCase();
  const num = (v: unknown, name: string) => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new UserError(`${name} must be a non-negative number.`);
    return n;
  };
  const checkIssue = async (k: string) => {
    if (sources.isExternal(k)) {
      const v = await jira.readFieldValue(k, sources.fieldsFor(k)[0]?.id ?? 'title');
      if (v.t === 'missing') throw new UserError(`Can’t read ${k}: ${v.display}`);
      return;
    }
    if (!KEY_RE.test(k)) throw new UserError(`"${k}" is not a valid issue key, Confluence page link or GitHub link.`);
    if (!(await jira.getIssueBasics(k))) throw new UserError(`${k} does not exist or you cannot view it.`);
  };
  const checkField = async (k: string, f: string) => {
    if (!f) throw new UserError('Choose a field.');
    const v = await jira.readFieldValue(k, f);
    return v;
  };

  switch (input.kind) {
    case 'PIN': {
      a.issueKey = upper(input.issueKey); a.field = input.field;
      await checkIssue(a.issueKey);
      const v = await checkField(a.issueKey, a.field ?? '');
      if (v.t === 'missing') throw new UserError(`${a.issueKey} has no value in that field to pin.`);
      a.tolerance = num(input.tolerance, 'Tolerance') ?? 0;
      if (a.tolerance && v.t !== 'date' && v.t !== 'number') throw new UserError('An allowed change (±) only works for dates and numbers.');
      a.label ||= v.t === 'string' && v.v.length > 70 ? `${a.issueKey} ${a.field} stays as it was at sign-off` : `${a.issueKey} ${a.field} stays at ${v.display}${a.tolerance ? ` (±${a.tolerance}${v.t === 'date' ? ' days' : ''})` : ''}`;
      break;
    }
    case 'THRESHOLD': {
      a.issueKey = upper(input.issueKey); a.field = input.field; a.op = input.op ?? 'eq';
      if (!OPS.includes(a.op)) throw new UserError('Unknown operator.');
      await checkIssue(a.issueKey);
      const v = await checkField(a.issueKey, a.field ?? '');
      a.expected = input.expected ?? null;
      if (a.expected === null || a.expected === '') throw new UserError('Enter the value it must have.');
      if (v.t !== 'missing' && coerceOperand(a.expected, v).t === 'missing') throw new UserError(`"${a.expected}" is not comparable with ${a.field} (${v.t}).`);
      a.label ||= /^(@done|any done( status)?)$/i.test(String(a.expected).trim()) && a.field === 'status'
        ? `${a.issueKey} is finished (any Done status)`
        : `${a.issueKey} ${a.field} ${OP_WORDS[a.op] ?? a.op} ${a.expected}`;
      break;
    }
    case 'JQL_COUNT': {
      a.jql = (input.jql ?? '').trim(); a.op = input.op ?? 'eq';
      if (!a.jql) throw new UserError('Enter a JQL query.');
      if (a.jql.length > 1500) throw new UserError('JQL is too long.');
      const check = await jira.validateJql(a.jql);
      if (!check.ok) throw new UserError(`Jira rejected the query: ${check.message}`);
      a.expected = num(input.expected, 'Expected count') ?? 0;
      a.label ||= `Issues found by the search: ${OP_WORDS[a.op] ?? a.op} ${a.expected}`;
      break;
    }
    case 'DATE_ORDER': {
      a.issueKey = upper(input.issueKey); a.field = input.field || 'duedate';
      a.refIssueKey = upper(input.refIssueKey); a.refField = input.refField || 'duedate';
      await checkIssue(a.issueKey); await checkIssue(a.refIssueKey);
      const [va, vb] = await Promise.all([checkField(a.issueKey, a.field), checkField(a.refIssueKey, a.refField)]);
      if (va.t !== 'date' || vb.t !== 'date') throw new UserError('Both fields must currently hold dates.');
      a.bufferDays = num(input.bufferDays, 'Buffer') ?? 0;
      a.label ||= `${a.issueKey} is at least ${a.bufferDays} days before ${a.refIssueKey}`;
      break;
    }
    case 'DEPENDS_ON': {
      const up = await store.getDecisionByIssue(upper(input.upstreamIssueKey));
      if (!up) throw new UserError(`${upper(input.upstreamIssueKey)} has no warrant to depend on.`);
      if (up.projectKey !== d.projectKey) throw new UserError('Dependencies must be within the same project.');
      if (up.id === d.id) throw new UserError('A decision cannot depend on itself.');
      a.upstreamDecisionId = up.id;
      a.tolerateUpstreamDrift = input.tolerateUpstreamDrift !== false;
      a.label ||= `${up.issueKey} · ${up.title} stays valid${a.tolerateUpstreamDrift ? '' : ' (strict — no changes)'}`;
      break;
    }
    case 'REVIEW_BY': {
      const fixed = (input.expiresOn ?? '').trim();
      if (fixed) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fixed)) throw new UserError('Enter the expiry date as YYYY-MM-DD.');
        if (fixed < new Date().toISOString().slice(0, 10)) throw new UserError('The expiry date is already in the past.');
        a.expiresOn = fixed;
        a.label ||= `Sign-off is valid until ${dateValue(fixed).display}`;
      } else {
        const n = num(input.validDays, 'Number of days');
        if (!n || n < 1 || n > 3650) throw new UserError('Enter how many days a sign-off stays valid (1–3650).');
        a.validDays = Math.round(n);
        a.label ||= `Sign-off is valid for ${a.validDays} days`;
      }
      break;
    }
    default:
      throw new UserError('Unknown check type.');
  }
  const existing = await store.listAssumptions([d.id]);
  await store.insertAssumption(a, existing.length, d.projectKey);
  await resetSignoffsIfAny(d, `Condition added: ${a.label}`);
  await evaluateProject(d.projectKey, `Condition added to ${d.issueKey}`);
  return a;
}

export async function removeAssumption(decisionIssueKey: string, assumptionId: string) {
  await store.ensureSchema();
  await requireEdit(decisionIssueKey);
  const d = await store.getDecisionByIssue(decisionIssueKey);
  if (!d) throw new UserError('No warrant on this issue.');
  const list = await store.listAssumptions([d.id]);
  const a = list.find((x) => x.id === assumptionId);
  if (!a) throw new UserError('Condition not found.');
  await store.deleteAssumption(assumptionId);
  await resetSignoffsIfAny(d, `Condition removed: ${a.label}`);
  await evaluateProject(d.projectKey, `Condition removed from ${d.issueKey}`);
}

/** Changing the conditions after sign-off invalidates the sign-offs (no silent loophole). */
async function resetSignoffsIfAny(d: store.StoredDecision, why: string) {
  const approvals = (await store.listApprovals([d.id])).filter((a) => !a.revokedAt);
  if (!approvals.length) return;
  const at = store.nowIso();
  for (const ap of approvals) await store.revokeApprovals(d.id, ap.approverAccountId, at);
  await store.insertEvent({ id: store.newId('ev'), projectKey: d.projectKey, decisionId: d.id, at, fromState: d.state, toState: d.state, cause: `${why} — ${approvals.length} sign-off${approvals.length > 1 ? 's' : ''} reset`, detail: null });
}

export async function signOff(decisionIssueKey: string, note?: string) {
  await store.ensureSchema();
  await requireEdit(decisionIssueKey);
  const d = await store.getDecisionByIssue(decisionIssueKey);
  if (!d) throw new UserError('No warrant on this issue.');
  const me = await jira.currentUser();
  const model = await loadModel(d.projectKey);
  const own = model.assumptions.filter((a) => a.decisionId === d.id);
  if (!own.length) throw new UserError('Add at least one check before signing off.');
  const facts = await jira.fetchFacts(model.assumptions);
  const evals = evaluateAll(model, facts);
  const states = Object.fromEntries(Object.entries(evals).map(([k, v]) => [k, v.state]));
  const current = evals[d.id];
  // A new sign-off restarts a "N days after sign-off" expiry, so an expired relative check does not stop re-signing.
  const renews = (id: string) => { const a = own.find((x) => x.id === id); return a?.kind === 'REVIEW_BY' && !a.expiresOn; };
  const failing = current.results.filter((r) => r.kind !== 'DEPENDS_ON' && r.status === 'FAILS' && r.kind !== 'PIN' && !renews(r.assumptionId));
  const unknown = current.results.filter((r) => r.status === 'UNKNOWN' || r.observed.t === 'missing');
  if (failing.length) throw new UserError(`Can’t sign off yet: ${failing.map((f) => `${f.label} (${f.reason})`).join('; ')}`);
  if (unknown.length) throw new UserError(`Can’t sign off yet — WARRANT can’t read: ${unknown.map((u) => u.label).join(', ')}`);
  const original = originalSigners(current);
  if (original.length && !original.some((s) => s.accountId === me.accountId)
    && !(await jira.userCan('ADMINISTER_PROJECTS', { projectKey: d.projectKey }))) {
    throw new UserError(`This sign-off was cancelled when a check failed. Only ${original.map((s) => s.name).join(' or ')} (who signed before) or a project admin can sign off again.`, 'FORBIDDEN');
  }
  if (current.upstream.some((u) => !u.acceptable)) throw new UserError('Can’t sign off yet — a decision this one relies on needs attention first.');
  const snapshot = snapshotFor(d.id, model, facts, states);
  const approval: Approval = {
    id: store.newId('apv'), decisionId: d.id, approverAccountId: me.accountId, approverName: me.displayName,
    approvedAt: store.nowIso(), snapshot, note: note?.trim() || undefined,
  };
  const fp = fingerprint({ decision: d.id, snapshot, at: approval.approvedAt, by: me.accountId });
  await store.revokeApprovals(d.id, me.accountId, approval.approvedAt); // supersede my earlier sign-off
  await store.insertApproval(approval, fp);
  await store.insertEvent({ id: store.newId('ev'), projectKey: d.projectKey, decisionId: d.id, at: approval.approvedAt, fromState: d.state, toState: d.state, cause: `Signed off by ${me.displayName}`, detail: { fingerprint: fp, note: approval.note ?? null, evidence: Object.fromEntries(own.map((a) => [a.label, snapshot[a.id]?.display])) } });
  await evaluateProject(d.projectKey, `Signed off by ${me.displayName}`);
  return { fingerprint: fp };
}

export async function revokeSignOff(decisionIssueKey: string) {
  await store.ensureSchema();
  await requireEdit(decisionIssueKey);
  const d = await store.getDecisionByIssue(decisionIssueKey);
  if (!d) throw new UserError('No warrant on this issue.');
  const me = await jira.currentUser();
  await store.revokeApprovals(d.id, me.accountId, store.nowIso());
  await store.insertEvent({ id: store.newId('ev'), projectKey: d.projectKey, decisionId: d.id, at: store.nowIso(), fromState: d.state, toState: d.state, cause: `Sign-off withdrawn by ${me.displayName}`, detail: null });
  await evaluateProject(d.projectKey, `Sign-off withdrawn by ${me.displayName}`);
}

export async function removeDecision(decisionIssueKey: string) {
  await store.ensureSchema();
  await requireEdit(decisionIssueKey);
  const d = await store.getDecisionByIssue(decisionIssueKey);
  if (!d) return;
  const model = await loadModel(d.projectKey);
  const dependents = model.assumptions.filter((a) => a.kind === 'DEPENDS_ON' && a.upstreamDecisionId === d.id);
  if (dependents.length) throw new UserError(`${dependents.length} other decision(s) depend on this one. Remove those conditions first.`);
  await store.deleteDecision(d.id);
  await jira.syncLabels(d.issueKey, 'NONE');
}

// ------------------------------------------------------------------ what-if (read-only)
export interface WhatIfInput {
  changes: { issueKey: string; field: string; shiftDays?: number; value?: string | number }[];
  jqlCounts?: { jql: string; count: number }[];
  /** Move "today" forward to see which sign-offs would expire. */
  daysFromToday?: number;
}

export async function simulate(projectKey: string, input: WhatIfInput) {
  await store.ensureSchema();
  await requireBrowse(projectKey);
  const model = await loadModel(projectKey);
  const facts = await jira.fetchFacts(model.assumptions);
  const overrides: Override[] = [];
  const described: string[] = [];
  for (const c of input.changes ?? []) {
    const key = c.issueKey.trim().toUpperCase();
    const cur: CanonicalValue | undefined = facts.issues[key]?.[c.field];
    let value: CanonicalValue;
    if (c.shiftDays !== undefined && c.shiftDays !== null && String(c.shiftDays) !== '') {
      if (!cur || cur.t !== 'date') throw new UserError(`${key} ${c.field} is not a date used by any condition.`);
      value = dateValue(addDays(cur.v, Number(c.shiftDays)));
      described.push(`${key} ${c.field}: ${cur.display} → ${value.display} (${Number(c.shiftDays) > 0 ? '+' : ''}${c.shiftDays} d)`);
    } else {
      value = cur && cur.t !== 'missing' ? coerceOperand(c.value ?? null, cur) : canonicalize(c.value ?? null, c.field);
      if (value.t === 'missing') throw new UserError(`Could not interpret "${c.value}" for ${key} ${c.field}.`);
      described.push(`${key} ${c.field}: ${cur?.display ?? '—'} → ${value.display}`);
    }
    overrides.push({ issueKey: key, field: c.field, value });
  }
  const jqlOverrides: Record<string, number> = {};
  for (const j of input.jqlCounts ?? []) {
    jqlOverrides[j.jql] = Number(j.count);
    described.push(`Query count → ${j.count}`);
  }
  let today: string | undefined;
  const ahead = Number(input.daysFromToday ?? 0);
  if (Number.isFinite(ahead) && ahead > 0 && facts.today) {
    today = addDays(facts.today, Math.min(Math.round(ahead), 3650));
    described.push(`Today → ${today} (+${Math.round(ahead)} days)`);
  }
  const res = whatIf(model, facts, overrides, jqlOverrides, today);
  const byId = new Map(model.decisions.map((d) => [d.id, d]));
  return {
    scenario: described,
    impacts: res.impacts.map((i) => ({
      decisionId: i.decisionId, issueKey: byId.get(i.decisionId)?.issueKey, title: byId.get(i.decisionId)?.title,
      before: i.before, after: i.after, changed: i.changed,
      failing: i.failing.map((f) => ({ label: f.label, reason: f.reason })),
      path: i.path.map((p) => byId.get(p)?.issueKey ?? p),
      conditions: Object.fromEntries((res.after[i.decisionId]?.results ?? []).map((r) => [r.assumptionId, r.status])),
    })),
    summary: summarise(res.impacts.filter((i) => i.changed).map((i) => i.after)),
    note: 'Simulation only — nothing in Jira was changed.',
  };
}

function summarise(states: DecisionState[]): string {
  if (!states.length) return 'Nothing changes — the plan can absorb this.';
  const c = (s: DecisionState) => states.filter((x) => x === s).length;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const parts = [
    c('STALE') && `${n(c('STALE'), 'sign-off would need review', 'sign-offs would need review')}`,
    c('UNVERIFIABLE') && `${n(c('UNVERIFIABLE'), 'sign-off could not be checked', 'sign-offs could not be checked')}`,
    c('BLOCKED') && `${n(c('BLOCKED'), 'decision would go on hold', 'decisions would go on hold')}`,
    c('DRIFTED') && `${n(c('DRIFTED'), 'would change but stay OK', 'would change but stay OK')}`,
    c('WARRANTED') && `${n(c('WARRANTED'), 'would become valid again', 'would become valid again')}`,
  ].filter(Boolean);
  return parts.join(', ');
}

// ------------------------------------------------------------------ triggers
/** When a decision's own issue is deleted, drop its record. Returns the project to re-check, if any. */
export async function forgetDeletedDecision(issueKey: string): Promise<string | null> {
  await store.ensureSchema();
  const d = await store.getDecisionByIssue(issueKey);
  if (!d) return null;
  await store.deleteDecision(d.id);
  return d.projectKey;
}

export async function projectsAffectedByIssue(issueKey: string): Promise<string[]> {
  await store.ensureSchema();
  const direct = (await store.watchersOf(issueKey)).map((w) => w.projectKey);
  const jql = await store.projectsWithJqlConditions();
  return [...new Set([...direct, ...jql])];
}

export async function sweepAll(cause: string) {
  await store.ensureSchema();
  const keys = await store.listAllProjectKeys();
  const out: Record<string, number> = {};
  for (const k of keys) {
    try {
      const r = await evaluateProject(k, cause);
      out[k] = r.transitions.length;
    } catch (e) {
      console.error('sweep failed', k, String(e));
    }
  }
  return out;
}
