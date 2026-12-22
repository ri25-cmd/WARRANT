import api, { route } from '@forge/api';
import * as store from './store';

/**
 * Evidence outside Jira. A check's "issue" can be a Confluence page or a GitHub pull request,
 * issue, branch or file. They are written as stable ids so the engine treats them like any key:
 *   confluence:123456            a Confluence page on this site
 *   github:owner/repo#42         a GitHub pull request or issue (public repositories)
 *   github:owner/repo@main       the latest commit on a branch or tag
 *   github:owner/repo@main:path  the latest commit that touched a file
 * People can paste the page or GitHub link instead; normalizeRef turns it into the id.
 */

export type Who = 'app' | 'user';

/**
 * GitHub evidence is implemented and tested but switched off in the submitted build:
 * reading GitHub means data leaves Atlassian (no "Runs on Atlassian"), and only public
 * repositories can be read without an OAuth connection. Turning it on = set this to true
 * and add `external.fetch.backend: [{ address: api.github.com }]` to the manifest.
 */
export const GITHUB_ENABLED = false;
export type SourceField = { id: string; name: string; type: string };

type Ref =
  | { source: 'confluence'; pageId: string }
  | { source: 'github'; owner: string; repo: string; number: number }
  | { source: 'github-ref'; owner: string; repo: string; ref: string; path?: string };

const GH_NAME = /^[A-Za-z0-9_.-]+$/;

export const isExternal = (id: string) => /^(confluence|github):/i.test(id);

/** Accepts an id or a pasted Confluence / GitHub link; returns the canonical id, or null. */
export function normalizeRef(input: string): string | null {
  const s = (input ?? '').trim();
  if (!s) return null;
  let m = s.match(/^confluence:(\d+)$/i) ?? s.match(/\/wiki\/.*\/pages\/(\d+)/) ?? s.match(/[?&]pageId=(\d+)/);
  if (m) return `confluence:${m[1]}`;
  m = s.match(/^github:([^/\s]+)\/([^#@\s]+)#(\d+)$/i) ?? s.match(/github\.com\/([^/\s]+)\/([^/\s]+)\/(?:pull|issues)\/(\d+)/);
  if (m && GH_NAME.test(m[1]) && GH_NAME.test(m[2])) return `github:${m[1]}/${m[2]}#${m[3]}`;
  m = s.match(/^github:([^/\s]+)\/([^#@\s]+)@([^:\s]+)(?::(.+))?$/i) ?? s.match(/github\.com\/([^/\s]+)\/([^/\s]+)\/(?:tree|blob)\/([^/\s]+)(?:\/(.+))?$/);
  if (m && GH_NAME.test(m[1]) && GH_NAME.test(m[2])) return `github:${m[1]}/${m[2]}@${m[3]}${m[4] ? `:${m[4].replace(/\/+$/, '')}` : ''}`;
  m = s.match(/github\.com\/([^/\s]+)\/([^/\s#?]+?)(?:\.git)?\/?$/);
  if (m && GH_NAME.test(m[1]) && GH_NAME.test(m[2])) return `github:${m[1]}/${m[2]}@HEAD`;
  return null;
}

function parse(id: string): Ref | null {
  let m = id.match(/^confluence:(\d+)$/);
  if (m) return { source: 'confluence', pageId: m[1] };
  m = id.match(/^github:([^/]+)\/([^#@]+)#(\d+)$/);
  if (m) return { source: 'github', owner: m[1], repo: m[2], number: Number(m[3]) };
  m = id.match(/^github:([^/]+)\/([^#@]+)@([^:]+)(?::(.+))?$/);
  if (m) return { source: 'github-ref', owner: m[1], repo: m[2], ref: m[3], path: m[4] };
  return null;
}

/** The fields a person can check on each kind of source (shown in the form instead of Jira fields). */
export function fieldsFor(id: string): SourceField[] {
  const r = parse(id);
  if (!r) return [];
  if (r.source === 'confluence') return [
    { id: 'body', name: 'Page text', type: 'string' },
    { id: 'version', name: 'Version number', type: 'number' },
    { id: 'title', name: 'Title', type: 'string' },
    { id: 'status', name: 'Status (current / archived)', type: 'string' },
  ];
  if (r.source === 'github') return [
    { id: 'merged', name: 'Merged (true / false)', type: 'string' },
    { id: 'state', name: 'State (open / closed)', type: 'string' },
    { id: 'title', name: 'Title', type: 'string' },
  ];
  return [{ id: 'commit', name: r.path ? 'Latest commit to this file' : 'Latest commit', type: 'string' }];
}

export function linkFor(id: string): string | null {
  const r = parse(id);
  if (!r) return null;
  if (r.source === 'confluence') return `/wiki/pages/viewpage.action?pageId=${r.pageId}`;
  if (r.source === 'github') return `https://github.com/${r.owner}/${r.repo}/pull/${r.number}`;
  return `https://github.com/${r.owner}/${r.repo}/${r.path ? `blob/${r.ref}/${r.path}` : `tree/${r.ref}`}`;
}

// ------------------------------------------------------------------ Confluence
async function confluencePage(pageId: string, who: Who, withBody: boolean) {
  const req = who === 'app' ? api.asApp() : api.asUser();
  const res = withBody
    ? await req.requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`)
    : await req.requestConfluence(route`/wiki/api/v2/pages/${pageId}`);
  if (res.status === 404) return { error: `Confluence page ${pageId} not found or not visible` };
  if (res.status === 401 || res.status === 403) {
    return { error: 'WARRANT can’t read Confluence on this site — install WARRANT in Confluence too, or check the page permissions' };
  }
  if (!res.ok) return { error: `Confluence returned ${res.status}` };
  const p = (await res.json()) as { title?: string; status?: string; version?: { number?: number; createdAt?: string }; body?: { atlas_doc_format?: { value?: string } } };
  let body: unknown = null;
  if (withBody && p.body?.atlas_doc_format?.value) {
    try { body = JSON.parse(p.body.atlas_doc_format.value); } catch { body = p.body.atlas_doc_format.value; }
  }
  return { values: { title: p.title ?? '', status: p.status ?? '', version: p.version?.number ?? null, body } as Record<string, unknown> };
}

// ------------------------------------------------------------------ GitHub (public repositories)
const GH_TTL_MS = 120_000;
async function github(path: string): Promise<{ ok: true; body: any } | { ok: false; error: string }> {
  const cacheKey = `gh:${path}`;
  try {
    const cached = await store.getMeta(cacheKey);
    if (cached) {
      const c = JSON.parse(cached) as { at: number; body: unknown };
      if (Date.now() - c.at < GH_TTL_MS) return { ok: true, body: c.body };
    }
  } catch { /* cache is best-effort */ }
  const res = await api.fetch(`https://api.github.com${path}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'warrant-forge-app', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (res.status === 404) return { ok: false, error: 'not found on GitHub (only public repositories can be read)' };
  if (res.status === 403 || res.status === 429) return { ok: false, error: 'GitHub rate limit reached — WARRANT will try again on the next check' };
  if (!res.ok) return { ok: false, error: `GitHub returned ${res.status}` };
  const body = await res.json();
  try { await store.setMeta(cacheKey, JSON.stringify({ at: Date.now(), body })); } catch { /* ignore */ }
  return { ok: true, body };
}

/** Values of the requested fields of an external source, in the raw shapes canonicalize() understands. */
export async function getFields(id: string, fields: string[], who: Who): Promise<{ values: Record<string, unknown> } | { error: string }> {
  const r = parse(id);
  if (!r) return { error: `${id} is not a recognised Confluence or GitHub reference` };
  if (r.source !== 'confluence' && !GITHUB_ENABLED) return { error: 'GitHub evidence is not switched on in this version of WARRANT — use a Jira issue or a Confluence page' };
  if (r.source === 'confluence') return confluencePage(r.pageId, who, fields.includes('body'));
  if (r.source === 'github') {
    const g = await github(`/repos/${r.owner}/${r.repo}/pulls/${r.number}`);
    if (g.ok) return { values: { state: g.body.state, merged: g.body.merged ? 'true' : 'false', title: g.body.title } };
    // Not a pull request: try it as an issue.
    const i = await github(`/repos/${r.owner}/${r.repo}/issues/${r.number}`);
    if (!i.ok) return { error: `${r.owner}/${r.repo} #${r.number} ${i.error}` };
    return { values: { state: i.body.state, merged: 'false', title: i.body.title } };
  }
  const q = r.path
    ? `/repos/${r.owner}/${r.repo}/commits?sha=${encodeURIComponent(r.ref)}&path=${encodeURIComponent(r.path)}&per_page=1`
    : `/repos/${r.owner}/${r.repo}/commits/${encodeURIComponent(r.ref)}`;
  const g = await github(q);
  if (!g.ok) return { error: `${r.owner}/${r.repo}@${r.ref} ${g.error}` };
  const c = Array.isArray(g.body) ? g.body[0] : g.body;
  if (!c?.sha) return { error: `${r.owner}/${r.repo}: no commits found${r.path ? ` for ${r.path}` : ''}` };
  return { values: { commit: `c-${String(c.sha).slice(0, 10)}` } };
}

/** Short title for lists and the map. Confluence is read as the person, so hidden pages stay hidden. */
export async function describe(id: string): Promise<{ summary: string; status: string; visible: boolean }> {
  const r = parse(id);
  if (!r) return { summary: id, status: '', visible: false };
  if (r.source === 'confluence') {
    const p = await confluencePage(r.pageId, 'user', false).catch(() => ({ error: 'unreadable' }));
    return 'error' in p
      ? { summary: `Confluence page ${r.pageId}`, status: 'Can’t read', visible: !/not found|permissions/.test(p.error ?? '') }
      : { summary: String(p.values.title || `Page ${r.pageId}`), status: `Confluence · v${p.values.version ?? '?'}`, visible: true };
  }
  if (r.source === 'github') return { summary: `${r.owner}/${r.repo} #${r.number}`, status: 'GitHub', visible: true };
  return { summary: `${r.owner}/${r.repo}${r.path ? ` · ${r.path}` : ''}`, status: `GitHub · ${r.ref}`, visible: true };
}
