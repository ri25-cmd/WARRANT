import React, { useEffect, useMemo, useState } from 'react';
import { call } from './api.js';

const KINDS = [
  { k: 'DATE_ORDER', t: 'Date gap', d: 'One date must be at least N days before another. Example: the supplier delivers at least 14 days before testing starts.' },
  { k: 'JQL_COUNT', t: 'Search count', d: 'The number of issues a Jira search finds must stay within a limit. Example: open quality problems = 0.' },
  { k: 'THRESHOLD', t: 'Must be', d: 'A field on any issue must have a certain value. Example: the test rig is finished, or mass ≤ 4.2.' },
  { k: 'PIN', t: 'Must not change', d: 'A value must stay as it was at sign-off — optionally within a range. Example: start date ±7 days.' },
  { k: 'DEPENDS_ON', t: 'Relies on', d: 'Another decision in this project must stay valid.' },
  { k: 'REVIEW_BY', t: 'Expiry', d: 'The sign-off runs out after some days, or on a fixed date. Signing off again renews it.' },
];
const OPS = [['eq', '='], ['neq', '≠'], ['lt', '<'], ['lte', '≤'], ['gt', '>'], ['gte', '≥'], ['contains', 'contains'], ['not_contains', 'does not contain']];

export default function Builder({ issueKey, decisions = [], onDone, onCancel }) {
  const [kind, setKind] = useState('DATE_ORDER');
  const [f, setF] = useState({ field: 'duedate', refField: 'duedate', op: 'eq', bufferDays: 14, tolerance: 0, tolerateUpstreamDrift: true, validDays: 30, expiryMode: 'days' });
  const [fields, setFields] = useState([]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => { call('fields').then(setFields).catch(() => setFields([])); }, []);
  const fieldOptions = useMemo(() => {
    const common = ['duedate', 'status', 'priority', 'labels', 'fixVersions', 'assignee', 'resolution'];
    const byId = new Map(fields.map((x) => [x.id, x]));
    const head = common.filter((id) => byId.has(id) || id === 'duedate' || id === 'status').map((id) => ({ id, name: byId.get(id)?.name ?? id, type: byId.get(id)?.type ?? '' }));
    const rest = fields.filter((x) => !common.includes(x.id));
    return [...head, ...rest];
  }, [fields]);
  const dateFields = fieldOptions.filter((x) => !x.type || x.type === 'date' || x.type === 'datetime');

  // A pasted Confluence page or GitHub link: look up what can be checked on it.
  const [ext, setExt] = useState(null);
  const looksExternal = /^confluence:|\/wiki\/|pageId=/i.test((f.issueKey ?? '').trim());
  useEffect(() => {
    setExt(null);
    if (!looksExternal || !['PIN', 'THRESHOLD'].includes(kind)) return undefined;
    const t = setTimeout(() => call('sourceFields', { ref: f.issueKey }).then((r) => {
      setExt(r);
      if (r?.fields?.length && !r.fields.some((x) => x.id === f.field)) set('field', r.fields[0].id);
    }).catch(() => setExt(null)), 400);
    return () => clearTimeout(t);
  }, [f.issueKey, kind, looksExternal]);

  // Live preview of the current value so the author sees what will be signed.
  useEffect(() => {
    setPreview(null);
    const raw = (f.issueKey || '').trim();
    const key = looksExternal ? raw : raw.toUpperCase();
    if (!(looksExternal ? ext?.id : /^[A-Z][A-Z0-9_]+-\d+$/.test(key)) || !f.field || !['PIN', 'THRESHOLD', 'DATE_ORDER'].includes(kind)) return;
    const t = setTimeout(() => call('readField', { issueKey: key, field: f.field }).then(setPreview).catch(() => {}), 350);
    return () => clearTimeout(t);
  }, [f.issueKey, f.field, kind, ext]);

  // "Test the search": run the JQL as the current user and show how many issues it finds right now.
  const [jqlTest, setJqlTest] = useState(null);
  useEffect(() => {
    setJqlTest(null);
    const jql = (f.jql ?? '').trim();
    if (kind !== 'JQL_COUNT' || jql.length < 3) return undefined;
    const t = setTimeout(() => {
      setJqlTest({ busy: true });
      call('validateJql', { jql }).then(setJqlTest).catch((e) => setJqlTest({ ok: false, message: e.message }));
    }, 600);
    return () => clearTimeout(t);
  }, [f.jql, kind]);
  const jqlPasses = (() => {
    if (!jqlTest?.ok || jqlTest.count === undefined) return null;
    const n = jqlTest.count, v = Number(f.expected ?? 0);
    return { eq: n === v, neq: n !== v, lt: n < v, lte: n <= v, gt: n > v, gte: n >= v }[f.op] ?? null;
  })();

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const condition = { kind, ...f };
      if (kind === 'REVIEW_BY') { if (f.expiryMode === 'days') delete condition.expiresOn; else delete condition.validDays; }
      if (kind === 'DEPENDS_ON') condition.upstreamIssueKey = f.upstreamIssueKey;
      await call('addCondition', { issueKey, condition });
      onDone?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const FieldSelect = ({ name, list = fieldOptions }) => (
    <select className="select" value={f[name] ?? ''} onChange={(e) => set(name, e.target.value)}>
      <option value="">Choose field…</option>
      {list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id.startsWith('customfield') ? ` (${x.id})` : ''}</option>)}
    </select>
  );

  return (
    <div className="builder stack">
      <div className="row wrap">
        <div className="seg" role="tablist">
          {KINDS.map((x) => <button key={x.k} className={kind === x.k ? 'on' : ''} onClick={() => setKind(x.k)}>{x.t}</button>)}
        </div>
      </div>
      <div className="hint">{KINDS.find((x) => x.k === kind).d}</div>

      {kind === 'DATE_ORDER' && (
        <>
          <div className="grid3">
            <div className="field"><label>Earlier issue</label><input className="input mono" placeholder="SUP-12" value={f.issueKey ?? ''} onChange={(e) => set('issueKey', e.target.value)} /></div>
            <div className="field"><label>Field</label><FieldSelect name="field" list={dateFields} /></div>
            <div className="field"><label>Minimum gap (days)</label><input className="input" type="number" min="0" value={f.bufferDays} onChange={(e) => set('bufferDays', e.target.value)} /></div>
          </div>
          <div className="grid3">
            <div className="field"><label>…must be before issue</label><input className="input mono" placeholder="QT-7" value={f.refIssueKey ?? ''} onChange={(e) => set('refIssueKey', e.target.value)} /></div>
            <div className="field"><label>Field</label><FieldSelect name="refField" list={dateFields} /></div>
            <div />
          </div>
        </>
      )}

      {kind === 'JQL_COUNT' && (
        <>
          <div className="field"><label>Jira search (JQL)</label>
            <textarea className="textarea" placeholder='project = KST AND labels = ncr AND statusCategory != Done' value={f.jql ?? ''} onChange={(e) => set('jql', e.target.value)} />
          </div>
          <div className="grid2">
            <div className="field"><label>Number found must be</label>
              <select className="select" value={f.op} onChange={(e) => set('op', e.target.value)}>{OPS.slice(0, 6).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </div>
            <div className="field"><label>Value</label><input className="input" type="number" min="0" value={f.expected ?? 0} onChange={(e) => set('expected', e.target.value)} /></div>
          </div>
          {jqlTest && (
            <div className="hint" role="status">
              {jqlTest.busy ? 'Testing the search…'
                : !jqlTest.ok ? <span style={{ color: 'var(--w-bad)' }}>Jira can’t run this search: {jqlTest.message}</span>
                : <>Finds <span className="chip">{jqlTest.count}{jqlTest.count >= 1000 ? '+' : ''} issue{jqlTest.count === 1 ? '' : 's'}</span> right now —
                    {jqlPasses ? <strong style={{ color: 'var(--w-ok)' }}> this check would pass.</strong> : <strong style={{ color: 'var(--w-bad)' }}> this check would fail, so you couldn’t sign off yet.</strong>}</>}
            </div>
          )}
        </>
      )}

      {(kind === 'THRESHOLD' || kind === 'PIN') && (
        <div className="grid3">
          <div className="field"><label>Issue or Confluence page</label><input className="input" placeholder="KLR-12 · or paste a Confluence page link" value={f.issueKey ?? ''} onChange={(e) => set('issueKey', e.target.value)} /></div>
          <div className="field"><label>{ext ? (ext.id.startsWith('confluence') ? 'On this page' : 'On GitHub') : 'Field'}</label><FieldSelect name="field" list={ext?.fields ?? fieldOptions} /></div>
          {kind === 'PIN'
            ? <div className="field"><label>Allowed change (± days or units)</label><input className="input" type="number" min="0" value={f.tolerance} onChange={(e) => set('tolerance', e.target.value)} /></div>
            : <div className="field"><label>Rule</label><select className="select" value={f.op} onChange={(e) => set('op', e.target.value)}>{OPS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>}
        </div>
      )}
      {(kind === 'THRESHOLD' || kind === 'PIN') && looksExternal && (
        <div className="hint">
          {ext ? <>Reading <strong>{ext.id}</strong>. {ext.id.startsWith('confluence')
            ? 'Tip: “Must not change” on Page text means the sign-off needs review if anyone edits the page.'
            : 'Tip: “Must be” Merged = true, or “Must not change” on Latest commit (any new commit needs review). Public repositories only.'}</>
            : 'Paste the link of a Confluence page on this site.'}
        </div>
      )}
      {kind === 'THRESHOLD' && (
        <div className="field"><label>Value</label>
          <div className="row">
            <input className="input" placeholder="Done · 4.2 · 2027-03-01" value={f.expected ?? ''} onChange={(e) => set('expected', e.target.value)} />
            {f.field === 'status' && (
              <button className="btn sm" type="button" onClick={() => { set('op', 'eq'); set('expected', 'any done'); }}>Any finished status</button>
            )}
          </div>
          {f.field === 'status' && <div className="hint">“Any finished status” accepts Done, Closed, Resolved or any other status your team uses for finished work.</div>}
        </div>
      )}

      {kind === 'REVIEW_BY' && (
        <div className="grid2">
          <div className="field"><label>Sign-off runs out</label>
            <select className="select" value={f.expiryMode} onChange={(e) => set('expiryMode', e.target.value)}>
              <option value="days">A number of days after each sign-off</option>
              <option value="date">On a fixed date</option>
            </select>
          </div>
          {f.expiryMode === 'days'
            ? <div className="field"><label>Days</label><input className="input" type="number" min="1" value={f.validDays} onChange={(e) => set('validDays', e.target.value)} /></div>
            : <div className="field"><label>Date</label><input className="input" type="date" value={f.expiresOn ?? ''} onChange={(e) => set('expiresOn', e.target.value)} /></div>}
        </div>
      )}
      {preview && ['PIN', 'THRESHOLD', 'DATE_ORDER'].includes(kind) && (
        <div className="hint">Current value: <span className="chip">{preview.display}</span> <span className="subtlest">({preview.t})</span></div>
      )}

      {kind === 'DEPENDS_ON' && (
        <div className="grid2">
          <div className="field"><label>Decision it relies on</label>
            <select className="select" value={f.upstreamIssueKey ?? ''} onChange={(e) => set('upstreamIssueKey', e.target.value)}>
              <option value="">Choose decision…</option>
              {decisions.filter((d) => d.issueKey !== issueKey).map((d) => <option key={d.id} value={d.issueKey}>{d.issueKey} · {d.title}</option>)}
            </select>
          </div>
          <div className="field"><label>If that decision changes but is still OK</label>
            <select className="select" value={f.tolerateUpstreamDrift ? 'yes' : 'no'} onChange={(e) => set('tolerateUpstreamDrift', e.target.value === 'yes')}>
              <option value="yes">Accept it — only stop if it needs review</option>
              <option value="no">Strict — stop on any change</option>
            </select>
          </div>
        </div>
      )}

      <div className="field"><label>Name (optional)</label><input className="input" placeholder="Describe the check in plain words" value={f.label ?? ''} onChange={(e) => set('label', e.target.value)} /></div>
      {error && <div className="banner error">{error}</div>}
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={submit}>{busy ? 'Checking…' : 'Add check'}</button>
        <button className="btn subtle" onClick={onCancel}>Cancel</button>
        <span className="spacer" />
        <span className="hint">Adding a check clears existing sign-offs.</span>
      </div>
    </div>
  );
}
