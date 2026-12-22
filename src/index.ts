import Resolver from '@forge/resolver';
import { Queue } from '@forge/events';
import * as service from './service';
import * as seed from './seed';
import * as store from './store';
import * as jira from './jira';
import * as sources from './sources';
import { UserError } from './service';

// ============================================================== UI resolvers
const resolver = new Resolver();

type Ctx = { extension?: { issue?: { key?: string }; project?: { key?: string } } };
const issueKeyOf = (ctx: Ctx, payload: Record<string, unknown>) => String(payload.issueKey ?? ctx.extension?.issue?.key ?? '');
const projectKeyOf = (ctx: Ctx, payload: Record<string, unknown>) => String(payload.projectKey ?? ctx.extension?.project?.key ?? '');

/** Uniform envelope so the UI can render failures instead of blank panels. */
function define(name: string, fn: (payload: Record<string, unknown>, ctx: Ctx) => Promise<unknown>) {
  resolver.define(name, async ({ payload, context }) => {
    const t0 = Date.now();
    const where = (context as Ctx)?.extension?.issue?.key ?? (context as Ctx)?.extension?.project?.key ?? '-';
    if (name !== 'projectView' && name !== 'issueView') console.log(`resolver ${name} started on ${where}`);
    try {
      const data = await fn((payload ?? {}) as Record<string, unknown>, context as Ctx);
      console.log(`resolver ${name} ok on ${where} in ${Date.now() - t0} ms`);
      return { ok: true, data };
    } catch (e) {
      if (e instanceof UserError) {
        console.warn(`resolver ${name} refused on ${where}: ${e.message}`);
        return { ok: false, error: e.message, code: e.code };
      }
      console.error(`resolver ${name} failed`, e);
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, error: `Something went wrong: ${msg.slice(0, 300)}`, code: 'INTERNAL' };
    }
  });
}

define('issueView', (p, c) => service.issueView(issueKeyOf(c, p), projectKeyOf(c, p)));
define('projectView', (p, c) => service.projectView(projectKeyOf(c, p)));
define('createDecision', (p, c) => service.createDecision(issueKeyOf(c, p), p.title as string | undefined));
define('removeDecision', (p, c) => service.removeDecision(issueKeyOf(c, p)));
define('addCondition', (p, c) => service.addAssumption(issueKeyOf(c, p), p.condition as service.AssumptionInput));
define('removeCondition', (p, c) => service.removeAssumption(issueKeyOf(c, p), String(p.conditionId)));
define('signOff', (p, c) => service.signOff(issueKeyOf(c, p), p.note as string | undefined));
define('revokeSignOff', (p, c) => service.revokeSignOff(issueKeyOf(c, p)));
define('simulate', (p, c) => service.simulate(projectKeyOf(c, p), p as unknown as service.WhatIfInput));
define('recheck', async (p, c) => {
  const projectKey = projectKeyOf(c, p);
  const r = await service.evaluateProject(projectKey, 'Manual re-check');
  return { transitions: r.transitions.length };
});
define('loadSample', (p, c) => seed.loadSampleProgram(projectKeyOf(c, p)));
define('removeSample', (p, c) => seed.removeSampleWarrants(projectKeyOf(c, p)));
define('fields', () => jira.listFields());
define('readField', (p) => {
  const k = sources.normalizeRef(String(p.issueKey)) ?? String(p.issueKey).toUpperCase();
  return jira.readFieldValue(k, String(p.field));
});
define('sourceFields', async (p) => {
  const id = sources.normalizeRef(String(p.ref ?? ''));
  if (!id || (id.startsWith('github:') && !sources.GITHUB_ENABLED)) return null;
  return { id, fields: sources.fieldsFor(id), link: sources.linkFor(id) };
});
define('validateJql', (p) => jira.validateJql(String(p.jql ?? '')));

export const handler = resolver.getDefinitions();

// ============================================================== product events → queue
const evalQueue = new Queue({ key: 'warrant-eval' });

interface IssueEvent {
  issue?: { key?: string };
  changelog?: { items?: { field?: string; fieldId?: string; fromString?: string | null; toString?: string | null; from?: string | null; to?: string | null }[] };
  selfGenerated?: boolean;
  eventType?: string;
}

export async function onIssueEvent(event: IssueEvent) {
  const key = event.issue?.key;
  if (!key || event.selfGenerated) return;
  const items = event.changelog?.items ?? [];
  // Our own label write-back never re-triggers evaluation.
  if (items.length && items.every((i) => (i.fieldId ?? i.field) === 'labels' && /warrant-(stale|blocked|unverifiable)/.test(`${i.fromString ?? ''} ${i.toString ?? ''}`))) return;
  const deleted = !!event.eventType?.includes('deleted');
  // A deleted decision issue takes its sign-off record with it; decisions relying on it go on hold.
  const removedDecision = deleted ? await service.forgetDeletedDecision(key) : null;
  const projects = [...new Set([...(await service.projectsAffectedByIssue(key)), ...(removedDecision ? [removedDecision] : [])])];
  if (!projects.length) return;
  const what = deleted
    ? 'was deleted'
    : items.length
      ? items.slice(0, 3).map((i) => `${i.field ?? i.fieldId}: ${i.fromString ?? i.from ?? '∅'} → ${i.toString ?? i.to ?? '∅'}`).join(', ')
      : event.eventType?.includes('created') ? 'created' : 'updated';
  await evalQueue.push({ body: { projects, cause: `${key} ${what}`.slice(0, 480) } });
}

export async function onEvalJob(event: { body?: { projects?: string[]; cause?: string } }) {
  const projects = event.body?.projects ?? [];
  for (const p of projects) {
    try {
      const r = await service.evaluateProject(p, event.body?.cause ?? 'Jira change');
      console.log(`evaluated ${p}: ${r.transitions.length} transition(s)`);
    } catch (e) {
      console.error('evaluation failed', p, String(e));
    }
  }
}

export async function onSchedule() {
  const r = await service.sweepAll('Scheduled re-check');
  console.log('sweep', JSON.stringify(r));
}

// ============================================================== install / upgrade → schema
const migrateQueue = new Queue({ key: 'warrant-migrate' });
export async function onInstalled() {
  await migrateQueue.push({ body: { reason: 'install-or-upgrade' } });
}
export async function onMigrate() {
  await store.ensureSchema();
}

// ============================================================== Rovo actions + MCP tools
type ActionPayload = Record<string, unknown> & { context?: { jira?: { issueKey?: string; projectKey?: string } } };

async function action<T>(name: string, fn: () => Promise<T>) {
  const t0 = Date.now();
  try {
    const r = await fn();
    console.log(`agent action ${name} ok in ${Date.now() - t0} ms`);
    return r;
  } catch (e) {
    console.log(`agent action ${name} error: ${e instanceof Error ? e.message : String(e)}`);
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

const pk = (p: ActionPayload) => String(p.projectKey ?? p.context?.jira?.projectKey ?? '').trim().toUpperCase();
const ik = (p: ActionPayload) => String(p.issueKey ?? p.context?.jira?.issueKey ?? '').trim().toUpperCase();

export async function actionListDecisions(payload: ActionPayload) {
  return action('actionListDecisions', async () => {
    const projectKey = pk(payload);
    if (!projectKey) throw new UserError('Provide a projectKey.');
    const v = await service.projectView(projectKey, 'Queried via Rovo/MCP');
    const filter = String(payload.state ?? '').toUpperCase();
    return {
      projectKey, counts: v.counts,
      decisions: v.decisions.filter((d) => !filter || d.state === filter).map((d) => ({
        issueKey: d.issueKey, title: d.title, state: d.state, headline: d.headline,
        failingConditions: d.results.filter((r) => r.status === 'FAILS').map((r) => `${r.label}: ${r.reason}`),
      })),
    };
  });
}

export async function actionExplainDecision(payload: ActionPayload) {
  return action('actionExplainDecision', async () => {
    const issueKey = ik(payload);
    if (!issueKey) throw new UserError('Provide the issueKey of the decision.');
    const v = await service.issueView(issueKey, '');
    if (!v.decision) return { issueKey, hasWarrant: false, note: `${issueKey} has no warrant.`, evidenceFor: v.affects.map((d) => ({ issueKey: d.issueKey, title: d.title, state: d.state })) };
    const d = v.decision;
    return {
      issueKey, title: d.title, state: d.state, headline: d.headline,
      conditions: d.results.map((r) => ({ condition: r.label, status: r.status, now: r.observed, atSignOff: r.atApproval, detail: r.reason, evidence: r.evidence })),
      signOffs: d.approvals.map((a) => ({ by: a.name, at: a.at, stillValid: !a.superseded, fingerprint: a.fingerprint })),
      dependsOn: d.upstream.map((u) => ({ issueKey: u.issueKey, title: u.title, state: u.state, acceptable: u.acceptable })),
      dependents: d.downstream.map((x) => ({ issueKey: x.issueKey, title: x.title, state: x.state })),
      recentHistory: (v.project?.events ?? []).filter((e) => e.decisionId === d.id).slice(0, 5).map((e) => ({ at: e.at, change: `${e.fromState} → ${e.toState}`, cause: e.cause })),
    };
  });
}

export async function actionImpactOfIssue(payload: ActionPayload) {
  return action('actionImpactOfIssue', async () => {
    const issueKey = ik(payload);
    if (!issueKey) throw new UserError('Provide an issueKey.');
    const v = await service.issueView(issueKey, '');
    return {
      issueKey,
      isDecision: !!v.decision,
      decisionsRelyingOnThisIssue: v.affects.map((d) => ({
        issueKey: d.issueKey, title: d.title, state: d.state,
        conditions: d.results.map((r) => ({ condition: r.label, status: r.status, detail: r.reason })),
        downstream: d.downstream.map((x) => x.issueKey),
      })),
    };
  });
}

export async function actionWhatIf(payload: ActionPayload) {
  return action('actionWhatIf', async () => {
    const issueKey = ik(payload);
    if (!issueKey) throw new UserError('Provide the issueKey you want to change hypothetically.');
    const field = String(payload.field ?? 'duedate');
    const shiftDays = payload.shiftDays === undefined || payload.shiftDays === null || payload.shiftDays === '' ? undefined : Number(payload.shiftDays);
    const value = payload.newValue === undefined ? undefined : String(payload.newValue);
    if (shiftDays === undefined && value === undefined) throw new UserError('Provide shiftDays (for dates) or newValue.');
    let projectKey = pk(payload);
    if (!projectKey) {
      const watchers = await service.projectsAffectedByIssue(issueKey);
      projectKey = watchers[0] ?? issueKey.split('-')[0];
    }
    return service.simulate(projectKey, { changes: [{ issueKey, field, shiftDays, value }] });
  });
}

// ============================================================== Workflow gate (jira:workflowValidator)
/**
 * Blocks a transition (e.g. Approve, Release) while the work item's warrant is stale, blocked or unsigned.
 * Fails open on internal errors so a platform hiccup never locks a team out of its own workflow.
 */
export async function onGate(args: { issue?: { key?: string } }) {
  const key = args?.issue?.key;
  if (!key) return { result: true };
  try {
    const g = await service.gateCheck(key);
    return g.allowed ? { result: true } : { result: false, errorMessage: g.message };
  } catch (e) {
    console.error('WARRANT gate failed open', key, String(e));
    return { result: true };
  }
}

/** Agent pre-check: "may I act on this?" Agents (Rovo, assignable agents, Claude Code via MCP) call this before changing work. */
export async function actionCheckBeforeAct(payload: ActionPayload) {
  return action('actionCheckBeforeAct', async () => {
    const issueKey = ik(payload);
    if (!issueKey) throw new UserError('Provide the issueKey you intend to act on.');
    const v = await service.issueView(issueKey, '');
    const relying = v.affects.map((d) => ({ issueKey: d.issueKey, title: d.title, state: d.state }));
    if (!v.decision) {
      return {
        issueKey, safeToProceed: true, isDecision: false,
        note: relying.length
          ? `${issueKey} has no warrant itself, but ${relying.length} sign-off(s) rely on it. Changing it may invalidate them — run warrant-what-if first.`
          : `${issueKey} carries no warrant and no sign-off relies on it.`,
        signOffsRelyingOnThisIssue: relying,
      };
    }
    const d = v.decision;
    const byKey = new Map(d.upstream.map((u) => [u.decisionId, u.issueKey]));
    const g = service.gateFrom(issueKey, { ...d, needsReapproval: d.needsReapproval }, (id) => byKey.get(id) ?? id, true);
    return {
      issueKey, safeToProceed: g.allowed, isDecision: true, state: g.state, status: g.state ? service.PLAIN_STATE_LABEL[g.state] : null, headline: g.headline,
      reasons: g.reasons, humanReapprovalRequired: g.mustReapprove,
      instruction: g.allowed
        ? 'The sign-off covers current facts. Proceed, and re-check if you change any evidence.'
        : 'Do not proceed. Report the reasons to a human approver; only a human can re-approve.',
      signOffsRelyingOnThisIssue: relying,
    };
  });
}

// Natural language → check. Rovo's own model turns the person's sentence into these inputs;
// WARRANT validates them exactly like the form does. Only a person can sign off.
const CHECK_KINDS: Record<string, service.AssumptionInput['kind']> = {
  'date-gap': 'DATE_ORDER', 'search-count': 'JQL_COUNT', 'must-be': 'THRESHOLD',
  'must-not-change': 'PIN', 'relies-on': 'DEPENDS_ON', expiry: 'REVIEW_BY',
};
const RULES: Record<string, string> = {
  '=': 'eq', '==': 'eq', eq: 'eq', is: 'eq', '!=': 'neq', '≠': 'neq', neq: 'neq', 'is not': 'neq',
  '<': 'lt', lt: 'lt', '<=': 'lte', '≤': 'lte', lte: 'lte', 'at most': 'lte', '>': 'gt', gt: 'gt', '>=': 'gte', '≥': 'gte', gte: 'gte', 'at least': 'gte',
};
export async function actionAddCheck(payload: ActionPayload) {
  return action('actionAddCheck', async () => {
    const issueKey = ik(payload);
    if (!issueKey) throw new UserError('Provide the decision issue key.');
    const type = String(payload.checkType ?? '').trim().toLowerCase();
    const kind = CHECK_KINDS[type];
    if (!kind) throw new UserError(`Unknown check type "${type}". Use one of: ${Object.keys(CHECK_KINDS).join(', ')}.`);
    const str = (k: string) => (payload[k] === undefined || payload[k] === null ? undefined : String(payload[k]).trim());
    const rule = RULES[(str('rule') ?? '=').toLowerCase()] ?? 'eq';
    const days = str('days');
    const input: service.AssumptionInput = { kind, label: str('name') };
    if (kind === 'DATE_ORDER') Object.assign(input, { issueKey: str('targetIssueKey'), field: str('field') || 'duedate', refIssueKey: str('laterIssueKey'), refField: str('field') || 'duedate', bufferDays: days ?? 0 });
    if (kind === 'JQL_COUNT') Object.assign(input, { jql: str('jql'), op: rule, expected: str('value') ?? 0 });
    if (kind === 'THRESHOLD') Object.assign(input, { issueKey: str('targetIssueKey'), field: str('field'), op: rule, expected: str('value') });
    if (kind === 'PIN') Object.assign(input, { issueKey: str('targetIssueKey'), field: str('field'), tolerance: days ?? 0 });
    if (kind === 'DEPENDS_ON') Object.assign(input, { upstreamIssueKey: str('targetIssueKey'), tolerateUpstreamDrift: (str('rule') ?? '').toLowerCase() !== 'strict' });
    if (kind === 'REVIEW_BY') {
      const v = str('value');
      const date = v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
      Object.assign(input, { validDays: date ? undefined : days ?? 30, expiresOn: date });
    }
    const started = await service.ensureDecision(issueKey);
    const a = await service.addAssumption(issueKey, input);
    return {
      issueKey, added: a.label, checkType: type, startedTracking: started,
      note: 'Check added. Existing sign-offs on this issue were cleared — a person must review and sign off in the WARRANT panel. Agents cannot sign off.',
    };
  });
}

// Confluence page edited → re-check every project with a check on that page.
export async function onConfluenceEvent(event: { content?: { id?: string | number }; page?: { id?: string | number }; eventType?: string }) {
  const id = event.content?.id ?? event.page?.id;
  if (!id) return;
  const ref = `confluence:${id}`;
  const projects = await service.projectsAffectedByIssue(ref);
  if (!projects.length) return;
  await evalQueue.push({ body: { projects, cause: `Confluence page ${id} ${event.eventType?.includes('trashed') ? 'was deleted' : 'was edited'}` } });
}
