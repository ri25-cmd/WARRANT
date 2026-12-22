import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { call, fmtStamp, fmtTime, STATE_HELP, STATE_LABEL } from './api.js';
import { Banner, CheckDots, ConditionRow, ConfirmButton, IssueKey, Mark, Pill, Signers, Skeleton, usePolling, useToast } from './shared.jsx';
import Graph from './Graph.jsx';

const ORDER = ['STALE', 'UNVERIFIABLE', 'BLOCKED', 'DRIFTED', 'PENDING', 'WARRANTED'];

export default function ProjectPage({ ctx }) {
  const projectKey = ctx?.extension?.project?.key;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sim, setSim] = useState(null);
  const [filter, setFilter] = useState(null);
  const [seedResult, setSeedResult] = useState(null);
  const [guideHidden, setGuideHidden] = useState(() => { try { return localStorage.getItem('warrant-guide-hidden') === '1'; } catch { return false; } });
  const [toast, showToast] = useToast();

  const load = useCallback(async (quiet) => {
    try {
      const d = await call('projectView', { projectKey });
      setData(d);
      setError(null);
    } catch (e) {
      if (!quiet) setError(e.message);
    }
  }, [projectKey]);
  useEffect(() => { load(false); }, [load]);
  usePolling(load, 8000, [load]);

  const decisions = data?.decisions ?? [];
  useEffect(() => {
    if (!selected && decisions.length) {
      const worst = [...decisions].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))[0];
      setSelected(worst.id);
    }
  }, [decisions, selected]);

  const loadSample = async () => {
    setBusy(true); setError(null);
    try {
      const r = await call('loadSample', { projectKey });
      setSeedResult(r);
      showToast('Sample program ready');
      await load(false);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const recheck = async () => {
    setBusy(true);
    try { const r = await call('recheck', { projectKey }); showToast(r.transitions ? `${r.transitions} decision(s) changed status` : 'Checked everything — no change'); await load(false); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (!data && !error) return <div className="page"><Skeleton lines={6} /></div>;
  if (!data) return <div className="page"><Banner>{error}</Banner></div>;

  const sel = decisions.find((d) => d.id === selected);
  const overlay = sim ? Object.fromEntries(sim.impacts.map((i) => [i.decisionId, i])) : null;
  const sorted = [...decisions].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.issueKey.localeCompare(b.issueKey, undefined, { numeric: true }));

  return (
    <div className="page stack">
      <div className="row wrap topbar">
        <Mark size={36} />
        <div>
          <div className="eyebrow">WARRANT · {projectKey}</div>
          <h1>Sign-off tracker</h1>
        </div>
        <span className="spacer" />
        <span className="small subtle"><span className="live" />Checked {fmtTime(data.generatedAt)} against live Jira data</span>
        <button className="btn" disabled={busy} onClick={recheck}>{busy ? 'Checking…' : 'Check now'}</button>
      </div>
      {decisions.length > 0 && <Health counts={data.counts} total={decisions.length} />}
      {error && <Banner onClose={() => setError(null)}>{error}</Banner>}
      {data.jqlErrors?.map((j) => <Banner key={j.jql} kind="warn">A search check could not run: <span className="mono">{j.jql}</span> — {j.message}</Banner>)}

      {!decisions.length ? (
        <Empty busy={busy} onSample={loadSample} />
      ) : (
        <>
          {(seedResult || (data?.tryThis?.length > 0 && !guideHidden)) && (
            <SeedGuide r={seedResult ?? data} onClose={() => { setSeedResult(null); setGuideHidden(true); try { localStorage.setItem('warrant-guide-hidden', '1'); } catch { /* storage unavailable */ } }} />
          )}
          <div className="kpis" role="group" aria-label="Filter decisions by status">
            {ORDER.map((s) => {
              const n = data.counts[s] ?? 0;
              return (
                <button key={s} className={`kpi ${s} ${n ? '' : 'zero'} ${filter === s ? 'on' : ''}`} title={`${STATE_HELP[s]}${n ? ' Click to show only these.' : ''}`}
                  disabled={!n && filter !== s} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? null : s)}>
                  <div className="n">{n}</div>
                  <div className="t">{STATE_LABEL[s]}</div>
                </button>
              );
            })}
          </div>

          <div className="section">
            <div className="head">
              <h3>What each decision depends on</h3>
              {sim && <span className="sim-banner">PREVIEW ONLY · {sim.scenario.join(' · ')}</span>}
              <span className="spacer" />
              <span className="maplegend small subtlest">
                <span><i className="ln" /> Relies on</span>
                <span><i className="ln dash" /> Accepts small changes</span>
                <span><i className="ln warm" /> Changed but OK</span>
                <span><i className="ln hot" /> Broken</span>
              </span>
            </div>
            <div className="graph-wrap">
              <Graph decisions={decisions} evidence={data.evidence} selected={selected} onSelect={setSelected} overlay={overlay} />
            </div>
          </div>

          <div className="layout">
            <div className="stack" style={{ minWidth: 0 }}>
              <WhatIf projectKey={projectKey} decisions={decisions} evidence={data.evidence} sim={sim} setSim={setSim} />
              <div className="section">
                <div className="head">
                  <h3>Decisions</h3>
                  {filter && <span className="chip filter">Showing {STATE_LABEL[filter]} <button aria-label="Clear filter" onClick={() => setFilter(null)}>✕</button></span>}
                  <span className="spacer" /><span className="small subtlest">{filter ? `${sorted.filter((d) => d.state === filter).length} of ` : ''}{decisions.length} total</span>
                </div>
                <table className="ledger">
                  <thead><tr><th style={{ width: 140 }}>Status</th><th>Decision</th><th style={{ width: 150 }}>Checks</th><th style={{ width: 110 }}>Sign-offs</th></tr></thead>
                  <tbody>
                    {sorted.filter((d) => !filter || d.state === filter).map((d) => (
                      <tr key={d.id} className={selected === d.id ? 'sel' : ''} onClick={() => setSelected(d.id)}>
                        <td><Pill state={d.state} /></td>
                        <td>
                          <div><IssueKey k={d.issueKey} /> <span style={{ fontWeight: 500 }}>{d.title}</span></div>
                          <div className="small subtle">{d.headline}</div>
                        </td>
                        <td><CheckDots results={d.results} /></td>
                        <td className="small">{d.approvals.length
                          ? <span style={{ color: d.approvals.some((a) => a.superseded) ? 'var(--w-bad)' : undefined }}>{d.approvals.filter((a) => !a.superseded).length} of {d.approvals.length} valid</span>
                          : <span className="subtlest">None yet</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Activity events={data.events} />
            </div>
            <div className="stack">
              {sel && <Detail d={sel} />}
              <Legend />
              <div className="row small">
                <span className="spacer" />
                {decisions.some((d) => d.sample) && (
                  <ConfirmButton className="btn sm" disabled={busy} ask="Remove the sample? Click again" onConfirm={async () => {
                    setBusy(true);
                    try { const r = await call('removeSample', { projectKey }); showToast(`Sample removed (${r.removed} sign-offs). The practice issues stay in Jira.`); setSelected(null); await load(false); }
                    catch (e) { setError(e.message); } finally { setBusy(false); }
                  }}>Remove sample</ConfirmButton>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      {toast}
    </div>
  );
}

function Health({ counts, total }) {
  const review = (counts.STALE ?? 0) + (counts.UNVERIFIABLE ?? 0);
  const hold = counts.BLOCKED ?? 0;
  const pending = counts.PENDING ?? 0;
  const drift = counts.DRIFTED ?? 0;
  const tone = review ? 'bad' : hold ? 'hold' : pending ? 'pend' : 'ok';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const main = review
    ? `${plural(review, 'sign-off needs', 'sign-offs need')} a fresh look${hold ? ` — ${plural(hold, 'decision is', 'decisions are')} on hold because of it` : ''}.`
    : hold ? `${plural(hold, 'decision is', 'decisions are')} on hold, waiting on another decision.`
    : pending ? `${plural(pending, 'decision is', 'decisions are')} waiting for a first sign-off.`
    : `All ${plural(total, 'sign-off still stands', 'sign-offs still stand')}.`;
  const sub = review || hold
    ? 'Everything else is unaffected. Open a red one to see exactly which fact changed.'
    : drift ? `${plural(drift, 'has', 'have')} moved within the allowed range — nothing to do.`
    : 'Every fact behind them is the same as when they were signed. WARRANT keeps checking.';
  return (
    <div className={`health ${tone}`} role="status">
      <span className="ic">{tone === 'ok' ? '✓' : tone === 'pend' ? '…' : '!'}</span>
      <div><div className="m">{main}</div><div className="small subtle">{sub}</div></div>
    </div>
  );
}

function Detail({ d }) {
  return (
    <div className="section">
      <div className="head"><Pill state={d.state} /><IssueKey k={d.issueKey} /><span className="spacer" /><CheckDots results={d.results} /></div>
      <div className="body stack">
        <div className="dtitle">{d.title}</div>
        <div className="small subtle">{d.headline}</div>
        <div className="conds">{d.results.map((r) => <ConditionRow key={r.assumptionId} r={r} />)}</div>
        <div>
          <div className="small subtle" style={{ fontWeight: 600, marginBottom: 8 }}>Signed off by</div>
          <Signers approvals={d.approvals} needsReapproval={d.needsReapproval} resignBy={d.resignBy} />
        </div>
        {d.downstream.length > 0 && (
          <div className="small subtle">Other decisions that rely on this one: {d.downstream.map((x, i) => <span key={x.decisionId}>{i > 0 && ', '}<IssueKey k={x.issueKey} />{x.tolerant ? '' : ' (strict)'}</span>)}</div>
        )}
      </div>
    </div>
  );
}

function WhatIf({ projectKey, decisions, evidence, sim, setSim }) {
  // Candidate inputs: every date-bearing evidence field and every query condition.
  const options = useMemo(() => {
    const seen = new Map();
    for (const d of decisions) for (const r of d.results) {
      const s = r.spec ?? {};
      if (s.kind === 'DATE_ORDER') {
        seen.set(`${s.issueKey}|${s.field}`, { type: 'date', issueKey: s.issueKey, field: s.field });
        seen.set(`${s.refIssueKey}|${s.refField}`, { type: 'date', issueKey: s.refIssueKey, field: s.refField });
      } else if ((s.kind === 'PIN' || s.kind === 'THRESHOLD') && /^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(r.observed)) {
        seen.set(`${s.issueKey}|${s.field}`, { type: 'date', issueKey: s.issueKey, field: s.field });
      } else if (s.kind === 'JQL_COUNT') {
        seen.set(`q|${s.jql}`, { type: 'jql', jql: s.jql, label: r.label, now: r.observed });
      }
    }
    const hasExpiry = decisions.some((d) => d.results.some((r) => r.spec?.kind === 'REVIEW_BY'));
    const list = [...seen.entries()].map(([id, o]) => ({ id, ...o }));
    if (hasExpiry) list.push({ id: 'time', type: 'time' });
    return list;
  }, [decisions]);
  const [choice, setChoice] = useState('');
  const [days, setDays] = useState(20);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const opt = options.find((o) => o.id === choice) ?? options[0];

  const run = async (override) => {
    if (!opt) return;
    setBusy(true); setErr(null);
    try {
      const payload = opt.type === 'date'
        ? { projectKey, changes: [{ issueKey: opt.issueKey, field: opt.field, shiftDays: Number(override ?? days) }] }
        : opt.type === 'time'
          ? { projectKey, changes: [], daysFromToday: Number(override ?? days) }
          : { projectKey, changes: [], jqlCounts: [{ jql: opt.jql, count: Number(count) }] };
      setSim(null);
      const r = await call('simulate', payload);
      setTimeout(() => setSim(r), 30);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  if (!options.length) return null;
  return (
    <div className="section">
      <div className="head"><h3>Try a change</h3><span className="spacer" /><span className="small subtlest">Preview only · nothing in Jira changes</span></div>
      <div className="body stack">
        <div className="row wrap">
          <select className="select" style={{ flex: '1 1 260px', maxWidth: 340 }} value={opt?.id} onChange={(e) => { setChoice(e.target.value); setSim(null); }}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.type === 'date' ? `${o.issueKey} · ${o.field === 'duedate' ? 'Due date' : o.field} — ${evidence?.[o.issueKey]?.summary ?? ''}`.slice(0, 90)
                  : o.type === 'time' ? 'Today · look ahead in time (sign-off expiry)'
                  : `Search · ${o.label} (now ${o.now})`}
              </option>
            ))}
          </select>
          {opt?.type === 'date' || opt?.type === 'time' ? (
            <>
              <span>{opt.type === 'time' ? 'moves forward' : 'moves'}</span>
              <input className="input" type="number" style={{ width: 80 }} value={days} onChange={(e) => setDays(e.target.value)} />
              <span>days</span>
              {(opt.type === 'time' ? [7, 31, 60] : [7, 14, 21]).map((n) => <button key={n} className="btn sm subtle" onClick={() => { setDays(n); run(n); }}>+{n} days</button>)}
            </>
          ) : (
            <>
              <span>number found becomes</span>
              <input className="input" type="number" min="0" style={{ width: 80 }} value={count} onChange={(e) => setCount(e.target.value)} />
            </>
          )}
          <button className="btn primary" disabled={busy} onClick={() => run()}>{busy ? 'Working…' : 'Preview'}</button>
          {sim && <button className="btn subtle" onClick={() => setSim(null)}>Clear</button>}
        </div>
        {err && <Banner>{err}</Banner>}
        {sim && (
          <div>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>{sim.summary}</div>
            {sim.impacts.filter((i) => i.changed).map((i) => (
              <div key={i.decisionId} className="impact">
                <IssueKey k={i.issueKey} />
                <div>
                  <div className="small" style={{ fontWeight: 500 }}>{i.title}</div>
                  <div className="small subtle">
                    {i.failing.length ? i.failing.map((f) => `${f.label}: ${f.reason}`).join(' · ') : i.path.length > 1 ? `via ${i.path.slice(0, -1).join(' → ')}` : ''}
                  </div>
                </div>
                <span className="row"><Pill state={i.before} /><span className="arrow">→</span><Pill state={i.after} /></span>
              </div>
            ))}
            <div className="hint" style={{ marginTop: 6 }}>{sim.note}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Activity({ events }) {
  return (
    <div className="section">
      <div className="head"><h3>History</h3><span className="spacer" /><span className="small subtlest">Every status change and sign-off, and why it happened</span></div>
      <div className="body">
        {!events?.length ? <div className="subtle small">No activity yet.</div> : (
          <div className="log">
            {events.slice(0, 25).map((e) => (
              <div key={e.id} className="item">
                <span className="when">{fmtStamp(e.at)}</span>
                <span>
                  {e.fromState !== e.toState
                    ? <span className="row wrap" style={{ display: 'inline-flex' }}><IssueKey k={e.issueKey} /><Pill state={e.fromState} /><span className="arrow">→</span><Pill state={e.toState} /></span>
                    : <IssueKey k={e.issueKey} />}
                  <span className="subtle"> {e.cause}</span>
                  {e.detail?.results?.length > 0 && (
                    <div className="small subtlest">{e.detail.results.map((r) => `${r.label}: ${r.reason}`).join(' · ')}</div>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="section">
      <div className="head"><h3>What the statuses mean</h3></div>
      <div className="body legend">
        {['WARRANTED', 'DRIFTED', 'STALE', 'UNVERIFIABLE', 'BLOCKED', 'PENDING'].map((s) => (
          <React.Fragment key={s}><Pill state={s} /><span className="small subtle">{STATE_HELP[s]}</span></React.Fragment>
        ))}
      </div>
    </div>
  );
}

function Empty({ busy, onSample }) {
  return (
    <div className="hero">
      <div className="stack">
        <div className="subtlest small" style={{ fontWeight: 700, letterSpacing: '.06em' }}>SIGN-OFFS THAT STAY TRUE</div>
        <h1>A sign-off is only good while the facts behind it are still true.</h1>
        <div className="subtle">
          Write down what a sign-off depends on — a supplier date, the number of open quality problems, a finished test,
          another decision. WARRANT checks those facts every time Jira changes. If one breaks, the sign-off needs review,
          the right people are told, and only the decisions that are really affected are put on hold.
          You can also preview a change before you make it.
        </div>
        <div className="row">
          <button className="btn primary" disabled={busy} onClick={onSample}>{busy ? 'Creating sample program…' : 'Load sample program'}</button>
          <span className="small subtlest">Adds 9 practice issues (label <span className="mono">warrant-sample</span>) and 4 signed-off decisions you can play with.</span>
        </div>
      </div>
      <div className="stack">
        <div className="small subtlest" style={{ fontWeight: 700, letterSpacing: '.06em' }}>OR START FROM YOUR OWN WORK</div>
        <ol>
          <li>Open any issue that records a decision (a change order, a go/no-go, a waiver).</li>
          <li>In the <strong>WARRANT</strong> panel, click <em>Track this sign-off</em> and add the checks it depends on.</li>
          <li>Sign off. WARRANT records the facts as they are right now.</li>
          <li>When those facts change in Jira, the sign-off checks itself and tells you if it needs review.</li>
        </ol>
      </div>
    </div>
  );
}

function SeedGuide({ r, onClose }) {
  return (
    <div className="banner info" style={{ display: 'block' }}>
      <div className="row"><strong>Try this — sample program scenarios</strong><span className="spacer" /><button className="btn subtle sm" onClick={onClose}>Dismiss</button></div>
      <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>{r.tryThis.map((t) => <li key={t} className="small">{t}</li>)}</ol>
    </div>
  );
}
