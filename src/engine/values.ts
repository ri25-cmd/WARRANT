import { CanonicalValue, Op } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

export const missing = (why = 'missing'): CanonicalValue => ({ t: 'missing', v: null, display: why });

export function fmtDate(iso: string): string {
  const m = ISO_DATE.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function dateToDays(iso: string): number {
  const m = ISO_DATE.exec(iso);
  if (!m) return NaN;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const d = new Date((dateToDays(iso) + days) * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export const dateValue = (iso: string): CanonicalValue => {
  const v = iso.slice(0, 10);
  return { t: 'date', v, display: fmtDate(v) };
};
export const numberValue = (n: number): CanonicalValue => ({ t: 'number', v: n, display: formatNumber(n) });
export const stringValue = (s: string): CanonicalValue => ({ t: 'string', v: s, display: s });

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
}

/**
 * Convert any raw Jira REST field value into a canonical, comparable value.
 * Handles: dates, datetimes, numbers, strings, status, priority/option/version objects,
 * users, arrays (labels, components, fixVersions, multi-selects). Generic by design:
 * the engine works on any field id, including custom fields.
 */
export function canonicalize(raw: unknown, fieldId = ''): CanonicalValue {
  if (raw === null || raw === undefined || raw === '') return missing('empty');
  if (typeof raw === 'number') return numberValue(raw);
  if (typeof raw === 'boolean') return stringValue(raw ? 'true' : 'false');
  if (typeof raw === 'string') {
    if (ISO_DATE.test(raw) && (raw.length === 10 || /T\d{2}:/.test(raw))) return dateValue(raw);
    const asNum = Number(raw);
    if (fieldId !== 'summary' && raw.trim() !== '' && !Number.isNaN(asNum) && /^-?\d+(\.\d+)?$/.test(raw.trim())) {
      return numberValue(asNum);
    }
    return stringValue(raw);
  }
  if (Array.isArray(raw)) {
    const items = raw.map((r) => {
      const c = canonicalize(r);
      return c.t === 'missing' ? '' : String(c.display);
    }).filter(Boolean).sort();
    return { t: 'list', v: items, display: items.length ? items.join(', ') : '—' };
  }
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    if (fieldId === 'status' || (o.statusCategory && o.id)) {
      const cat = (o.statusCategory as Record<string, unknown> | undefined)?.key as string | undefined;
      return { t: 'status', v: String(o.id ?? o.name), display: String(o.name ?? o.id), category: cat };
    }
    if (typeof o.accountId === 'string') {
      return { t: 'user', v: o.accountId, display: String(o.displayName ?? o.accountId) };
    }
    if (o.value !== undefined && typeof o.value !== 'object') return canonicalize(o.value, fieldId);
    if (typeof o.name === 'string') return stringValue(o.name);
    if (typeof o.key === 'string') return stringValue(o.key);
    // Rich text (Atlassian Document Format), e.g. Description: compare and show the words, not the JSON.
    if (o.type === 'doc') return textValue(adfText(o));
  }
  return stringValue(JSON.stringify(raw));
}

/** Plain text of an Atlassian Document Format node tree. */
export function adfText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const n = node as { type?: string; text?: string; content?: unknown[]; attrs?: Record<string, unknown> };
  if (n.type === 'text') return n.text ?? '';
  if (n.type === 'mention') return String(n.attrs?.text ?? '');
  if (n.type === 'hardBreak') return ' ';
  const inner = (n.content ?? []).map(adfText).join('');
  return ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow'].includes(n.type ?? '') ? `${inner} ` : inner;
}

const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Long text: compared in full (whitespace-normalised), shown as a short excerpt. */
export function textValue(text: string): CanonicalValue {
  const v = text.replace(/\s+/g, ' ').trim();
  if (!v) return missing('empty');
  const display = v.length > 70 ? `“${v.slice(0, 67)}…” (${wordCount(v)} words)` : v;
  return { t: 'string', v, display };
}

/** "Text edited" summary for long strings: word counts plus the first changed passage. */
function describeTextChange(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const start = Math.max(0, b.lastIndexOf(' ', Math.max(0, i - 15)) + 1);
  const snippet = b.slice(start, start + 60).trim();
  const where = b.length > a.length && b.startsWith(a) ? 'added at the end' : i === 0 ? 'changed from the start' : 'changed';
  return `Text edited (${wordCount(a)} → ${wordCount(b)} words) — ${where}${snippet ? `: “${snippet}${b.length > start + 60 ? '…' : ''}”` : ''}`;
}

/** Parse a user-entered operand into a canonical value of the same type as `like`. */
export function coerceOperand(operand: number | string | null | undefined, like: CanonicalValue): CanonicalValue {
  if (operand === null || operand === undefined || operand === '') return missing('no operand');
  if (like.t === 'date') return typeof operand === 'string' && ISO_DATE.test(operand) ? dateValue(operand) : missing('bad date');
  if (like.t === 'number') {
    const n = typeof operand === 'number' ? operand : Number(operand);
    return Number.isNaN(n) ? missing('bad number') : numberValue(n);
  }
  if (like.t === 'status') {
    // "any done" matches every status in Jira's Done category (Done, Closed, Resolved, Shipped…)
    if (/^(@done|any done( status)?)$/i.test(String(operand).trim())) return { t: 'status', v: '@done', display: 'any Done status' };
    return { t: 'status', v: String(operand), display: String(operand) };
  }
  return canonicalize(operand);
}

/** Equality of canonical values (status compared by id OR name to survive either input). */
export function sameValue(a: CanonicalValue, b: CanonicalValue): boolean {
  if (a.t === 'missing' || b.t === 'missing') return a.t === b.t;
  if (a.t === 'status' || b.t === 'status') {
    if (a.v === '@done' || b.v === '@done') {
      const other = a.v === '@done' ? b : a;
      return other.v === '@done' || (other.t === 'status' && other.category === 'done');
    }
    const norm = (x: CanonicalValue) => [String(x.v).toLowerCase(), x.display.toLowerCase()];
    const [av, ad] = norm(a);
    const [bv, bd] = norm(b);
    return av === bv || ad === bd || av === bd || ad === bv;
  }
  if (a.t === 'list' && b.t === 'list') return a.v.join('\u0000') === b.v.join('\u0000');
  if (a.t === 'list' || b.t === 'list') return false;
  return a.t === b.t && a.v === b.v;
}

/** Signed distance b - a in natural units (days for dates), or null if incomparable. */
export function delta(a: CanonicalValue, b: CanonicalValue): number | null {
  if (a.t === 'date' && b.t === 'date') return dateToDays(b.v) - dateToDays(a.v);
  if (a.t === 'number' && b.t === 'number') return b.v - a.v;
  return null;
}

export function compare(actual: CanonicalValue, op: Op, operand: CanonicalValue): boolean | null {
  if (actual.t === 'missing') return null;
  if (op === 'contains' || op === 'not_contains') {
    const hay = actual.t === 'list' ? actual.v.map((s) => s.toLowerCase()) : [actual.display.toLowerCase()];
    const needle = operand.display.toLowerCase();
    const has = hay.some((h) => h === needle || (actual.t !== 'list' && h.includes(needle)));
    return op === 'contains' ? has : !has;
  }
  if (op === 'eq') return sameValue(actual, operand);
  if (op === 'neq') return !sameValue(actual, operand);
  const d = delta(operand, actual); // actual - operand
  if (d === null) {
    if (actual.t === 'string' && operand.t === 'string') {
      const c = actual.v.localeCompare(operand.v);
      return op === 'lt' ? c < 0 : op === 'lte' ? c <= 0 : op === 'gt' ? c > 0 : c >= 0;
    }
    return null;
  }
  switch (op) {
    case 'lt': return d < 0;
    case 'lte': return d <= 0;
    case 'gt': return d > 0;
    case 'gte': return d >= 0;
    default: return null;
  }
}

export const OP_TEXT: Record<Op, string> = {
  eq: '=', neq: '≠', lt: '<', lte: '≤', gt: '>', gte: '≥', contains: 'contains', not_contains: 'does not contain',
};

export function describeDelta(from: CanonicalValue, to: CanonicalValue): string {
  if (from.t === 'string' && to.t === 'string' && (from.v.length > 70 || to.v.length > 70)) return describeTextChange(from.v, to.v);
  const d = delta(from, to);
  const arrow = `${from.display} → ${to.display}`;
  if (d === null) return arrow;
  const unit = from.t === 'date' ? (Math.abs(d) === 1 ? ' day' : ' days') : '';
  return `${arrow} (${d > 0 ? '+' : ''}${formatNumber(d)}${unit})`;
}

/** Stable JSON for hashing / storage. */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
}

/** Small, dependency-free 53-bit hash (cyrb53) — used as a display fingerprint of evidence. */
export function fingerprint(v: unknown): string {
  const str = stableStringify(v);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}
