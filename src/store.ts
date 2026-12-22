import { migrationRunner, sql } from '@forge/sql';
import { Approval, Assumption, CanonicalValue, Decision, DecisionState } from './engine';

/**
 * Forge SQL repository. TiDB/MySQL dialect, one statement per query, no foreign keys.
 * All DDL is idempotent; ensureSchema() is memoised per invocation and also run from the
 * install/upgrade trigger, so the app self-heals if an install event was missed.
 */
const migrations = migrationRunner
  .enqueue('v001_decisions', `CREATE TABLE IF NOT EXISTS w_decisions (
    id VARCHAR(64) PRIMARY KEY,
    project_key VARCHAR(64) NOT NULL,
    issue_key VARCHAR(64) NOT NULL,
    title VARCHAR(512) NOT NULL,
    state VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    headline VARCHAR(512) NOT NULL DEFAULT '',
    evaluated_at VARCHAR(40) NULL,
    created_by VARCHAR(128) NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    sample TINYINT NOT NULL DEFAULT 0
  )`)
  .enqueue('v002_decisions_idx', 'CREATE INDEX IF NOT EXISTS idx_w_decisions_project ON w_decisions (project_key)')
  .enqueue('v003_decisions_issue_idx', 'CREATE UNIQUE INDEX IF NOT EXISTS idx_w_decisions_issue ON w_decisions (issue_key)')
  .enqueue('v004_assumptions', `CREATE TABLE IF NOT EXISTS w_assumptions (
    id VARCHAR(64) PRIMARY KEY,
    decision_id VARCHAR(64) NOT NULL,
    position INT NOT NULL DEFAULT 0,
    spec TEXT NOT NULL
  )`)
  .enqueue('v005_assumptions_idx', 'CREATE INDEX IF NOT EXISTS idx_w_assumptions_decision ON w_assumptions (decision_id)')
  .enqueue('v006_approvals', `CREATE TABLE IF NOT EXISTS w_approvals (
    id VARCHAR(64) PRIMARY KEY,
    decision_id VARCHAR(64) NOT NULL,
    approver_id VARCHAR(128) NOT NULL,
    approver_name VARCHAR(256) NOT NULL,
    approved_at VARCHAR(40) NOT NULL,
    snapshot MEDIUMTEXT NOT NULL,
    fingerprint VARCHAR(32) NOT NULL,
    note VARCHAR(1024) NULL,
    revoked_at VARCHAR(40) NULL
  )`)
  .enqueue('v007_approvals_idx', 'CREATE INDEX IF NOT EXISTS idx_w_approvals_decision ON w_approvals (decision_id)')
  .enqueue('v008_watch', `CREATE TABLE IF NOT EXISTS w_watch (
    issue_key VARCHAR(64) NOT NULL,
    assumption_id VARCHAR(64) NOT NULL,
    decision_id VARCHAR(64) NOT NULL,
    project_key VARCHAR(64) NOT NULL,
    PRIMARY KEY (issue_key, assumption_id)
  )`)
  .enqueue('v009_watch_decision_idx', 'CREATE INDEX IF NOT EXISTS idx_w_watch_decision ON w_watch (decision_id)')
  .enqueue('v010_events', `CREATE TABLE IF NOT EXISTS w_events (
    id VARCHAR(64) PRIMARY KEY,
    project_key VARCHAR(64) NOT NULL,
    decision_id VARCHAR(64) NOT NULL,
    at VARCHAR(40) NOT NULL,
    from_state VARCHAR(16) NOT NULL,
    to_state VARCHAR(16) NOT NULL,
    cause VARCHAR(512) NOT NULL,
    detail MEDIUMTEXT NULL
  )`)
  .enqueue('v011_events_idx', 'CREATE INDEX IF NOT EXISTS idx_w_events_project ON w_events (project_key, at)')
  .enqueue('v012_meta', `CREATE TABLE IF NOT EXISTS w_meta (
    k VARCHAR(128) PRIMARY KEY,
    v TEXT NOT NULL
  )`)
  .enqueue('v013_approvals_voided', 'ALTER TABLE w_approvals ADD COLUMN IF NOT EXISTS voided_at VARCHAR(40) NULL');

let schemaReady: Promise<void> | null = null;
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      let lastErr: unknown;
      for (let i = 0; i < 3; i++) {
        try {
          await migrations.run();
          return;
        } catch (e) {
          lastErr = e;
          await new Promise((r) => setTimeout(r, 400 * (i + 1)));
        }
      }
      schemaReady = null;
      throw lastErr;
    })();
  }
  return schemaReady;
}

export const newId = (prefix: string) => `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
export const nowIso = () => new Date().toISOString();

type Row = Record<string, unknown>;
async function q<T extends Row = Row>(text: string, ...params: unknown[]): Promise<T[]> {
  const stmt = sql.prepare<T>(text);
  const res = params.length ? await stmt.bindParams(...(params as never[])).execute() : await stmt.execute();
  return (res.rows ?? []) as T[];
}
async function exec(text: string, ...params: unknown[]): Promise<void> {
  const stmt = sql.prepare(text);
  if (params.length) await stmt.bindParams(...(params as never[])).execute();
  else await stmt.execute();
}

function placeholders(n: number) {
  return Array.from({ length: n }, () => '?').join(',');
}

export interface StoredDecision extends Decision {
  projectKey: string;
  state: DecisionState;
  headline: string;
  evaluatedAt: string | null;
  createdBy: string;
  createdAt: string;
  sample: boolean;
}

const toDecision = (r: Row): StoredDecision => ({
  id: String(r.id),
  projectKey: String(r.project_key),
  issueKey: String(r.issue_key),
  title: String(r.title),
  state: String(r.state) as DecisionState,
  headline: String(r.headline ?? ''),
  evaluatedAt: (r.evaluated_at as string) ?? null,
  createdBy: String(r.created_by),
  createdAt: String(r.created_at),
  sample: Number(r.sample) === 1,
});

export async function listDecisions(projectKey: string): Promise<StoredDecision[]> {
  return (await q('SELECT * FROM w_decisions WHERE project_key = ? ORDER BY created_at, id', projectKey)).map(toDecision);
}

export async function listAllProjectKeys(): Promise<string[]> {
  return (await q<{ project_key: string }>('SELECT DISTINCT project_key FROM w_decisions')).map((r) => r.project_key);
}

export async function getDecisionByIssue(issueKey: string): Promise<StoredDecision | null> {
  const rows = await q('SELECT * FROM w_decisions WHERE issue_key = ?', issueKey);
  return rows[0] ? toDecision(rows[0]) : null;
}

export async function getDecision(id: string): Promise<StoredDecision | null> {
  const rows = await q('SELECT * FROM w_decisions WHERE id = ?', id);
  return rows[0] ? toDecision(rows[0]) : null;
}

export async function insertDecision(d: StoredDecision): Promise<void> {
  await exec(
    'INSERT INTO w_decisions (id, project_key, issue_key, title, state, headline, evaluated_at, created_by, created_at, sample) VALUES (?,?,?,?,?,?,?,?,?,?)',
    d.id, d.projectKey, d.issueKey, d.title, d.state, d.headline, d.evaluatedAt, d.createdBy, d.createdAt, d.sample ? 1 : 0,
  );
}

export async function updateDecisionState(id: string, state: DecisionState, headline: string, at: string): Promise<void> {
  await exec('UPDATE w_decisions SET state = ?, headline = ?, evaluated_at = ? WHERE id = ?', state, headline.slice(0, 500), at, id);
}

/** Compare-and-set: only one concurrent evaluator wins a state transition (no duplicate comments). */
export async function casDecisionState(id: string, fromState: DecisionState, toState: DecisionState, headline: string, at: string): Promise<boolean> {
  const res = await sql
    .prepare<{ affectedRows: number }>('UPDATE w_decisions SET state = ?, headline = ?, evaluated_at = ? WHERE id = ? AND state = ?')
    .bindParams(toState, headline.slice(0, 500), at, id, fromState)
    .execute();
  const rows = res.rows as unknown as { affectedRows?: number };
  return (rows?.affectedRows ?? 0) > 0;
}

export async function updateDecisionTitle(id: string, title: string): Promise<void> {
  await exec('UPDATE w_decisions SET title = ? WHERE id = ?', title.slice(0, 500), id);
}

export async function deleteDecision(id: string): Promise<void> {
  await exec('DELETE FROM w_assumptions WHERE decision_id = ?', id);
  await exec('DELETE FROM w_approvals WHERE decision_id = ?', id);
  await exec('DELETE FROM w_watch WHERE decision_id = ?', id);
  await exec('DELETE FROM w_events WHERE decision_id = ?', id);
  await exec('DELETE FROM w_decisions WHERE id = ?', id);
}

export async function listAssumptions(decisionIds: string[]): Promise<Assumption[]> {
  if (!decisionIds.length) return [];
  const rows = await q<{ spec: string }>(
    `SELECT spec FROM w_assumptions WHERE decision_id IN (${placeholders(decisionIds.length)}) ORDER BY position, id`,
    ...decisionIds,
  );
  return rows.map((r) => JSON.parse(r.spec) as Assumption);
}

export async function insertAssumption(a: Assumption, position: number, projectKey: string): Promise<void> {
  await exec('INSERT INTO w_assumptions (id, decision_id, position, spec) VALUES (?,?,?,?)', a.id, a.decisionId, position, JSON.stringify(a));
  const keys = new Set<string>([a.issueKey, a.kind === 'DATE_ORDER' ? a.refIssueKey : undefined].filter((x): x is string => !!x));
  for (const k of keys) {
    await exec('INSERT INTO w_watch (issue_key, assumption_id, decision_id, project_key) VALUES (?,?,?,?)', k.toUpperCase(), a.id, a.decisionId, projectKey);
  }
}

export async function deleteAssumption(id: string): Promise<void> {
  await exec('DELETE FROM w_assumptions WHERE id = ?', id);
  await exec('DELETE FROM w_watch WHERE assumption_id = ?', id);
}

export async function listApprovals(decisionIds: string[]): Promise<Approval[]> {
  if (!decisionIds.length) return [];
  const rows = await q(
    `SELECT * FROM w_approvals WHERE decision_id IN (${placeholders(decisionIds.length)}) ORDER BY approved_at`,
    ...decisionIds,
  );
  return rows.map((r) => ({
    id: String(r.id),
    decisionId: String(r.decision_id),
    approverAccountId: String(r.approver_id),
    approverName: String(r.approver_name),
    approvedAt: String(r.approved_at),
    snapshot: JSON.parse(String(r.snapshot)) as Record<string, CanonicalValue>,
    note: (r.note as string) ?? undefined,
    revokedAt: (r.revoked_at as string) ?? null,
    voidedAt: (r.voided_at as string) ?? null,
    fingerprint: String(r.fingerprint),
  }) as Approval & { fingerprint: string });
}

export async function insertApproval(a: Approval, fingerprint: string): Promise<void> {
  await exec(
    'INSERT INTO w_approvals (id, decision_id, approver_id, approver_name, approved_at, snapshot, fingerprint, note, revoked_at) VALUES (?,?,?,?,?,?,?,?,NULL)',
    a.id, a.decisionId, a.approverAccountId, a.approverName.slice(0, 250), a.approvedAt, JSON.stringify(a.snapshot), fingerprint, a.note?.slice(0, 1000) ?? null,
  );
}

/** Permanently void sign-offs whose conditions broke. Idempotent: an already-voided row keeps its first timestamp. */
export async function voidApprovals(ids: string[], at: string): Promise<void> {
  if (!ids.length) return;
  await exec(`UPDATE w_approvals SET voided_at = ? WHERE voided_at IS NULL AND id IN (${placeholders(ids.length)})`, at, ...ids);
}

export async function revokeApprovals(decisionId: string, approverId: string, at: string): Promise<void> {
  await exec('UPDATE w_approvals SET revoked_at = ? WHERE decision_id = ? AND approver_id = ? AND revoked_at IS NULL', at, decisionId, approverId);
}

export async function watchersOf(issueKey: string): Promise<{ decisionId: string; projectKey: string }[]> {
  const rows = await q<{ decision_id: string; project_key: string }>(
    'SELECT DISTINCT decision_id, project_key FROM w_watch WHERE issue_key = ?', issueKey.toUpperCase(),
  );
  return rows.map((r) => ({ decisionId: r.decision_id, projectKey: r.project_key }));
}

export async function projectsWithJqlConditions(): Promise<string[]> {
  const rows = await q<{ project_key: string }>(
    `SELECT DISTINCT d.project_key FROM w_decisions d JOIN w_assumptions a ON a.decision_id = d.id WHERE a.spec LIKE ?`,
    '%"kind":"JQL_COUNT"%',
  );
  return rows.map((r) => r.project_key);
}

export interface StoredEvent {
  id: string; projectKey: string; decisionId: string; at: string; fromState: string; toState: string; cause: string; detail: unknown;
}

export async function insertEvent(e: StoredEvent): Promise<void> {
  await exec(
    'INSERT INTO w_events (id, project_key, decision_id, at, from_state, to_state, cause, detail) VALUES (?,?,?,?,?,?,?,?)',
    e.id, e.projectKey, e.decisionId, e.at, e.fromState, e.toState, e.cause.slice(0, 500), JSON.stringify(e.detail ?? null),
  );
}

export async function listEvents(projectKey: string, limit = 40, decisionId?: string): Promise<StoredEvent[]> {
  const rows = decisionId
    ? await q(`SELECT * FROM w_events WHERE project_key = ? AND decision_id = ? ORDER BY at DESC LIMIT ${Math.min(limit, 200)}`, projectKey, decisionId)
    : await q(`SELECT * FROM w_events WHERE project_key = ? ORDER BY at DESC LIMIT ${Math.min(limit, 200)}`, projectKey);
  return rows.map((r) => ({
    id: String(r.id), projectKey: String(r.project_key), decisionId: String(r.decision_id), at: String(r.at),
    fromState: String(r.from_state), toState: String(r.to_state), cause: String(r.cause),
    detail: r.detail ? JSON.parse(String(r.detail)) : null,
  }));
}

export async function getMeta(k: string): Promise<string | null> {
  const rows = await q<{ v: string }>('SELECT v FROM w_meta WHERE k = ?', k);
  return rows[0]?.v ?? null;
}
export async function setMeta(k: string, v: string): Promise<void> {
  await exec('DELETE FROM w_meta WHERE k = ?', k);
  await exec('INSERT INTO w_meta (k, v) VALUES (?, ?)', k, v);
}
