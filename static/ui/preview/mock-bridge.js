/**
 * Local preview only (never shipped): a stand-in for @forge/bridge that runs the REAL engine
 * over an in-memory copy of the sample program, so screens can be inspected without Jira.
 * URL params: ?mode=issue|project&key=KLR-6&scenario=baseline|supplier|ncr|drift|evidence|empty&sim=1
 */
import {
  evaluateAll, snapshotFor, whatIf, dateValue, addDays, fingerprint, evidenceIssueKeys,
} from '../../../src/engine/index.ts';

const params = new URLSearchParams(location.search);
const MODE = params.get('mode') ?? 'project';
const KEY = params.get('key') ?? 'KLR-15';
const SCEN = params.get('scenario') ?? 'baseline';

const today = '2026-12-21';
const plus = (n) => addDays(today, n);
const issues = {
  'KLR-10': { summary: 'Supplier commitment · HD-20 Rev C harmonic drive delivery', duedate: plus(40), status: 'To Do' },
  'KLR-11': { summary: 'Qualification campaign · J3 actuator thermal-vacuum test', duedate: plus(70), status: 'To Do' },
  'KLR-12': { summary: 'Test rig · TVAC chamber fixture for J3', status: 'Done' },
  'KLR-13': { summary: 'NCR-0117 · Rev B bearing preload out of tolerance', status: 'Done' },
  'KLR-14': { summary: 'Milestone · Arm subsystem Critical Design Review (CDR)', duedate: plus(85), status: 'To Do' },
};
const JQL = 'project = "KLR" AND labels = "ncr" AND labels = "j3-actuator" AND statusCategory != Done';
const decisions = [
  { id: 'd1', issueKey: 'KLR-15', title: 'ECO-042 · Adopt Rev C harmonic drive in J3 wrist actuator' },
  { id: 'd2', issueKey: 'KLR-16', title: 'Proceed to J3 qualification testing' },
  { id: 'd3', issueKey: 'KLR-17', title: 'Release flight-unit purchase order (3 × J3 actuators)' },
  { id: 'd4', issueKey: 'KLR-18', title: 'Present arm subsystem at CDR' },
];
const assumptions = [
  { id: 'c1', decisionId: 'd1', kind: 'DATE_ORDER', label: 'Rev C drives arrive ≥ 14 days before qualification starts', issueKey: 'KLR-10', field: 'duedate', refIssueKey: 'KLR-11', refField: 'duedate', bufferDays: 14 },
  { id: 'c2', decisionId: 'd1', kind: 'JQL_COUNT', label: 'No open nonconformances on the J3 actuator', jql: JQL, op: 'eq', expected: 0 },
  { id: 'c3', decisionId: 'd1', kind: 'PIN', label: 'Qualification start date as planned (±7 days)', issueKey: 'KLR-11', field: 'duedate', tolerance: 7 },
  { id: 'c4', decisionId: 'd2', kind: 'DEPENDS_ON', label: 'ECO-042 (Rev C adoption) remains valid', upstreamDecisionId: 'd1', tolerateUpstreamDrift: true },
  { id: 'c5', decisionId: 'd2', kind: 'THRESHOLD', label: 'TVAC test rig is complete', issueKey: 'KLR-12', field: 'status', op: 'eq', expected: 'any done' },
  { id: 'c6', decisionId: 'd2', kind: 'DATE_ORDER', label: 'Qualification starts ≥ 10 days before CDR', issueKey: 'KLR-11', field: 'duedate', refIssueKey: 'KLR-14', refField: 'duedate', bufferDays: 10 },
  { id: 'c7', decisionId: 'd3', kind: 'DEPENDS_ON', label: 'ECO-042 holds exactly as approved (no drift)', upstreamDecisionId: 'd1', tolerateUpstreamDrift: false },
  { id: 'c8', decisionId: 'd3', kind: 'DEPENDS_ON', label: 'Qualification go-ahead remains valid', upstreamDecisionId: 'd2', tolerateUpstreamDrift: true },
  { id: 'c9', decisionId: 'd4', kind: 'DEPENDS_ON', label: 'Qualification go-ahead remains valid', upstreamDecisionId: 'd2', tolerateUpstreamDrift: true },
  { id: 'c10', decisionId: 'd4', kind: 'PIN', label: 'CDR date unchanged', issueKey: 'KLR-14', field: 'duedate', tolerance: 0 },
  { id: 'c11', decisionId: 'd3', kind: 'REVIEW_BY', label: 'Purchase-order sign-off is valid for 30 days', validDays: 30 },
];
const facts = () => ({
  issues: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, {
    ...(v.duedate ? { duedate: dateValue(v.duedate) } : {}),
    status: { t: 'status', v: v.status, display: v.status, category: v.status === 'Done' ? 'done' : 'new' },
  }])),
  jqlCounts: { [JQL]: state.ncr },
  today: state.today,
});
const state = { ncr: 0, today };
const model = { decisions, assumptions, approvals: [] };
for (const d of decisions) {
  const f = facts();
  const states = Object.fromEntries(Object.entries(evaluateAll(model, f)).map(([k, v]) => [k, v.state]));
  const snap = snapshotFor(d.id, model, f, states);
  model.approvals.push({ id: `a-${d.id}`, decisionId: d.id, approverAccountId: 'u1', approverName: 'Priya Raman', approvedAt: '2026-12-09T10:00:00Z', snapshot: snap, fingerprint: fingerprint(snap) });
  if (d.id === 'd1') {
    model.approvals.push({ id: `b-${d.id}`, decisionId: d.id, approverAccountId: 'u2', approverName: 'Marco Lindqvist', approvedAt: '2026-12-09T11:30:00Z', snapshot: snap, fingerprint: fingerprint({ x: snap }) });
  }
}
const prevStates = Object.fromEntries(Object.entries(evaluateAll(model, facts())).map(([k, v]) => [k, v.state]));
if (SCEN === 'supplier') issues['KLR-10'].duedate = plus(60);
if (SCEN === 'ncr') state.ncr = 1;
if (SCEN === 'drift') issues['KLR-11'].duedate = plus(75);
if (SCEN === 'deleted') delete issues['KLR-12'];

function buildView() {
  const f = facts();
  const ev = evaluateAll(model, f);
  const byId = new Map(decisions.map((d) => [d.id, d]));
  const ds = decisions.map((d) => {
    const e = ev[d.id];
    return {
      id: d.id, issueKey: d.issueKey, title: d.title, state: e.state, headline: e.headline, sample: true, evaluatedAt: new Date().toISOString(),
      results: e.results.map((r) => ({
        assumptionId: r.assumptionId, kind: r.kind, label: r.label, status: r.status, reason: r.reason, observed: r.observed.display,
        atApproval: r.atApproval?.display ?? null, evidence: r.evidenceIssueKeys, restricted: false, spec: assumptions.find((a) => a.id === r.assumptionId),
      })),
      approvals: e.activeApprovals.map((a) => ({ id: a.id, name: a.approverName, accountId: a.approverAccountId, at: a.approvedAt, fingerprint: a.fingerprint, superseded: e.supersededApprovalIds.includes(a.id), voided: !!a.voidedAt })),
      needsReapproval: e.needsReapproval, resignBy: e.needsReapproval ? ['Priya Raman'] : [],
      upstream: e.upstream.map((u) => ({ ...u, issueKey: byId.get(u.decisionId).issueKey, title: byId.get(u.decisionId).title })),
      downstream: assumptions.filter((a) => a.kind === 'DEPENDS_ON' && a.upstreamDecisionId === d.id).map((a) => ({ decisionId: a.decisionId, issueKey: byId.get(a.decisionId).issueKey, title: byId.get(a.decisionId).title, state: ev[a.decisionId].state, tolerant: a.tolerateUpstreamDrift !== false })),
    };
  });
  const counts = { WARRANTED: 0, DRIFTED: 0, STALE: 0, BLOCKED: 0, PENDING: 0, UNVERIFIABLE: 0 };
  ds.forEach((d) => counts[d.state]++);
  const events = ds.filter((d) => d.state !== prevStates[d.id]).map((d, i) => ({
    id: `e${i}`, projectKey: 'KLR', decisionId: d.id, issueKey: d.issueKey, at: new Date(Date.now() - i * 1000).toISOString(),
    fromState: prevStates[d.id], toState: d.state,
    cause: SCEN === 'supplier' ? 'KLR-10 Due Date: 30 Jan 2027 → 19 Feb 2027' : SCEN === 'ncr' ? 'KLR-19 created' : SCEN === 'deleted' ? 'KLR-12 was deleted' : 'KLR-11 Due Date: 1 Mar 2027 → 6 Mar 2027',
    detail: { results: d.results.filter((r) => r.status === 'FAILS' || r.status === 'DRIFTED').map((r) => ({ label: r.label, reason: r.reason })) },
  })).concat(decisions.map((d, i) => ({ id: `s${i}`, projectKey: 'KLR', decisionId: d.id, issueKey: d.issueKey, at: '2026-12-09T10:00:00Z', fromState: 'PENDING', toState: 'PENDING', cause: 'Signed off by Priya Raman', detail: null })));
  return {
    projectKey: 'KLR', generatedAt: new Date().toISOString(), decisions: SCEN === 'empty' ? [] : ds, counts, events,
    evidence: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { summary: v.summary, status: v.status, dueDate: v.duedate ?? null, visible: true }])),
    jqlErrors: [],
    tryThis: SCEN === 'baseline' ? ['Open KLR-10 and move its Due date 20 days later.', 'Use Try a change below to preview a 2-week slip first.', 'Look ahead 31 days to see the purchase-order sign-off expire.'] : [],
  };
}

const handlers = {
  projectView: () => buildView(),
  issueView: () => {
    const v = buildView();
    const decision = v.decisions.find((d) => d.issueKey === KEY) ?? null;
    const affects = v.decisions.filter((d) => d.results.some((r) => r.evidence.includes(KEY))).map((d) => ({ ...d, results: d.results.filter((r) => r.evidence.includes(KEY)) }));
    return { issue: { key: KEY, summary: issues[KEY]?.summary ?? decision?.title }, canEdit: true, me: { accountId: 'u1', displayName: 'Priya Raman' }, decision, history: decision ? v.events.filter((e) => e.decisionId === decision.id) : [], project: v, affects };
  },
  simulate: ({ changes = [], jqlCounts = [], daysFromToday }) => {
    const f = facts();
    const overrides = changes.map((c) => ({ issueKey: c.issueKey, field: c.field, value: dateValue(addDays(f.issues[c.issueKey][c.field].v, Number(c.shiftDays))) }));
    const r = whatIf(model, f, overrides, Object.fromEntries(jqlCounts.map((j) => [j.jql, j.count])), daysFromToday ? addDays(today, Number(daysFromToday)) : undefined);
    const byId = new Map(decisions.map((d) => [d.id, d]));
    const changed = r.impacts.filter((i) => i.changed);
    return {
      scenario: changes.map((c) => `${c.issueKey} ${c.field} ${c.shiftDays > 0 ? '+' : ''}${c.shiftDays} days`).concat(jqlCounts.map((j) => `search finds ${j.count}`)).concat(daysFromToday ? [`Today → +${daysFromToday} days`] : []),
      impacts: r.impacts.map((i) => ({ ...i, issueKey: byId.get(i.decisionId).issueKey, title: byId.get(i.decisionId).title, failing: i.failing.map((x) => ({ label: x.label, reason: x.reason })), path: i.path.map((p) => byId.get(p).issueKey), conditions: Object.fromEntries((r.after[i.decisionId]?.results ?? []).map((x) => [x.assumptionId, x.status])) })),
      summary: changed.length ? `${changed.filter((i) => i.after === 'STALE').length} sign-off(s) would need review, ${changed.filter((i) => i.after === 'BLOCKED').length} would go on hold.` : 'Nothing changes — the plan can absorb this.',
      note: 'Preview only — nothing in Jira was changed.',
    };
  },
  recheck: () => ({ transitions: 0 }),
  validateJql: ({ jql }) => (/=/.test(jql) ? { ok: true, count: 3 } : { ok: false, message: 'Error in the JQL Query' }),
  fields: () => [{ id: 'duedate', name: 'Due date', type: 'date' }, { id: 'status', name: 'Status', type: 'status' }, { id: 'priority', name: 'Priority', type: 'priority' }, { id: 'labels', name: 'Labels', type: 'array' }],
  readField: () => ({ t: 'date', v: plus(40), display: '30 Jan 2027' }),
};

export const invoke = async (name, payload) => {
  await new Promise((r) => setTimeout(r, 120));
  const h = handlers[name];
  if (!h) return { ok: false, error: `Preview: ${name} is not mocked` };
  return { ok: true, data: h(payload ?? {}) };
};
export const view = {
  theme: { enable: async () => {} },
  getContext: async () => (MODE === 'issue'
    ? { extension: { issue: { key: KEY }, project: { key: 'KLR' } } }
    : { extension: { project: { key: 'KLR' } } }),
};
export const router = { navigate: async () => {}, open: async () => {} };
export const requestJira = async () => ({ ok: false });
export { evidenceIssueKeys };
