import type { DecisionState } from './types';
import { PLAIN_STATE } from './evaluate';

export interface GateResult {
  allowed: boolean; isDecision: boolean; issueKey: string; state: DecisionState | null; headline: string;
  reasons: string[]; mustReapprove: boolean; fresh: boolean; message: string;
}

/** A transition (or an agent's action) may proceed only while the decision's sign-off is valid. */
export function gateFrom(issueKey: string, e: { state: DecisionState; headline: string; needsReapproval: boolean;
  results: { kind: string; label: string; status: string; reason: string }[];
  upstream: { decisionId: string; state: DecisionState; acceptable: boolean }[] }, keyOf: (id: string) => string, fresh: boolean): GateResult {
  const allowed = e.state === 'WARRANTED' || e.state === 'DRIFTED';
  const reasons = [
    ...e.results.filter((r) => r.kind !== 'DEPENDS_ON' && r.status === 'FAILS').map((r) => `${r.label}: ${r.reason}`),
    ...e.upstream.filter((u) => !u.acceptable).map((u) => `Relies on ${keyOf(u.decisionId)}, which ${u.state === 'STALE' ? 'needs review' : u.state === 'UNVERIFIABLE' ? 'can’t be checked' : u.state === 'DRIFTED' ? 'changed (this check is strict)' : `is ${PLAIN_STATE[u.state]}`}`),
  ];
  if (e.needsReapproval && !reasons.length) reasons.push('The checks pass again, but the old sign-off was cancelled when they failed');
  if (e.state === 'PENDING') reasons.push('Nobody has signed off yet');
  const fix = e.state === 'PENDING' || e.needsReapproval ? 'An approver must sign off in the WARRANT panel.'
    : e.state === 'BLOCKED' ? 'Sort out the decision it relies on first.' : 'Update the plan or sign off again in the WARRANT panel.';
  const message = allowed
    ? `${issueKey}: sign-off is ${PLAIN_STATE[e.state]}.`
    : `WARRANT: ${issueKey} can’t move on yet. ${e.headline}. ${reasons.slice(0, 3).join('; ')}. ${fix}`;
  return { allowed, isDecision: true, issueKey, state: e.state, headline: e.headline, reasons, mustReapprove: e.needsReapproval || e.state === 'PENDING', fresh, message: message.slice(0, 900) };
}

