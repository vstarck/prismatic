#!/usr/bin/env node
// secrets: scan the repo for credentials and personal data before they reach git.
// See tools/secrets/README.md. Read-only.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPii, findSecrets } from '../core/secrets.mjs';
import { parseModel } from '../core/model.mjs';
import { check } from '../core/check.mjs';
import { stripControl } from '../core/render.mjs';

const HELP = `secrets: find credentials and personal data in the repo (values are never printed)

Usage: node tools/secrets/secrets.mjs [scan] [--staged | --history] [--json] [--repo DIR]

  (default)   Tracked and untracked (not ignored) files in the working tree
  --staged    Only what is staged for commit (used by the pre-commit hook)
  --history   Every file version in every commit (run before the first push)
  --json      Machine-readable output

Rules: private keys, cloud/API tokens, JWTs, auth headers, credentials in URLs, Prismatic
webhook trigger URLs, quoted password/token/key assignments, credential-looking connection
inputs in exports. Personal data: email addresses outside reserved domains (example.com,
*.test, ...), phone numbers (not fictional 555-01xx), IBANs (valid checksum).

False positive? Put "secret-scan: allow" on that line, or list the email, domain or path in
tools/secrets/allow.json. Don't bypass the hook with --no-verify for real findings.

Exit codes: 0 clean, 1 findings, 2 usage or git error`;

const DEFAULT_REPO = fileURLToPath(new URL('../..', import.meta.url));

function git(repo, args, opts = {}) {
  return execFileSync('git', ['-C', repo, ...args], { maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

function loadAllow(repo) {
  const p = join(repo, 'tools', 'secrets', 'allow.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
}

const pathAllowed = (allow, path) => (allow.paths ?? []).some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p));

/**
 * Scan one file's content. Exports also get the export-aware rules from `iview check`
 * (credential-looking connection inputs that match no known format).
 * @returns {{ file: string, line: number, rule: string, length: number, level: 'secret'|'pii' }[]}
 */
export function scanText(file, text, allow = {}) {
  const out = [];
  for (const h of findSecrets(text)) out.push({ file, line: h.line, rule: h.rule, length: h.length, level: 'secret' });
  for (const h of findPii(text, allow)) out.push({ file, line: h.line, rule: h.rule, length: h.length, level: 'pii' });
  if (/\.ya?ml$/i.test(file) && !/\.review\.ya?ml$/i.test(file) && /^(flows|requiredConfigVars):/m.test(text)) {
    let model = null;
    try {
      model = parseModel(text, file);
    } catch {
      /* not parseable: the text rules above still ran */
    }
    if (model) {
      for (const i of check(model, { allow }).issues) {
        if (i.code !== 'possible-secret' || !/credential-field|high-entropy/.test(i.message)) continue;
        out.push({ file, line: i.lines?.[0] ?? 1, rule: /credential-field/.test(i.message) ? 'credential-field' : 'high-entropy', length: 0, level: 'secret', where: i.where });
      }
    }
  }
  return out;
}

function workingTreeFiles(repo) {
  return git(repo, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((path) => ({ path, read: () => (existsSync(join(repo, path)) ? readFileSync(join(repo, path)) : null) }));
}

function stagedFiles(repo) {
  return git(repo, ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((path) => ({ path, read: () => git(repo, ['show', `:${path}`]) }));
}

function historyFiles(repo) {
  const objects = git(repo, ['rev-list', '--all', '--objects']).toString('utf8').split('\n').filter(Boolean);
  const paths = new Map();
  for (const line of objects) {
    const [sha, ...rest] = line.split(' ');
    if (rest.length && !paths.has(sha)) paths.set(sha, rest.join(' '));
  }
  if (!paths.size) return [];
  const types = git(repo, ['cat-file', '--batch-check'], { input: [...paths.keys()].join('\n') + '\n', stdio: ['pipe', 'pipe', 'pipe'] })
    .toString('utf8')
    .split('\n');
  const blobs = types.map((l) => l.split(' ')).filter(([, type]) => type === 'blob').map(([sha]) => sha);
  return blobs.map((sha) => ({ path: paths.get(sha), sha, read: () => git(repo, ['cat-file', 'blob', sha]) }));
}

export function scan({ repo = DEFAULT_REPO, mode = 'tree' } = {}) {
  const allow = loadAllow(repo);
  const files = mode === 'staged' ? stagedFiles(repo) : mode === 'history' ? historyFiles(repo) : workingTreeFiles(repo);
  const findings = [];
  let scanned = 0;
  for (const f of files) {
    if (pathAllowed(allow, f.path)) continue;
    const buf = f.read();
    if (!buf || isBinary(buf)) continue;
    scanned++;
    for (const hit of scanText(f.path, buf.toString('utf8'), allow)) findings.push(f.sha ? { ...hit, blob: f.sha.slice(0, 10) } : hit);
  }
  return { mode, scanned, findings };
}

const PII_LABEL = { email: 'email address', phone: 'phone number', iban: 'IBAN' };

function render(res) {
  if (!res.findings.length) return `secrets: ${res.scanned} file(s) scanned (${res.mode}), nothing found`;
  const out = [`secrets: ${res.findings.length} finding(s) in ${res.scanned} file(s) scanned (${res.mode})`];
  for (const f of res.findings) {
    const loc = f.blob ? `${f.path ?? f.file} (blob ${f.blob})` : f.file;
    const what = f.level === 'pii' ? `${PII_LABEL[f.rule] ?? f.rule} (personal data)` : `possible credential: ${f.rule}${f.length ? `, ${f.length} chars` : ''}`;
    out.push(`  ${loc}:${f.line}  ${what}${f.where ? `  [${f.where}]` : ''}`);
  }
  if (res.mode === 'history') out.push('Find the commits with: git log --all --find-object=<blob>. Rewrite them before pushing, and rotate any real credential.');
  else out.push('Replace values with placeholders (rotate real credentials). False positive: add "secret-scan: allow" to the line or tools/secrets/allow.json.');
  return out.join('\n');
}

export function run(argv) {
  const args = argv.filter((a) => a !== 'scan');
  if (args.includes('-h') || args.includes('--help')) return { text: HELP, code: 0 };
  const known = new Set(['--staged', '--history', '--json', '--repo']);
  const repoIdx = args.indexOf('--repo');
  const repo = repoIdx === -1 ? DEFAULT_REPO : args[repoIdx + 1];
  const unknown = args.filter((a, i) => !known.has(a) && !(repoIdx !== -1 && i === repoIdx + 1));
  if (unknown.length || (repoIdx !== -1 && !repo)) return { text: `secrets: unknown argument ${unknown[0] ?? '--repo'}. Run with --help.`, code: 2, stream: 'stderr' };
  if (args.includes('--staged') && args.includes('--history')) return { text: 'secrets: use either --staged or --history', code: 2, stream: 'stderr' };
  const mode = args.includes('--staged') ? 'staged' : args.includes('--history') ? 'history' : 'tree';
  const res = scan({ repo, mode });
  for (const f of res.findings) {
    if (f.file) f.file = stripControl(f.file);
    if (f.path) f.path = stripControl(f.path);
  }
  return { text: args.includes('--json') ? JSON.stringify(res, null, 2) : render(res), code: res.findings.length ? 1 : 0 };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    const { text, code, stream } = run(process.argv.slice(2));
    (stream === 'stderr' ? process.stderr : process.stdout).write(`${text}\n`);
    process.exitCode = code;
  } catch (e) {
    process.stderr.write(`secrets: ${e.stderr?.toString().trim() || e.message}\n`);
    process.exitCode = 2;
  }
}
