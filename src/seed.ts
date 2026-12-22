import { Approval, Assumption, evaluateAll, fingerprint, snapshotFor } from './engine';
import * as jira from './jira';
import * as store from './store';
import { UserError, evaluateProject, loadModel } from './service';

/**
 * "Load sample program": creates clearly labelled practice issues in the current project
 * (allowed on judges' sites — see research/03) and a realistic decision chain on top of them.
 * Only standard fields are used (summary, due date, labels, status) so it works on any site.
 */

const isoPlus = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const adf = (t: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });

export async function loadSampleProgram(projectKey: string) {
  await store.ensureSchema();
  if (!(await jira.userCan('BROWSE_PROJECTS', { projectKey }))) throw new UserError('No access to this project.', 'FORBIDDEN');
  const existing = (await store.listDecisions(projectKey)).filter((d) => d.sample);
  if (existing.length) throw new UserError('The sample program is already loaded in this project. Open the ledger to explore it.');

  const types = await jira.projectIssueTypes(projectKey);
  const type = types.find((t) => !t.subtask && /^task$/i.test(t.name))
    ?? types.find((t) => !t.subtask && !/epic/i.test(t.name));
  if (!type) throw new UserError('This project has no standard issue type WARRANT can use.');

  const SAMPLE = 'warrant-sample';
  const specs = [
    { ref: 'SUP', summary: 'Supplier commitment · HD-20 Rev C harmonic drive delivery', due: isoPlus(40), labels: [SAMPLE, 'supplier'],
      text: 'Practice data created by WARRANT. Committed delivery date from the harmonic-drive supplier for the J3 wrist actuator.' },
    { ref: 'QUAL', summary: 'Qualification campaign · J3 actuator thermal-vacuum test', due: isoPlus(70), labels: [SAMPLE, 'test-campaign'],
      text: 'Practice data created by WARRANT. Start of the thermal-vacuum qualification campaign.' },
    { ref: 'RIG', summary: 'Test rig · TVAC chamber fixture for J3', labels: [SAMPLE, 'test-rig'],
      text: 'Practice data created by WARRANT. Fixture must be complete before qualification can start.' },
    { ref: 'NCR', summary: 'NCR-0117 · Rev B bearing preload out of tolerance', labels: [SAMPLE, 'ncr', 'j3-actuator'],
      text: 'Practice data created by WARRANT. Closed nonconformance; reopening it (or raising a new one labelled ncr + j3-actuator) breaks the ECO warrant.' },
    { ref: 'CDR', summary: 'Milestone · Arm subsystem Critical Design Review (CDR)', due: isoPlus(85), labels: [SAMPLE, 'milestone'],
      text: 'Practice data created by WARRANT. Program milestone.' },
    { ref: 'D1', summary: 'ECO-042 · Adopt Rev C harmonic drive in J3 wrist actuator', labels: [SAMPLE, 'warrant-decision'],
      text: 'Practice data created by WARRANT. Engineering change: replace the Rev B harmonic drive (bearing preload NCR) with supplier Rev C.' },
    { ref: 'D2', summary: 'Decision · Proceed to J3 qualification testing', labels: [SAMPLE, 'warrant-decision'],
      text: 'Practice data created by WARRANT.' },
    { ref: 'D3', summary: 'Decision · Release flight-unit purchase order (3 × J3 actuators)', labels: [SAMPLE, 'warrant-decision'],
      text: 'Practice data created by WARRANT. Buys against exactly the approved configuration — no drift tolerated.' },
    { ref: 'D4', summary: 'Decision · Present arm subsystem at CDR', labels: [SAMPLE, 'warrant-decision'],
      text: 'Practice data created by WARRANT.' },
  ];

  const build = (withDue: boolean) => specs.map((s) => ({
    fields: {
      project: { key: projectKey }, issuetype: { id: type.id }, summary: s.summary, labels: s.labels, description: adf(s.text),
      ...(withDue && s.due ? { duedate: s.due } : {}),
    },
  }));
  let created = await jira.createIssues(build(true));
  if (created.keys.length !== specs.length) {
    const msg = created.errors.join(' | ');
    if (/duedate/i.test(msg)) {
      throw new UserError('This project does not allow setting Due date on create. Add the Due date field to the project (or use a new team-managed project) and try again.');
    }
    throw new UserError(`Jira could not create the sample issues: ${msg || 'unknown error'}`);
  }
  const key: Record<string, string> = {};
  specs.forEach((s, i) => { key[s.ref] = created.keys[i]; });

  // Close the rig and the old NCR so the starting state is healthy.
  await jira.transitionToCategory(key.RIG, 'done');
  await jira.transitionToCategory(key.NCR, 'done');

  const me = await jira.currentUser();
  const now = store.nowIso();
  const decisionIds: Record<string, string> = {};
  for (const ref of ['D1', 'D2', 'D3', 'D4']) {
    const id = store.newId('dec');
    decisionIds[ref] = id;
    await store.insertDecision({
      id, projectKey, issueKey: key[ref], title: specs.find((s) => s.ref === ref)!.summary.replace(/^Decision · /, ''),
      state: 'PENDING', headline: '', evaluatedAt: null, createdBy: me.accountId, createdAt: now, sample: true,
    });
  }
  const jqlNcr = `project = "${projectKey}" AND labels = "ncr" AND labels = "j3-actuator" AND statusCategory != Done`;
  const conds: Assumption[] = [
    { id: '', decisionId: decisionIds.D1, kind: 'DATE_ORDER', label: 'Rev C drives arrive at least 14 days before qualification starts', issueKey: key.SUP, field: 'duedate', refIssueKey: key.QUAL, refField: 'duedate', bufferDays: 14 },
    { id: '', decisionId: decisionIds.D1, kind: 'JQL_COUNT', label: 'No open quality problems (NCRs) on the J3 actuator', jql: jqlNcr, op: 'eq', expected: 0 },
    { id: '', decisionId: decisionIds.D1, kind: 'PIN', label: 'Qualification start date stays as planned (±7 days)', issueKey: key.QUAL, field: 'duedate', tolerance: 7 },
    { id: '', decisionId: decisionIds.D2, kind: 'DEPENDS_ON', label: 'Change order ECO-042 stays valid', upstreamDecisionId: decisionIds.D1, tolerateUpstreamDrift: true },
    { id: '', decisionId: decisionIds.D2, kind: 'THRESHOLD', label: 'TVAC test rig is finished (any Done status)', issueKey: key.RIG, field: 'status', op: 'eq', expected: 'any done' },
    { id: '', decisionId: decisionIds.D2, kind: 'DATE_ORDER', label: 'Qualification starts at least 10 days before the design review (CDR)', issueKey: key.QUAL, field: 'duedate', refIssueKey: key.CDR, refField: 'duedate', bufferDays: 10 },
    { id: '', decisionId: decisionIds.D3, kind: 'DEPENDS_ON', label: 'Change order ECO-042 stays exactly as approved (strict)', upstreamDecisionId: decisionIds.D1, tolerateUpstreamDrift: false },
    { id: '', decisionId: decisionIds.D3, kind: 'DEPENDS_ON', label: 'Qualification go-ahead stays valid', upstreamDecisionId: decisionIds.D2, tolerateUpstreamDrift: true },
    { id: '', decisionId: decisionIds.D3, kind: 'REVIEW_BY', label: 'Purchase-order sign-off is valid for 30 days', validDays: 30 },
    { id: '', decisionId: decisionIds.D4, kind: 'DEPENDS_ON', label: 'Qualification go-ahead stays valid', upstreamDecisionId: decisionIds.D2, tolerateUpstreamDrift: true },
    { id: '', decisionId: decisionIds.D4, kind: 'PIN', label: 'Design review (CDR) date unchanged', issueKey: key.CDR, field: 'duedate', tolerance: 0 },
  ];
  let pos = 0;
  for (const c of conds) {
    c.id = store.newId('cond');
    await store.insertAssumption(c, pos++, projectKey);
  }

  // Sign off in dependency order as the current user (labelled as sample sign-offs).
  for (const ref of ['D1', 'D2', 'D3', 'D4']) {
    const model = await loadModel(projectKey);
    const facts = await jira.fetchFacts(model.assumptions);
    const states = Object.fromEntries(Object.entries(evaluateAll(model, facts)).map(([k, v]) => [k, v.state]));
    const snapshot = snapshotFor(decisionIds[ref], model, facts, states);
    const ap: Approval = {
      id: store.newId('apv'), decisionId: decisionIds[ref], approverAccountId: me.accountId, approverName: me.displayName,
      approvedAt: store.nowIso(), snapshot, note: 'Sample sign-off created by Load sample program',
    };
    await store.insertApproval(ap, fingerprint({ decision: ap.decisionId, snapshot, at: ap.approvedAt, by: me.accountId }));
  }
  const r = await evaluateProject(projectKey, 'Sample program loaded');
  await jira.linkIssues(key.SUP, key.D1).catch(() => undefined);

  const tryThis = [
    `Try a change first: in "Try a change", move ${key.SUP} by +7 days (only the strict purchase order ${key.D3} goes on hold), then +21 days (everything downstream goes on hold). Nothing in Jira changes.`,
    `Look ahead in time: in "Try a change", pick "Today" and move it +31 days — the purchase-order sign-off on ${key.D3} expires.`,
    `Real supplier delay: set the Due date of ${key.SUP} to ${isoPlus(60)}. ${key.D1} turns "Needs review", approvers get an @mention, and ${key.D2}, ${key.D3} and ${key.D4} go "On hold".`,
    `A person must look again: set ${key.SUP} back to ${isoPlus(40)}. ${key.D1} still says "Needs re-approval" until someone clicks Sign off again.`,
    `Quality problem: create any issue in ${projectKey} with the labels "ncr" and "j3-actuator" — ${key.D1} turns "Needs review" through its live search.`,
    `Small change, no alarm: move the Due date of ${key.QUAL} by +5 days — ${key.D1} becomes "Changed but OK", only the strict purchase order ${key.D3} goes on hold.`,
    `Stop the work (admins): add the workflow rule "WARRANT sign-off is valid" to the Done transition, then try to move ${key.D3} to Done while it is on hold.`,
    `Find them in search: JQL warrantState = STALE (needs review) or warrantNeedsReapproval = yes.`,
  ];
  await store.setMeta(`tryThis:${projectKey}`, JSON.stringify(tryThis));
  return {
    created: key,
    states: Object.fromEntries(Object.entries(r.evals).map(([id, e]) => [Object.entries(decisionIds).find(([, v]) => v === id)?.[0] ?? id, e.state])),
    tryThis,
  };
}

export async function removeSampleWarrants(projectKey: string) {
  await store.ensureSchema();
  if (!(await jira.userCan('ADMINISTER_PROJECTS', { projectKey })) && !(await jira.userCan('BROWSE_PROJECTS', { projectKey }))) {
    throw new UserError('No access to this project.', 'FORBIDDEN');
  }
  const sample = (await store.listDecisions(projectKey)).filter((d) => d.sample);
  for (const d of sample) {
    await store.deleteDecision(d.id);
    await jira.syncLabels(d.issueKey, 'NONE');
  }
  await store.setMeta(`tryThis:${projectKey}`, '[]');
  return { removed: sample.length, note: 'Sample warrants removed. The practice issues (label warrant-sample) were left in Jira; delete them with JQL labels = warrant-sample.' };
}
