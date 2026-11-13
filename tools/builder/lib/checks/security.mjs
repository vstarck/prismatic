// Security checks: secret scan of the component source and of the shipped bundle.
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

function toFindings(prefix, hits) {
  return hits.map((h) => ({
    stage: 'security',
    rule: `${prefix}:${h.rule}`,
    message: `${h.level} found by rule ${h.rule}`,
    file: h.file,
    line: h.line,
    ...(h.where ? { item: h.where } : {}),
  }));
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
  if (r.error || r.status !== 0) {
    out.push({ stage: 'security', rule: 'source:scan-failed', message: 'could not list the component source files with git' });
  } else {
    for (const rel of String(r.stdout).split('\0').filter(Boolean)) {
      const p = join(config.source, rel);
      if (!existsSync(p)) continue;
      const buf = readFileSync(p);
      if (isBinary(buf)) continue;
      out.push(...toFindings('source', scanText(rel, buf.toString('utf8'), allow)));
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
      if (isBinary(buf)) continue;
      out.push(...toFindings('dist', scanText(rel, buf.toString('utf8'), allow)));
    }
  }
  return out;
}
