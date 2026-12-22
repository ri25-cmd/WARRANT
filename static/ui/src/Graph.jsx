import React, { useMemo } from 'react';
import { STATE_LABEL, fmtDay, isExternal } from './api.js';

const W = 256, H = 64, COL = 330, GAP = 16, PAD = 20, TOP = 30;
const STATE_FILL = {
  WARRANTED: 'var(--w-ok-bold)', DRIFTED: 'var(--w-warn-bold)', STALE: 'var(--w-bad-bold)', BLOCKED: 'var(--w-hold-bold)', PENDING: 'var(--w-link)', UNVERIFIABLE: 'var(--w-unv-bold)',
};
const STATE_TEXT = {
  WARRANTED: 'var(--w-ok)', DRIFTED: 'var(--w-warn)', STALE: 'var(--w-bad)', BLOCKED: 'var(--w-hold)', PENDING: 'var(--w-pend)', UNVERIFIABLE: 'var(--w-unv)',
};
const RESULT_FILL = { HOLDS: 'var(--w-ok-bold)', DRIFTED: 'var(--w-warn-bold)', FAILS: 'var(--w-bad-bold)', UNKNOWN: 'var(--w-hold-bold)' };

const trunc = (s = '', n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** Up to two lines of at most n characters, breaking between words. */
const wrap2 = (s = '', n) => {
  const words = s.split(/\s+/);
  let a = '';
  while (words.length && (a ? `${a} ${words[0]}` : words[0]).length <= n) a = a ? `${a} ${words.shift()}` : words.shift();
  if (!a) return [trunc(s, n)];
  return words.length ? [a, trunc(words.join(' '), n)] : [a];
};

/**
 * Layered dependency graph: evidence (issues and queries) on the left, decisions to the right
 * ordered by dependency depth. With `overlay` (what-if results) nodes show the simulated state
 * and the cascade animates hop by hop along the propagation path.
 */
export default function Graph({ decisions, evidence, selected, onSelect, overlay }) {
  const layout = useMemo(() => {
    const byId = new Map(decisions.map((d) => [d.id, d]));
    const depth = new Map();
    const depthOf = (id, seen = new Set()) => {
      if (depth.has(id)) return depth.get(id);
      if (seen.has(id)) return 0;
      seen.add(id);
      const d = byId.get(id);
      const ups = (d?.upstream ?? []).map((u) => u.decisionId).filter((x) => byId.has(x));
      const v = ups.length ? 1 + Math.max(...ups.map((u) => depthOf(u, seen))) : 0;
      depth.set(id, v);
      return v;
    };
    decisions.forEach((d) => depthOf(d.id));

    // evidence nodes in order of first use
    const evNodes = [];
    const evIndex = new Map();
    const edges = [];
    for (const d of [...decisions].sort((a, b) => depth.get(a.id) - depth.get(b.id))) {
      for (const r of d.results) {
        if (r.kind === 'DEPENDS_ON') continue;
        const ids = r.kind === 'JQL_COUNT' ? [`q:${r.assumptionId}`] : r.evidence;
        for (const id of ids) {
          if (!evIndex.has(id)) {
            evIndex.set(id, evNodes.length);
            evNodes.push({
              id,
              key: id.startsWith('q:') ? 'Jira search' : /^confluence:/i.test(id) ? 'Confluence page' : /^github:/i.test(id) ? 'GitHub' : id,
              title: id.startsWith('q:') ? r.label : (evidence?.[id]?.visible === false ? (isExternal(id) ? 'Can’t be read' : 'Restricted issue') : evidence?.[id]?.summary ?? ''),
              sub: id.startsWith('q:') ? `finds ${r.observed} now` : (evidence?.[id]?.dueDate ? `Due ${fmtDay(evidence[id].dueDate)}` : evidence?.[id]?.status ?? ''),
              status: r.status,
            });
          } else if (r.status === 'FAILS') {
            evNodes[evIndex.get(id)].status = 'FAILS';
          } else if (r.status === 'DRIFTED' && evNodes[evIndex.get(id)].status === 'HOLDS') {
            evNodes[evIndex.get(id)].status = 'DRIFTED';
          }
          edges.push({ from: id, to: d.id, status: r.status, kind: 'ev', assumptionId: r.assumptionId });
        }
      }
      for (const u of d.upstream) {
        const res = d.results.find((r) => r.kind === 'DEPENDS_ON' && r.spec?.upstreamDecisionId === u.decisionId);
        edges.push({ from: u.decisionId, to: d.id, status: res?.status ?? 'HOLDS', kind: 'dep', tolerant: res?.spec?.tolerateUpstreamDrift !== false });
      }
    }
    const pos = new Map();
    evNodes.forEach((n, i) => pos.set(n.id, { x: PAD, y: TOP + PAD + i * (H + GAP) }));
    const cols = new Map();
    decisions.forEach((d) => {
      const c = depth.get(d.id) + 1;
      const list = cols.get(c) ?? [];
      list.push(d);
      cols.set(c, list);
    });
    for (const [c, list] of cols) {
      list.forEach((d, i) => pos.set(d.id, { x: PAD + c * COL, y: TOP + PAD + 10 + i * (H + GAP * 2.2) }));
    }
    const maxRows = Math.max(evNodes.length, ...[...cols.values()].map((l) => l.length * 1.35));
    const width = PAD * 2 + (Math.max(0, ...cols.keys()) + 1) * COL - (COL - W);
    const height = Math.max(160, TOP + PAD * 2 + maxRows * (H + GAP));
    const ncols = Math.max(0, ...cols.keys());
    return { evNodes, edges, pos, width, height, ncols };
  }, [decisions, evidence]);

  const stateOf = (d) => overlay?.[d.id]?.after ?? d.state;
  const delayOf = (id) => (overlay?.[id]?.changed ? Math.max(0, (overlay[id].path?.length ?? 1) - 1) * 0.35 : 0);

  return (
    <svg width={layout.width} height={layout.height} role="img" aria-label="Decision dependency graph">
      <defs>
        <marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--w-border-bold)" />
        </marker>
      </defs>
      <text className="colhead" x={PAD} y={PAD + 8}>Facts in Jira</text>
      {Array.from({ length: layout.ncols }, (_, i) => (
        <text key={i} className="colhead" x={PAD + (i + 1) * COL} y={PAD + 8}>{i === 0 ? 'Decisions' : 'Rely on earlier decisions'}</text>
      ))}
      {layout.edges.map((e, i) => {
        const a = layout.pos.get(e.from), b = layout.pos.get(e.to);
        if (!a || !b) return null;
        const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x - 4, y2 = b.y + H / 2;
        const mx = (x1 + x2) / 2;
        const toDec = decisions.find((d) => d.id === e.to);
        const simulatedHot = overlay && overlay[e.to]?.changed && ['STALE', 'BLOCKED', 'UNVERIFIABLE'].includes(overlay[e.to].after);
        let cls = e.status === 'FAILS' ? 'hot' : e.status === 'DRIFTED' ? 'warm' : '';
        if (e.kind === 'dep' && toDec && stateOf(toDec) === 'BLOCKED' && ['STALE', 'BLOCKED', 'PENDING', 'UNVERIFIABLE'].includes(stateOf(decisions.find((d) => d.id === e.from) ?? {}))) cls = 'hot';
        if (overlay) {
          if (e.kind === 'ev') {
            // colour an evidence line by that condition's own simulated result, not by its decision
            const st = overlay[e.to]?.conditions?.[e.assumptionId] ?? e.status;
            cls = st === 'FAILS' ? 'hot' : st === 'DRIFTED' ? 'warm' : '';
          } else {
            const up = overlay[e.from]?.after ?? stateOf(decisions.find((d) => d.id === e.from) ?? {});
            cls = simulatedHot && ['STALE', 'BLOCKED', 'UNVERIFIABLE'].includes(up) ? 'hot' : (overlay[e.to]?.changed && up === 'DRIFTED' ? 'warm' : '');
          }
        }
        return (
          <path key={i} className={`gedge ${e.kind === 'dep' ? 'dep' : ''} ${e.tolerant ? 'tolerant' : ''} ${cls}`}
            d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} markerEnd="url(#arr)"
            style={{ transitionDelay: `${delayOf(e.to)}s` }} />
        );
      })}
      {layout.evNodes.map((n) => {
        const p = layout.pos.get(n.id);
        return (
          <g key={n.id} className="gnode evidence" transform={`translate(${p.x},${p.y})`}>
            <rect className="card" width={W} height={H} rx="6" />
            <rect className="stripe" width="4" height={H} rx="2" fill={RESULT_FILL[n.status] ?? 'var(--w-border-bold)'} />
            <text className="k" x="14" y="19">{n.key}</text>
            <text className="t" x="14" y="37">{trunc(n.title, 38)}</text>
            <text className="t subtlest" x="14" y="53" style={{ fontSize: 10.5, fill: 'var(--w-text-subtlest)' }}>{trunc(n.sub, 40)}</text>
          </g>
        );
      })}
      {decisions.map((d) => {
        const p = layout.pos.get(d.id);
        const s = stateOf(d);
        const changed = overlay?.[d.id]?.changed;
        return (
          <g key={d.id} className={`gnode ${selected === d.id ? 'sel' : ''} ${changed && ['STALE', 'BLOCKED', 'UNVERIFIABLE'].includes(s) ? 'pulse' : ''}`}
            transform={`translate(${p.x},${p.y})`} style={{ cursor: 'pointer', animationDelay: `${delayOf(d.id)}s` }}
            onClick={() => onSelect?.(d.id)}>
            <rect className="card" width={W} height={H} rx="6" style={{ animationDelay: `${delayOf(d.id)}s` }} />
            <rect className="stripe" width="5" height={H} rx="2" fill={STATE_FILL[s]} style={{ transitionDelay: `${delayOf(d.id)}s` }} />
            <text className="k" x="14" y="20">{d.issueKey}</text>
            <text className="s" x={W - 10} y="20" textAnchor="end" fill={STATE_TEXT[s]} style={{ transition: 'fill .4s', transitionDelay: `${delayOf(d.id)}s` }}>
              {changed ? `${STATE_LABEL[d.state]} → ${STATE_LABEL[s]}` : STATE_LABEL[s]}
            </text>
            {wrap2(d.title, 36).map((line, i) => <text key={i} className="t" x="14" y={38 + i * 15}>{line}</text>)}
          </g>
        );
      })}
    </svg>
  );
}
