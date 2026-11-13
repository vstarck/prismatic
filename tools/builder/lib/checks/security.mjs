// Security checks: secret scan of the component source and of the shipped bundle.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { scanText } from '../../../secrets/secrets.mjs';

const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile()) out.push(p);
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
 * @param {{ config: import('../types.mjs').BuilderConfig, ship: object, shipDist: string, deps: import('../types.mjs').Deps }} args
 * @returns {import('../types.mjs').Finding[]}
 */
export function checkSecurity({ config, ship, shipDist, deps }) {
  const out = [];
  const allowPath = join(config.dir, 'allow.json');
  const allow = existsSync(allowPath) ? JSON.parse(readFileSync(allowPath, 'utf8')) : {};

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
  const add = (p) => p && icons.add(p.replace(/^\.\//, ''));
  add(ship?.display?.iconPath);
  for (const c of ship?.connections ?? []) {
    add(c.iconPath);
    add(c.avatarIconPath);
  }
  if (existsSync(shipDist)) {
    for (const p of walk(shipDist).sort()) {
      const rel = relative(shipDist, p).split('\\').join('/');
      if (!icons.has(rel)) out.push({ stage: 'security', rule: 'dist-extra-file', message: 'file in the shipped bundle is not index.js or a declared icon', file: rel });
      const buf = readFileSync(p);
      if (isBinary(buf)) continue;
      out.push(...toFindings('dist', scanText(rel, buf.toString('utf8'), allow)));
    }
  }
  return out;
}
