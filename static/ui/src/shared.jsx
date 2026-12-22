import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KIND_LABEL, STATE_HELP, STATE_LABEL, fmtStamp, initials, isExternal, openIssue, refLabel } from './api.js';

export function Pill({ state, lg }) {
  return (
    <span className={`pill ${state} ${lg ? 'lg' : ''}`} title={STATE_HELP[state]}>
      <span className="dot" />
      {STATE_LABEL[state] ?? state}
    </span>
  );
}

const GLYPH = { HOLDS: '✓', DRIFTED: '~', FAILS: '!', UNKNOWN: '?' };
export function Glyph({ status }) {
  return <span className={`glyph ${status}`} aria-label={status}>{GLYPH[status] ?? '?'}</span>;
}

/** WARRANT mark: a seal with a tick. */
export function Mark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M16 2.5 27 6.5v8.2c0 7-4.6 12.3-11 14.8C9.6 27 5 21.7 5 14.7V6.5z" fill="var(--w-ink, #1f2a44)" />
      <path d="m10.5 16.2 3.8 3.8 7.4-8" fill="none" stroke="var(--w-card, #fff)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One dot per check, coloured by its result: the shape of a decision at a glance. */
export function CheckDots({ results }) {
  const own = (results ?? []).filter((r) => r.kind !== 'DEPENDS_ON');
  const deps = (results ?? []).filter((r) => r.kind === 'DEPENDS_ON');
  const pass = own.filter((r) => r.status === 'HOLDS' || r.status === 'DRIFTED').length;
  return (
    <span className="dots" title={(results ?? []).map((r) => `${GLYPH[r.status] ?? '?'} ${r.label}`).join('\n')}>
      {own.map((r) => <span key={r.assumptionId} className={`d ${r.status}`} />)}
      {deps.length > 0 && <span className="sep" />}
      {deps.map((r) => <span key={r.assumptionId} className={`d dep ${r.status}`} />)}
      <span className="n">{pass}/{own.length} pass</span>
    </span>
  );
}

export function IssueKey({ k }) {
  return <a className={isExternal(k) ? 'extref' : 'mono'} title={isExternal(k) ? 'Opens in a new tab' : undefined} onClick={(e) => { e.stopPropagation(); openIssue(k); }}>{refLabel(k)}{isExternal(k) ? ' ↗' : ''}</a>;
}

export function ConditionRow({ r, onRemove }) {
  const showDelta = r.atApproval && r.atApproval !== r.observed;
  return (
    <div className={`cond ${r.status}`}>
      <Glyph status={r.status} />
      <div>
        <span className="label">{r.label}</span>
        <span className="kind">{KIND_LABEL[r.kind] ?? r.kind}</span>
        {r.evidence?.length > 0 && (
          <span className="evkeys">{r.evidence.map((k) => <IssueKey key={k} k={k} />)}</span>
        )}
      </div>
      <div className="tools">
        {onRemove && <ConfirmButton title="Remove check" ask="Remove? Click again" onConfirm={onRemove}>✕</ConfirmButton>}
      </div>
      {r.kind !== 'DEPENDS_ON' && (
        <div className="delta">
          {showDelta
            ? <><span className="lbl">At sign-off</span><span className="was">{r.atApproval}</span><span className="lbl">Now</span><span className="now">{r.observed}</span></>
            : <><span className="lbl">Now</span><span className="now">{r.observed}</span></>}
        </div>
      )}
      <div className="reason">{r.reason}</div>
    </div>
  );
}

export function Signers({ approvals, needsReapproval, resignBy }) {
  if (!approvals?.length) return <span className="subtle small">No sign-offs yet.</span>;
  const stale = approvals.filter((a) => a.superseded).length;
  return (
    <div>
    {needsReapproval
      ? <div className="small" style={{ color: 'var(--w-bad)', marginBottom: 6 }}><strong>Someone needs to sign off again.</strong> These sign-offs were cancelled when a check failed (or expired). Fixing the problem does not bring them back — a person has to look again and sign off with today’s facts.{resignBy?.length > 0 && <> Who can sign off again: <strong>{resignBy.join(', ')}</strong> or a project admin.</>}</div>
      : stale > 0 && <div className="small" style={{ color: 'var(--w-bad)', marginBottom: 6 }}>{stale} of {approvals.length} sign-off{approvals.length > 1 ? 's' : ''} no longer match today’s facts — sign off again or update the plan.</div>}
    <div className="signers">
      {approvals.map((a) => (
        <span key={a.id} className={`signer ${a.superseded ? 'superseded' : ''}`}
          title={`${a.voided ? 'Cancelled — a check failed after this sign-off. ' : a.superseded ? 'No longer valid — the facts changed more than was allowed. ' : 'Valid. '}Record ID ${a.fingerprint}${a.note ? ` · “${a.note}”` : ''}`}>
          <span className="av">{initials(a.name)}</span>
          <span className="name">{a.name}</span>
          <span className="subtlest">{fmtStamp(a.at)}</span>
          <span className="mono subtlest">#{a.fingerprint.slice(0, 6)}</span>
        </span>
      ))}
    </div>
    </div>
  );
}

export function Banner({ kind = 'error', children, onClose }) {
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <div style={{ flex: 1 }}>{children}</div>
      {onClose && <button className="btn subtle sm" onClick={onClose}>Dismiss</button>}
    </div>
  );
}

export function Skeleton({ lines = 3 }) {
  return (
    <div className="stack">
      {Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton" style={{ width: `${90 - i * 15}%` }} />)}
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState(null);
  const t = useRef();
  const show = useCallback((m) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 3500);
  }, []);
  const node = msg ? <div className="toast" role="status">{msg}</div> : null;
  return [node, show];
}

/** Poll a loader while the document is visible. */
export function usePolling(fn, ms, deps = []) {
  useEffect(() => {
    let stop = false;
    let timer;
    const tick = async () => {
      if (stop) return;
      if (document.visibilityState === 'visible') {
        try { await fn(true); } catch { /* surfaced by fn */ }
      }
      timer = setTimeout(tick, ms);
    };
    timer = setTimeout(tick, ms);
    return () => { stop = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Two-step button: first click asks, second click (within 5 s) does it.
 * Browser confirm() pop-ups are often blocked inside Jira apps, so we confirm in the page instead.
 */
export function ConfirmButton({ className = 'btn subtle sm', ask = 'Click again to confirm', disabled, onConfirm, children, title }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button className={`${className} ${armed ? 'armed' : ''}`} disabled={disabled} title={title} aria-label={title}
      onClick={(e) => { e.stopPropagation(); if (armed) { setArmed(false); onConfirm?.(); } else setArmed(true); }}>
      {armed ? ask : children}
    </button>
  );
}
