import api, { route } from '@forge/api';
import { Assumption, CanonicalValue, EvidenceProvider, Facts, canonicalize, gatherFacts, missing } from './engine';
import * as sources from './sources';

/**
 * Jira gateway. Evidence is read as the app (consistent state for every viewer, works in
 * triggers without a user). Every user-facing read is permission-checked as the user and
 * evidence the user cannot browse is redacted before it leaves the backend.
 */

type Requester = ReturnType<typeof api.asApp>;
const asApp = () => api.asApp();

async function json<T>(res: Response | { ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }): Promise<T> {
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new JiraError(res.status, body.slice(0, 400));
  }
  return (await res.json()) as T;
}

export class JiraError extends Error {
  constructor(public status: number, public body: string) {
    super(`Jira API ${status}: ${body}`);
  }
}

const MAX_COUNT = 1000;

interface IssueBean { key: string; fields: Record<string, unknown> }

/** Jira as an evidence provider: issue fields over REST, exact JQL counts over enhanced search. */
export function jiraEvidence(requester: Requester = asApp()): EvidenceProvider {
  return {
    name: 'Jira',
    async getFields(key, fields) {
      const res = await requester.requestJira(route`/rest/api/3/issue/${key}?fields=${fields.join(',')}`);
      if (res.status === 404) return { error: `${key} not found or not visible` };
      try {
        const bean = await json<IssueBean>(res);
        return { values: bean.fields ?? {} };
      } catch (e) {
        return { error: e instanceof JiraError ? `Jira returned ${e.status}` : String(e) };
      }
    },
    async count(jql) {
      try {
        return await countJql(jql, requester);
      } catch (e) {
        throw new Error(e instanceof JiraError ? `Query rejected by Jira (${e.status}): ${extractJiraMessage(e.body)}` : String(e));
      }
    },
  };
}

/** Routes each piece of evidence to its system: Jira issues, Confluence pages, GitHub. */
export function evidenceRouter(requester: Requester = asApp(), who: sources.Who = 'app'): EvidenceProvider {
  const jiraP = jiraEvidence(requester);
  return {
    name: 'Jira · Confluence · GitHub',
    getFields: (id, fields) => (sources.isExternal(id) ? sources.getFields(id, fields, who) : jiraP.getFields(id, fields)),
    count: (q) => jiraP.count(q),
  };
}

/** Fetch exactly the facts the checks need (a missing issue or page never fails the batch). */
export async function fetchFacts(assumptions: Assumption[], requester: Requester = asApp()): Promise<Facts & { errors: Record<string, string> }> {
  return gatherFacts(assumptions, evidenceRouter(requester), new Date().toISOString().slice(0, 10));
}

export function extractJiraMessage(body: string): string {
  try {
    const j = JSON.parse(body) as { errorMessages?: string[]; errors?: Record<string, string> };
    return [...(j.errorMessages ?? []), ...Object.values(j.errors ?? {})].join('; ') || body;
  } catch {
    return body;
  }
}

/** Exact count via the enhanced search endpoint (no total is returned, so we page). */
export async function countJql(jql: string, requester: Requester = asApp()): Promise<number> {
  let count = 0;
  let nextPageToken: string | undefined;
  do {
    const res = await requester.requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql, fields: ['id'], maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) }),
    });
    const page = await json<{ issues: unknown[]; nextPageToken?: string; isLast?: boolean }>(res);
    count += page.issues?.length ?? 0;
    nextPageToken = page.isLast === false || page.nextPageToken ? page.nextPageToken : undefined;
  } while (nextPageToken && count < MAX_COUNT);
  return count;
}

export async function validateJql(jql: string): Promise<{ ok: boolean; message?: string; count?: number }> {
  try {
    const count = await countJql(jql, api.asUser());
    return { ok: true, count };
  } catch (e) {
    return { ok: false, message: e instanceof JiraError ? extractJiraMessage(e.body) : String(e) };
  }
}

/** Issue keys the *current user* can browse (others get redacted). */
export async function visibleToUser(keys: string[]): Promise<Set<string>> {
  const visible = new Set<string>();
  const uniq = [...new Set(keys)];
  for (let i = 0; i < uniq.length; i += 8) {
    await Promise.all(uniq.slice(i, i + 8).map(async (k) => {
      const res = await api.asUser().requestJira(route`/rest/api/3/issue/${k}?fields=summary`);
      if (res.ok) visible.add(k);
    }));
  }
  return visible;
}

export async function userCan(permission: 'BROWSE_PROJECTS' | 'EDIT_ISSUES' | 'ADMINISTER_PROJECTS', target: { projectKey?: string; issueKey?: string }): Promise<boolean> {
  const res = target.issueKey
    ? await api.asUser().requestJira(route`/rest/api/3/mypermissions?issueKey=${target.issueKey}&permissions=${permission}`)
    : await api.asUser().requestJira(route`/rest/api/3/mypermissions?projectKey=${target.projectKey ?? ''}&permissions=${permission}`);
  if (!res.ok) return false;
  const body = (await res.json()) as { permissions?: Record<string, { havePermission?: boolean }> };
  return !!body.permissions?.[permission]?.havePermission;
}

export async function currentUser(): Promise<{ accountId: string; displayName: string }> {
  const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
  const me = await json<{ accountId: string; displayName: string }>(res);
  return { accountId: me.accountId, displayName: me.displayName };
}

export async function getIssueBasics(key: string, requester: Requester = api.asUser()): Promise<{ key: string; summary: string; projectKey: string; status: string; issueType: string } | null> {
  const res = await requester.requestJira(route`/rest/api/3/issue/${key}?fields=summary,project,status,issuetype`);
  if (!res.ok) return null;
  const b = (await res.json()) as { key: string; fields: { summary: string; project: { key: string }; status: { name: string }; issuetype: { name: string } } };
  return { key: b.key, summary: b.fields.summary, projectKey: b.fields.project.key, status: b.fields.status?.name, issueType: b.fields.issuetype?.name };
}

export async function getIssueSummaries(keys: string[]): Promise<Record<string, { summary: string; status: string; statusCategory: string; dueDate: string | null }>> {
  const out: Record<string, { summary: string; status: string; statusCategory: string; dueDate: string | null }> = {};
  const uniq = [...new Set(keys)];
  for (let i = 0; i < uniq.length; i += 8) {
    await Promise.all(uniq.slice(i, i + 8).map(async (k) => {
      const res = await asApp().requestJira(route`/rest/api/3/issue/${k}?fields=summary,status,duedate`);
      if (!res.ok) return;
      const b = (await res.json()) as { fields: { summary: string; status: { name: string; statusCategory?: { key: string } }; duedate?: string } };
      out[k] = { summary: b.fields.summary, status: b.fields.status?.name, statusCategory: b.fields.status?.statusCategory?.key ?? '', dueDate: b.fields.duedate ?? null };
    }));
  }
  return out;
}

/** Field catalogue for the condition builder: id, name and comparable type. */
export async function listFields(): Promise<{ id: string; name: string; type: string }[]> {
  const res = await api.asUser().requestJira(route`/rest/api/3/field`);
  const fields = await json<{ id: string; name: string; schema?: { type?: string; custom?: string } }[]>(res);
  const comparable = new Set(['date', 'datetime', 'number', 'string', 'status', 'priority', 'option', 'user', 'array', 'version', 'resolution']);
  return fields
    .filter((f) => f.schema?.type && comparable.has(f.schema.type))
    .filter((f) => !['attachment', 'comment', 'worklog', 'issuelinks', 'subtasks', 'watches', 'votes', 'thumbnail', 'timetracking', 'lastViewed', 'project', 'issuetype', 'creator', 'reporter', 'issuekey'].includes(f.id))
    .map((f) => ({ id: f.id, name: f.name, type: f.schema!.type! }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function readFieldValue(issueKey: string, field: string): Promise<CanonicalValue> {
  if (sources.isExternal(issueKey)) {
    const r = await sources.getFields(issueKey, [field], 'user');
    return 'error' in r ? missing(r.error) : canonicalize(r.values[field], field);
  }
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=${field}`);
  if (!res.ok) return missing(res.status === 404 ? `${issueKey} not found or not visible` : `Jira returned ${res.status}`);
  const b = (await res.json()) as IssueBean;
  return canonicalize(b.fields?.[field], field);
}

// ---------------------------------------------------------------- write-back (native objects)
const LABELS = { STALE: 'warrant-stale', BLOCKED: 'warrant-blocked', UNVERIFIABLE: 'warrant-unverifiable' } as const;

/**
 * Mirror the warrant state into an issue entity property. Indexed by the jira:entityProperty module,
 * so it is searchable in JQL (e.g. warrantState = STALE) and cannot be removed by editing labels.
 */
export async function setWarrantProperty(issueKey: string, value: {
  state: string; needsReapproval: boolean; headline: string; evaluatedAt: string;
}): Promise<void> {
  const res = await asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/warrant`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...value,
      headline: value.headline.slice(0, 250),
      needsReapproval: value.needsReapproval ? 'yes' : 'no',
      evaluatedAt: value.evaluatedAt.slice(0, 19) + 'Z', // JQL date index rejects milliseconds
    }),
  });
  if (!res.ok) console.warn(`setWarrantProperty ${issueKey}: ${res.status}`);
}

export async function syncLabels(issueKey: string, state: string): Promise<void> {
  const update: { add?: string; remove?: string }[] = [];
  for (const [s, label] of Object.entries(LABELS)) update.push(s === state ? { add: label } : { remove: label });
  const res = await asApp().requestJira(route`/rest/api/3/issue/${issueKey}?notifyUsers=false`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: update } }),
  });
  if (!res.ok && res.status !== 404) console.warn(`syncLabels ${issueKey}: ${res.status}`);
}

type AdfNode = Record<string, unknown>;
const text = (t: string, marks?: AdfNode[]): AdfNode => (marks ? { type: 'text', text: t, marks } : { type: 'text', text: t });
const strong = [{ type: 'strong' }];

export async function postStateComment(issueKey: string, opts: {
  emoji: string; title: string; headline: string; lines: string[]; footer: string;
  /** Approvers to @mention, so the people who signed are actually notified. */
  mention?: { accountId: string; name: string }[];
}): Promise<void> {
  const mentions = (opts.mention ?? []).slice(0, 10);
  const body = {
    type: 'doc', version: 1,
    content: [
      { type: 'paragraph', content: [text(`${opts.emoji} WARRANT · ${opts.title}`, strong)] },
      ...(mentions.length
        ? [{ type: 'paragraph', content: [
            ...mentions.flatMap((m, i) => [
              ...(i ? [text(' ')] : []),
              { type: 'mention', attrs: { id: m.accountId, text: `@${m.name}` } },
            ]),
            text(mentions.length > 1 ? ' — the facts behind your sign-offs have changed. Please take another look.' : ' — the facts behind your sign-off have changed. Please take another look.'),
          ] }]
        : []),
      { type: 'paragraph', content: [text(opts.headline)] },
      ...(opts.lines.length
        ? [{ type: 'bulletList', content: opts.lines.slice(0, 8).map((l) => ({ type: 'listItem', content: [{ type: 'paragraph', content: [text(l)] }] })) }]
        : []),
      { type: 'paragraph', content: [text(opts.footer, [{ type: 'em' }])] },
    ],
  };
  const res = await asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) console.warn(`postStateComment ${issueKey}: ${res.status}`);
}

// ---------------------------------------------------------------- sample program helpers
export async function projectIssueTypes(projectKey: string): Promise<{ id: string; name: string; subtask: boolean }[]> {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`);
  const p = await json<{ issueTypes?: { id: string; name: string; subtask: boolean }[] }>(res);
  return p.issueTypes ?? [];
}

export async function createIssues(issueUpdates: { fields: Record<string, unknown> }[]): Promise<{ keys: string[]; errors: string[] }> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ issueUpdates }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    issues?: { key: string }[];
    errors?: { elementErrors?: { errors?: Record<string, string>; errorMessages?: string[] }; failedElementNumber?: number }[];
  };
  const errors = (body.errors ?? []).map((e) => [
    ...(e.elementErrors?.errorMessages ?? []),
    ...Object.entries(e.elementErrors?.errors ?? {}).map(([k, v]) => `${k}: ${v}`),
  ].join('; '));
  return { keys: (body.issues ?? []).map((i) => i.key), errors };
}

export async function transitionToCategory(issueKey: string, category: 'done' | 'indeterminate' | 'new'): Promise<boolean> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`);
  if (!res.ok) return false;
  const body = (await res.json()) as { transitions: { id: string; to: { statusCategory?: { key: string } } }[] };
  const t = body.transitions.find((x) => x.to?.statusCategory?.key === category);
  if (!t) return false;
  const r2 = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transition: { id: t.id } }),
  });
  return r2.ok;
}

export async function linkIssues(inward: string, outward: string, typeName = 'Relates'): Promise<void> {
  await api.asUser().requestJira(route`/rest/api/3/issueLink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: { name: typeName }, inwardIssue: { key: inward }, outwardIssue: { key: outward } }),
  }).catch(() => undefined);
}
