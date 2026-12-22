/**
 * WARRANT engine — pure, deterministic types.
 * No Forge / network imports allowed in src/engine/** so the engine is unit-testable
 * and identical for live evaluation, what-if simulation, Rovo actions and MCP tools.
 */

export type DecisionState =
  | 'PENDING'    // no valid approval yet
  | 'WARRANTED'  // approved, all conditions hold, evidence unchanged since sign-off
  | 'DRIFTED'    // approved, conditions hold, evidence moved within tolerance
  | 'STALE'      // approved, but a condition fails or evidence moved beyond tolerance
  | 'BLOCKED'    // an upstream decision this one depends on is not acceptable
  | 'UNVERIFIABLE'; // approved, but a fact it depends on was deleted or can no longer be read

/** Canonical, comparable value read from Jira. */
export type CanonicalValue =
  | { t: 'date'; v: string; display: string }          // v = YYYY-MM-DD
  | { t: 'number'; v: number; display: string }
  | { t: 'string'; v: string; display: string }
  | { t: 'status'; v: string; display: string; category?: string } // v = status id
  | { t: 'user'; v: string; display: string }          // v = accountId
  | { t: 'list'; v: string[]; display: string }        // sorted
  | { t: 'missing'; v: null; display: string };        // issue/field absent or no permission

export type Op = 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte' | 'contains' | 'not_contains';

export type AssumptionKind =
  /** Value must stay as observed at sign-off, within an optional tolerance. */
  | 'PIN'
  /** Field must satisfy a threshold at all times (e.g. mass <= 4.2). */
  | 'THRESHOLD'
  /** Number of issues matching JQL must satisfy op/value (e.g. open NCRs = 0). */
  | 'JQL_COUNT'
  /** Date on issue A plus bufferDays must be on/before date on issue B. */
  | 'DATE_ORDER'
  /** Another decision must be in an acceptable state. */
  | 'DEPENDS_ON'
  /** The sign-off expires: N days after each sign-off, or on a fixed date. Re-signing renews it. */
  | 'REVIEW_BY';

export interface Assumption {
  id: string;
  decisionId: string;
  kind: AssumptionKind;
  label: string;
  issueKey?: string;
  field?: string;
  op?: Op;
  /** THRESHOLD / JQL_COUNT comparison operand (canonical raw: number | 'YYYY-MM-DD' | string). */
  expected?: number | string | null;
  /** PIN tolerance. Numbers: absolute delta. Dates: days. Other types: 0 only. */
  tolerance?: number;
  jql?: string;
  refIssueKey?: string;
  refField?: string;
  bufferDays?: number;
  upstreamDecisionId?: string;
  /** DEPENDS_ON: accept DRIFTED upstream as OK (selective invalidation). Default true. */
  tolerateUpstreamDrift?: boolean;
  /** REVIEW_BY: the sign-off is valid for this many days after it is given. */
  validDays?: number;
  /** REVIEW_BY: or valid until this fixed date (YYYY-MM-DD), whichever is set. */
  expiresOn?: string;
}

export interface Decision {
  id: string;
  issueKey: string;
  title: string;
}

/** One approver's signature over the evidence observed at that moment. */
export interface Approval {
  id: string;
  decisionId: string;
  approverAccountId: string;
  approverName: string;
  approvedAt: string; // ISO
  /** assumptionId -> canonical value observed at sign-off */
  snapshot: Record<string, CanonicalValue>;
  revokedAt?: string | null;
  /** Set once a condition broke under this sign-off. A voided sign-off never becomes valid again: a human must re-approve. */
  voidedAt?: string | null;
  note?: string;
}

/** Everything the engine needs from the outside world, already fetched. */
export interface Facts {
  /** issueKey -> fieldId -> canonical value (fields absent => missing) */
  issues: Record<string, Record<string, CanonicalValue>>;
  /** jql -> count (absent => unknown) */
  jqlCounts: Record<string, number>;
  /** optional fetch errors: issueKey or `jql:<query>` -> message */
  errors?: Record<string, string>;
  /** Today's date (YYYY-MM-DD) for time-based checks. Passed in so the engine stays pure and what-if can move it. */
  today?: string;
}

export type AssumptionStatus = 'HOLDS' | 'DRIFTED' | 'FAILS' | 'UNKNOWN';

export interface AssumptionResult {
  assumptionId: string;
  kind: AssumptionKind;
  label: string;
  status: AssumptionStatus;
  observed: CanonicalValue;
  /** Value at the latest active approval (if any) */
  atApproval?: CanonicalValue;
  /** Human readable reason, e.g. "3 Feb → 17 Mar (+42 d), tolerance 7 d" */
  reason: string;
  /** Issue keys this assumption reads (for blast-radius graph) */
  evidenceIssueKeys: string[];
}

export interface DecisionEvaluation {
  decisionId: string;
  state: DecisionState;
  headline: string;
  results: AssumptionResult[];
  activeApprovals: Approval[];
  /** Approvals whose evidence no longer matches (signed under different facts) */
  supersededApprovalIds: string[];
  /** Sign-offs that broke in this evaluation and must be persisted as voided. */
  toVoid: string[];
  /** True when every sign-off was voided and nobody has re-approved yet. */
  needsReapproval: boolean;
  upstream: { decisionId: string; state: DecisionState; acceptable: boolean }[];
}

export interface Override {
  issueKey: string;
  field: string;
  value: CanonicalValue;
}

export interface WhatIfImpact {
  decisionId: string;
  before: DecisionState;
  after: DecisionState;
  changed: boolean;
  failing: AssumptionResult[];
  path: string[]; // propagation path from a directly affected decision
}
