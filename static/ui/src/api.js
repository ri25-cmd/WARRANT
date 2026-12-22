import { invoke, router } from '@forge/bridge';

/** Calls a resolver and unwraps the { ok, data | error } envelope. */
export async function call(name, payload = {}) {
  const res = await invoke(name, payload);
  if (!res || res.ok === false) {
    const err = new Error(res?.error || 'Request failed');
    err.code = res?.code;
    throw err;
  }
  return res.data;
}

export const isExternal = (k = '') => /^(confluence|github):/i.test(k);
/** "confluence:123" → "Confluence page 123"; "github:o/r#4" → "o/r #4"; Jira keys unchanged. */
export const refLabel = (k = '') => {
  if (/^confluence:/i.test(k)) return `Confluence ${k.split(':')[1]}`;
  if (/^github:/i.test(k)) return k.slice(7).replace(/@HEAD$/i, '').replace('@', ' @ ').replace(/:(?!.*:)/, ' · ');
  return k;
};
const refLink = (k) => {
  if (/^confluence:/i.test(k)) return `/wiki/pages/viewpage.action?pageId=${k.split(':')[1]}`;
  const m = k.match(/^github:([^/]+)\/([^#@]+)(?:#(\d+)|@([^:]+)(?::(.+))?)$/i);
  if (!m) return null;
  return m[3] ? `https://github.com/${m[1]}/${m[2]}/pull/${m[3]}` : `https://github.com/${m[1]}/${m[2]}/${m[5] ? `blob/${m[4]}/${m[5]}` : `tree/${m[4]}`}`;
};
export const openIssue = (issueKey) => (isExternal(issueKey)
  ? router.open(refLink(issueKey)).catch(() => {})
  : router.navigate({ target: 'issue', issueKey }).catch(() => {}));

/** Plain names shown to people. Internal codes (WARRANTED, STALE…) stay the same for JQL and agents. */
export const STATE_LABEL = {
  WARRANTED: 'Valid',
  DRIFTED: 'Changed but OK',
  STALE: 'Needs review',
  BLOCKED: 'On hold',
  PENDING: 'Not signed',
  UNVERIFIABLE: 'Can’t check',
};

export const STATE_HELP = {
  WARRANTED: 'Signed off, and every check still passes. Nothing has changed since sign-off.',
  DRIFTED: 'Signed off. Something moved since then, but only within the range the approver allowed.',
  STALE: 'A check failed after sign-off, or the sign-off expired. Someone has to look again and sign off again.',
  BLOCKED: 'Its own checks pass, but it relies on another decision that needs review.',
  PENDING: 'The checks are set up, but nobody has signed off yet.',
  UNVERIFIABLE: 'A fact this sign-off depends on was deleted or can’t be read any more. Someone has to check what happened and sign off again.',
};

export const KIND_LABEL = {
  PIN: 'Must not change',
  THRESHOLD: 'Must be',
  JQL_COUNT: 'Search',
  DATE_ORDER: 'Date gap',
  DEPENDS_ON: 'Relies on',
  REVIEW_BY: 'Expiry',
};

export function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 45) return 'just now';
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtStamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** "2027-01-30" → "30 Jan 2027" (date-only strings are read as calendar dates, not UTC instants). */
export function fmtDay(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return ymd ?? '';
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export const initials = (name = '?') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('') || '?';
