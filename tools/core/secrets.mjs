// Secret and personal-data detection, shared by `iview check`, the Flow Viewer, the cards
// generator and the repo scanner (tools/secrets). Browser-safe: no node: imports.
//
// Findings never carry the matched value, only where it is and how long it is, so tools can
// report a leak without repeating it into terminals, logs or agent context.

/** Well-known credential formats. `group` (optional) is the capture holding the secret part. */
export const RULES = [
  // The whole PEM block (header to footer), so masking hides the key body too.
  // Header plus a key body (also JSON-escaped, with literal \n), so prose that only names the
  // header isn't flagged.
  { id: 'private-key', re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----(?:\s|\\[rn])+[A-Za-z0-9+/=\s\\]{40,}?(?:-----END [A-Z0-9 ]*-----|$)/ },
  { id: 'aws-access-key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/ },
  { id: 'slack-token', re: /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/ },
  { id: 'sendgrid-key', re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/ },
  { id: 'stripe-key', re: /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/ },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}/ },
  { id: 'jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  // Real tokens mix letters and digits; this skips prose like "Basic Username/Password".
  { id: 'auth-header', re: /\b(?:Bearer|Basic|Token)\s+([A-Za-z0-9._~+/-]{16,}=*)/, group: 1, valid: (v) => /\d/.test(v) && /[A-Za-z]/.test(v) },
  { id: 'url-credentials', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@'"`]+:([^\s/@'"`]+)@/i, group: 1 },
  // Prismatic trigger URLs need no other auth: anyone with the URL can run the flow.
  { id: 'webhook-url', re: /\bhooks\.(?:[a-z0-9-]+\.)*prismatic\.io\/trigger\/([A-Za-z0-9+=_-]{16,})/i, group: 1 },
  // `apiKey = "…"`, `"client_secret": "…"`, `password: '…'` with a quoted literal value.
  {
    id: 'assigned-secret',
    re: /\b[\w-]*(?:api[_-]?key|secret|passw(?:or)?d|token|private[_-]?key|access[_-]?key)[\w-]*["']?\s*[:=]\s*(["'`])([^"'`\s]{12,})\1/i,
    group: 2,
    // Skip URLs and identifier-like values (`TOKEN_HEADER = 'x-viewer-token'`): require a digit,
    // mixed case, or length >= 24.
    valid: (v) => !v.includes('://') && (/\d/.test(v) || (/[a-z]/.test(v) && /[A-Z]/.test(v)) || v.length >= 24),
  },
];

/** Marker that silences the scanner for one line (documented false positives). */
export const ALLOW_MARKER = 'secret-scan: allow';

/** Placeholders and documentation examples: never reported. */
export function isPlaceholder(value) {
  const s = String(value).trim();
  if (!s) return true;
  // YOUR_CLIENT_ID, PRISMATIC_API_KEY, TOKEN. Not AKIA... style keys: those are upper-case too, but
  // have no underscore and contain digits.
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(s) || /^[A-Z]+$/.test(s)) return true;
  if (/^<.*>$/.test(s) || /^\{\{.*\}\}$/.test(s) || /^\$\{.*\}$/.test(s)) return true;
  if (/^(?:pass(?:word|wd)?|secret|token|api[_-]?key|key|user(?:name)?)$/i.test(s)) return true; // `user:password@host`
  return /example|placeholder|changeme|dummy|redacted|your[_-]|x{5,}|\*{3,}|\.{3}|<[^>]*>|\{\{|\$\{/i.test(s);
}

/** Names of fields that hold credentials. */
export const SECRET_NAME = /pass(?:word|wd)?\b|secret|token|api[_-]?key|private[_-]?key|credential/i;

const lineAt = (text, index) => {
  let n = 1;
  for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) n++;
  return n;
};

/**
 * Find known credential formats in free text.
 * @param {string} text
 * @returns {{ rule: string, line: number, length: number }[]}
 */
export function findSecrets(text) {
  if (typeof text !== 'string' || text.length < 12) return [];
  const out = [];
  const lines = text.split('\n');
  for (const { id, re, group, valid } of RULES) {
    const g = new RegExp(re.source, `${re.flags.replace(/[gd]/g, '')}gd`);
    for (const m of text.matchAll(g)) {
      const secret = group ? m[group] : m[0];
      if (!secret || isPlaceholder(secret) || (valid && !valid(secret))) continue;
      const line = lineAt(text, m.index);
      if (lines[line - 1]?.includes(ALLOW_MARKER)) continue;
      const [start, end] = m.indices[group ?? 0];
      out.push({ rule: id, line, length: secret.length, start, end });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Replace every credential-format match with `<masked, N chars>` (offsets only, never the value). */
export function maskSecrets(text) {
  const hits = findSecrets(text);
  if (!hits.length) return text;
  let out = '';
  let pos = 0;
  for (const h of hits) {
    if (h.start < pos) continue; // overlapping rules: first wins
    out += `${text.slice(pos, h.start)}<masked, ${h.length} chars>`;
    pos = h.end;
  }
  return out + text.slice(pos);
}

/**
 * Heuristic for a single credential value (e.g. a connection input): a known format, or a long,
 * mixed-character token that is not a placeholder, a URL or prose.
 */
export function looksLikeSecret(value) {
  if (typeof value !== 'string') return false;
  if (findSecrets(value).length) return true;
  const s = value.trim();
  if (isPlaceholder(s) || s.length < 16 || s.includes('://') || /\s/.test(s)) return false;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/].filter((r) => r.test(s)).length;
  return classes >= 2;
}

// Domains reserved for documentation and tests (RFC 2606 / RFC 6761).
const RESERVED_DOMAIN = /(^|\.)(example\.(com|org|net)|example|test|invalid|localhost)$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})\b/g;

/**
 * Find email addresses (personal data) outside reserved domains and the allow list.
 * @param {string} text
 * @param {{ emails?: string[], emailDomains?: string[] }} [allow]
 * @returns {{ rule: 'email', line: number, length: number }[]}
 */
export function findEmails(text, allow = {}) {
  if (typeof text !== 'string' || !text.includes('@')) return [];
  const emails = new Set((allow.emails ?? []).map((e) => e.toLowerCase()));
  const domains = (allow.emailDomains ?? []).map((d) => d.toLowerCase());
  const lines = text.split('\n');
  const out = [];
  for (const m of text.matchAll(EMAIL)) {
    const addr = m[0].toLowerCase();
    const domain = m[1].toLowerCase();
    if (RESERVED_DOMAIN.test(domain) || emails.has(addr) || domains.some((d) => domain === d || domain.endsWith(`.${d}`))) continue;
    // `user@1.2.3` style matches inside package specs / versions are not emails.
    if (/^\d/.test(domain.split('.').pop() ?? '')) continue;
    const line = lineAt(text, m.index);
    if (lines[line - 1]?.includes(ALLOW_MARKER)) continue;
    out.push({ rule: 'email', line, length: m[0].length, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

// International (`+CC …`, spaces/dots/dashes optional) or North American (`(NXX) NXX-XXXX`,
// `NXX.NXX.XXXX`). Not glued to other digits, words or `+`, so dates, ids, SKUs and `a+123…` don't match.
const PHONE = /(?<![\w+.-])(?:\+\d{1,3}(?:[ .-]?\(?\d{1,5}\)?){1,6}|(?:\(\d{3}\) ?|\d{3}([.-]))\d{3}(?:\1|[.-])\d{4})(?![\w-]|\.\d)/g;
const FICTIONAL_PHONE = /^1?(?:\d{3})?55501\d{2}$/; // NANP 555-0100…0199, reserved for fiction
const IBAN = /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?(?![A-Za-z0-9])/g;

function ibanChecksumOk(iban) {
  const s = iban.replace(/ /g, '');
  if (s.length < 15 || s.length > 34) return false;
  let rem = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) {
    for (const d of String(parseInt(c, 36))) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

function findPattern(text, re, rule, valid) {
  const lines = text.split('\n');
  const out = [];
  for (const m of text.matchAll(re)) {
    if (!valid(m[0])) continue;
    const line = lineAt(text, m.index);
    if (lines[line - 1]?.includes(ALLOW_MARKER)) continue;
    out.push({ rule, line, length: m[0].length, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/**
 * Find personal data: emails (see findEmails), phone numbers and IBANs (valid checksum only).
 * @returns {{ rule: 'email'|'phone'|'iban', line: number, length: number }[]} in text order
 */
export function findPii(text, allow = {}) {
  if (typeof text !== 'string') return [];
  const phones = findPattern(text, PHONE, 'phone', (m) => {
    const digits = m.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15 && !FICTIONAL_PHONE.test(digits);
  });
  const ibans = findPattern(text, IBAN, 'iban', ibanChecksumOk);
  return [...findEmails(text, allow), ...phones, ...ibans].sort((a, b) => a.start - b.start);
}

/** maskSecrets() plus email addresses replaced by `<email>` (for text copied into docs). */
export function maskPii(text, allow = {}) {
  const masked = maskSecrets(text);
  const hits = findEmails(masked, allow);
  let out = '';
  let pos = 0;
  for (const h of hits) {
    out += `${masked.slice(pos, h.start)}<email>`;
    pos = h.end;
  }
  return out + masked.slice(pos);
}

/**
 * Replace a value with a marker if it holds a credential or an email (for text copied into docs).
 * `heuristic: true` also applies the single-value heuristic; use it only for literal values in
 * credential-like fields, since step references such as `getInvoice.results.data` would match it.
 */
export function redact(text, { allow = {}, heuristic = false } = {}) {
  if (typeof text !== 'string') return text;
  if (findSecrets(text).length || findEmails(text, allow).length) return '<redacted>';
  if (heuristic && looksLikeSecret(text)) return '<redacted>';
  return text;
}
