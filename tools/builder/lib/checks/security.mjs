// Security checks: secret scan of the component source and of the shipped bundle.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { BuilderError } from '../errors.mjs';
import { distRelative } from './paths.mjs';
import { scanText } from '../../../secrets/secrets.mjs';

const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push({ path: p, regular: e.isFile() });
  }
  return out;
}

/**
 * Scanner hits to findings. Each gets a stable item `<file>#<rule>#<8 hex>`: a short sha256 of the rule, the whole
 * line holding the hit (so the matched text), its length and its occurrence among identical hits, never the value
 * itself. Line numbers are left out of the hash so the item survives edits elsewhere in the file.
 */
function toFindings(prefix, hits, text) {
  const lines = text.split('\n');
  const seen = new Map();
  return hits.map((h) => {
    const basis = [h.rule, (lines[h.line - 1] ?? '').replace(/\r$/, ''), h.length, h.where ?? ''].join('\0');
    const n = seen.get(basis) ?? 0;
    seen.set(basis, n + 1);
    const hash = createHash('sha256').update(`${basis}\0${n}`).digest('hex').slice(0, 8);
    return {
      stage: 'security',
      rule: `${prefix}:${h.rule}`,
      message: `${h.level} found by rule ${h.rule}`,
      file: h.file,
      line: h.line,
      item: `${h.file}#${h.rule}#${hash}`,
    };
  });
}

/**
 * The scanner allow list (components/<key>/allow.json, tools/secrets/allow.json format); {} if absent.
 * @param {import('../types.mjs').BuilderConfig} config
 * @returns {object}
 */
export function loadScannerAllow(config) {
  const allowPath = join(config.dir, 'allow.json');
  if (!existsSync(allowPath)) return {};
  let allow;
  try {
    allow = JSON.parse(readFileSync(allowPath, 'utf8'));
  } catch {
    throw new BuilderError(`${allowPath} is not valid JSON`, 2);
  }
  if (!allow || typeof allow !== 'object' || Array.isArray(allow)) throw new BuilderError(`${allowPath} must be a JSON object`, 2);
  return allow;
}

/**
 * @param {{ config: import('../types.mjs').BuilderConfig, ship: object, shipDist: string, deps: import('../types.mjs').Deps, allow?: object }} args
 * @returns {import('../types.mjs').Finding[]}
 */
export function checkSecurity({ config, ship, shipDist, deps, allow: preloaded }) {
  const out = [];
  const allow = preloaded ?? loadScannerAllow(config);

  const r = deps.spawn('git', ['-C', config.source, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '.'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const listed = r.error || r.status !== 0 ? null : String(r.stdout).split('\0').filter(Boolean);
  if (!listed) {
    out.push({ stage: 'security', rule: 'source:scan-failed', message: 'could not list the component source files with git' });
  } else if (!listed.includes('package.json')) {
    // An ignored or foreign folder lists nothing: never report a scan of zero files as clean.
    out.push({ stage: 'security', rule: 'source:scan-failed', message: 'git does not list the component package.json; the source folder was not scanned' });
  } else {
    for (const rel of listed) {
      const p = join(config.source, rel);
      if (!existsSync(p)) continue;
      const buf = readFileSync(p);
      if (isBinary(buf)) continue;
      const text = buf.toString('utf8');
      out.push(...toFindings('source', scanText(rel, text, allow), text));
    }
  }

  const icons = new Set(['index.js']);
  const add = (p) => {
    const rel = distRelative(p);
    if (rel) icons.add(rel);
  };
  add(ship?.display?.iconPath);
  for (const c of ship?.connections ?? []) {
    add(c.iconPath);
    add(c.avatarIconPath);
  }
  if (existsSync(shipDist)) {
    for (const { path: p, regular } of walk(shipDist).sort((a, b) => (a.path < b.path ? -1 : 1))) {
      const rel = relative(shipDist, p).split('\\').join('/');
      if (!regular) {
        out.push({ stage: 'security', rule: 'dist-extra-file', message: 'non-regular file (symlink or special) in the shipped bundle', file: rel });
        continue;
      }
      if (!icons.has(rel)) out.push({ stage: 'security', rule: 'dist-extra-file', message: 'file in the shipped bundle is not index.js or a declared icon', file: rel });
      const buf = readFileSync(p);
      // Only declared icons may be skipped as binary; index.js (and anything else) is always scanned.
      if (rel !== 'index.js' && icons.has(rel) && isBinary(buf)) continue;
      const text = buf.toString('utf8');
      out.push(...toFindings('dist', scanText(rel, text, allow), text));
    }
  }
  return out;
}
