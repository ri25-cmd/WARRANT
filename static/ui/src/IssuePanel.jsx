import React, { useCallback, useEffect, useState } from 'react';
import { router } from '@forge/bridge';
import { call, fmtStamp, fmtTime, STATE_LABEL } from './api.js';
import { Banner, CheckDots, ConditionRow, ConfirmButton, IssueKey, Pill, Signers, Skeleton, usePolling, useToast } from './shared.jsx';
import Builder from './Builder.jsx';

const NEXT = {
  STALE: 'look at the red check below. Then sign off again with today’s facts, or fix the plan in Jira.',
  UNVERIFIABLE: 'an issue this depends on was deleted or hidden. Find out what happened, update the check, then sign off again.',
  BLOCKED: 'nothing here — sort out the decision it relies on first (linked below).',
  PENDING: 'when the checks look right, sign off below.',
};
/** "Needs review — 1 check failed" next to a "Needs review" pill → "1 check failed". */
const stripLabel = (headline, state) => {
  const lbl = STATE_LABEL[state];
  return lbl && headline.toLowerCase().startsWith(lbl.toLowerCase()) ? headline.slice(lbl.length).replace(/^\s*[—-]\s*/, '').replace(/^./, (c) => c.toUpperCase()) || headline : headline;
};

export default function IssuePanel({ ctx }) {
  const issueKey = ctx?.extension?.issue?.key;
  const projectKey = ctx?.extension?.project?.key;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [building, setBuilding] = useState(false);
  const [note, setNote] = useState('');
  const [toast, showToast] = useToast();

  const load = useCallback(async (quiet) => {
    try {
      const d = await call('issueView', { issueKey, projectKey });
      setData(d);
      setError(null);
    } catch (e) {
      if (!quiet) setError(e.message);
    }
  }, [issueKey, projectKey]);

  useEffect(() => { load(false); }, [load]);
  usePolling(load, 8000, [load]);

  const run = async (name, payload, okMsg) => {
    setBusy(true);
    try {
      await call(name, { issueKey, projectKey, ...payload });
      if (okMsg) showToast(okMsg);
      await load(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!data && !error) return <div style={{ padding: 4 }}><Skeleton lines={4} /></div>;
  if (!data) return <Banner>{error}</Banner>;

  const d = data.decision;
  const decisions = data.project?.decisions ?? [];

  return (
    <div className="stack" style={{ padding: '2px 2px 8px' }}>
      {error && <Banner onClose={() => setError(null)}>{error}</Banner>}

      {d ? (
        <>
          <div className={`verdict ${d.state}`}>
            <div className="bar" />
            <div className="stack" style={{ marginTop: 0 }}>
              <div className="row wrap">
                <Pill state={d.state} lg />
                <span className="title">{stripLabel(d.headline, d.state)}</span>
              </div>
              {d.results.length > 0 && <CheckDots results={d.results} />}
              {NEXT[d.state] && <div className="next small"><strong>What to do: </strong>{NEXT[d.state]}</div>}
              <div className="row wrap small subtle">
                <span>Checked {fmtTime(d.evaluatedAt)} against live Jira data</span>
                {d.sample && <span className="chip">SAMPLE</span>}
                <span className="spacer" />
                <button className="btn subtle sm" disabled={busy} onClick={() => run('recheck', {}, 'Checked')}>Check now</button>
              </div>
            </div>
          </div>

          {d.upstream.some((u) => !u.acceptable) && (
            <Banner kind="warn">
              On hold because of {d.upstream.filter((u) => !u.acceptable).map((u) => <span key={u.decisionId}><IssueKey k={u.issueKey} /> ({STATE_LABEL[u.state].toLowerCase()}) </span>)}
              — don’t rely on this sign-off until that decision is valid again.
            </Banner>
          )}

          <div className="section">
            <div className="head">
              <h3>What this sign-off depends on</h3>
              <span className="spacer" />
              {data.canEdit && !building && <button className="btn sm" onClick={() => setBuilding(true)}>+ Add a check</button>}
            </div>
            <div className="body">
              {building && (
                <div style={{ marginBottom: 12 }}>
                  <Builder issueKey={issueKey} decisions={decisions}
                    onDone={() => { setBuilding(false); showToast('Check added'); load(false); }}
                    onCancel={() => setBuilding(false)} />
                </div>
              )}
              {d.results.length ? (
                <div className="conds">
                  {d.results.map((r) => (
                    <ConditionRow key={r.assumptionId} r={r}
                      onRemove={data.canEdit ? () => run('removeCondition', { conditionId: r.assumptionId }, 'Check removed — sign-offs cleared') : null} />
                  ))}
                </div>
              ) : (
                <div className="subtle">No checks yet. Add what this sign-off depends on — a supplier date, the number of open bugs, a finished test, an expiry date.</div>
              )}
            </div>
          </div>

          <div className="section">
            <div className="head">
              <h3>Signed off by</h3>
              <span className="spacer" />
              {d.downstream.length > 0 && <span className="small subtle">{d.downstream.length} decision{d.downstream.length > 1 ? 's' : ''} rely on this one</span>}
            </div>
            <div className="body stack">
              <Signers approvals={d.approvals} needsReapproval={d.needsReapproval} resignBy={d.resignBy} />
              {data.canEdit && d.results.length > 0 && (
                <div className="row wrap">
                  <input className="input" style={{ flex: 1, minWidth: 180 }} placeholder="Note for the record (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button className="btn primary" disabled={busy} onClick={() => run('signOff', { note }, 'Signed off — today’s facts recorded').then(() => setNote(''))}>
                    {d.approvals.some((a) => a.accountId === data.me.accountId) ? 'Sign off again with today’s facts' : 'Sign off'}
                  </button>
                </div>
              )}
              {data.canEdit && d.approvals.some((a) => a.accountId === data.me.accountId && !a.superseded) && (
                <div className="small"><a onClick={() => !busy && run('revokeSignOff', {}, 'Sign-off withdrawn')}>Withdraw my sign-off</a></div>
              )}
              {d.downstream.length > 0 && (
                <div className="small subtle">
                  Other decisions that rely on this one: {d.downstream.map((x, i) => <span key={x.decisionId}>{i > 0 && ', '}<IssueKey k={x.issueKey} />{x.tolerant ? '' : ' (strict)'}</span>)}
                </div>
              )}
            </div>
          </div>
          <History events={data.history} />
          <div className="row small">
            <a onClick={() => router.navigate({ target: 'projectPage', projectKey, moduleKey: 'warrant-project-page' }).catch(() => {})}>Open the sign-off tracker and try a change →</a>
            <span className="spacer" />
            {data.canEdit && <ConfirmButton className="btn danger sm" ask="Removes checks and history — click again" onConfirm={() => run('removeDecision', {}, 'Stopped tracking')}>Stop tracking</ConfirmButton>}
          </div>
        </>
      ) : null}

      {data.affects.length > 0 && (
        <div className="section">
          <div className="head">
            <h3>{data.affects.length} sign-off{data.affects.length > 1 ? 's' : ''} depend{data.affects.length > 1 ? '' : 's'} on this issue</h3>
            <span className="spacer" />
            <span className="small subtle">Changes here are checked automatically</span>
          </div>
          <div className="body">
            {data.affects.map((x) => (
              <div key={x.id} style={{ marginBottom: 10 }}>
                <div className="row wrap">
                  <Pill state={x.state} />
                  <IssueKey k={x.issueKey} />
                  <span style={{ fontWeight: 500 }}>{x.title}</span>
                </div>
                <div className="conds" style={{ paddingLeft: 4 }}>
                  {x.results.map((r) => <ConditionRow key={r.assumptionId} r={r} />)}
                </div>
              </div>
            ))}
            <QuickWhatIf issueKey={issueKey} projectKey={data.affects[0]?.issueKey?.split('-')[0] ?? projectKey} affects={data.affects} />
          </div>
        </div>
      )}

      {!d && !data.affects.length && (
        <div className="section">
          <div className="body stack">
            <h2>Track this sign-off</h2>
            <div className="subtle">
              Write down what this sign-off depends on — dates, the number of open bugs, a finished test, other decisions, an expiry date.
              WARRANT checks them whenever Jira changes and tells you the moment the sign-off stops being true.
            </div>
            <div className="row">
              {data.canEdit
                ? <button className="btn primary" disabled={busy} onClick={() => run('createDecision', {}, 'Now tracking this sign-off').then(() => setBuilding(true))}>Track this sign-off</button>
                : <span className="subtle small">You need permission to edit this issue to track its sign-off.</span>}
              <a className="small" onClick={() => router.navigate({ target: 'projectPage', projectKey, moduleKey: 'warrant-project-page' }).catch(() => {})}>or explore the sample program →</a>
            </div>
          </div>
        </div>
      )}
      {toast}
    </div>
  );
}

function History({ events }) {
  const [open, setOpen] = useState(false);
  if (!events?.length) return null;
  const shown = open ? events : events.slice(0, 3);
  return (
    <div className="section">
      <div className="head">
        <h3>History</h3>
        <span className="spacer" />
        {events.length > 3 && <button className="btn subtle sm" onClick={() => setOpen(!open)}>{open ? 'Show less' : `Show all ${events.length}`}</button>}
      </div>
      <div className="body">
        <div className="log">
          {shown.map((e) => (
            <div key={e.id} className="item">
              <span className="when">{fmtStamp(e.at)}</span>
              <span>
                {e.fromState !== e.toState && <span className="row wrap" style={{ display: 'inline-flex' }}><Pill state={e.fromState} /><span className="arrow">→</span><Pill state={e.toState} /></span>}
                <span className="subtle"> {e.cause}</span>
                {e.detail?.results?.length > 0 && <div className="small subtlest">{e.detail.results.map((r) => `${r.label}: ${r.reason}`).join(' · ')}</div>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuickWhatIf({ issueKey, projectKey, affects }) {
  const DATE_RE = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/;
  const usesDate = affects.some((d) => d.results.some((r) =>
    r.kind === 'DATE_ORDER' || ((r.kind === 'PIN' || r.kind === 'THRESHOLD') && (DATE_RE.test(r.observed) || DATE_RE.test(r.atApproval ?? '')))));
  const field = (() => {
    for (const d of affects) for (const r of d.results) {
      if (r.spec?.issueKey === issueKey && r.spec?.field) return r.spec.field;
      if (r.spec?.refIssueKey === issueKey && r.spec?.refField) return r.spec.refField;
    }
    return 'duedate';
  })();
  const [days, setDays] = useState(14);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!usesDate) return null;
  const go = async () => {
    setBusy(true); setErr(null);
    try { setRes(await call('simulate', { projectKey, changes: [{ issueKey, field, shiftDays: Number(days) }] })); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="builder stack" style={{ marginTop: 8 }}>
      <div className="row wrap">
        <strong>What if</strong><span className="mono">{issueKey} {field === 'duedate' ? 'Due date' : field}</span><span>moves</span>
        <input className="input" type="number" style={{ width: 80 }} value={days} onChange={(e) => setDays(e.target.value)} />
        <span>days?</span>
        <button className="btn" disabled={busy} onClick={go}>{busy ? 'Working…' : 'Preview'}</button>
        <span className="spacer" /><span className="hint">Preview only — nothing in Jira changes</span>
      </div>
      {err && <div className="banner error">{err}</div>}
      {res && (
        <div>
          <div className="small" style={{ fontWeight: 600, marginBottom: 4 }}>{res.summary}</div>
          {res.impacts.filter((i) => i.changed).map((i) => (
            <div key={i.decisionId} className="impact">
              <IssueKey k={i.issueKey} />
              <span className="small">{i.title}</span>
              <span className="row"><Pill state={i.before} /><span className="arrow">→</span><Pill state={i.after} /></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
