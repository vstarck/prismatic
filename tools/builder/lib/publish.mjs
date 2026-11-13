// `publish` (the only command that writes to Prismatic) and `status` (read-only comparison with the org).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCheck as defaultRunCheck } from './pipeline.mjs';
import { renderReport } from './report.mjs';
import { diffSurface, readRecord } from './surface.mjs';
import { stagingDir } from './stages/build.mjs';
import { brief, liveVersion, prism } from './prism.mjs';

const refuse = (code, text) => ({ code, text: `publish refused: ${text}` });
const short = (sha) => sha.slice(0, 7);

/** @returns {{ ok: boolean, out: string }} */
function git(deps, dir, args) {
  const r = deps.spawn('git', ['-C', dir, ...args], { encoding: 'utf8' });
  return { ok: !r.error && r.status === 0, out: (r.stdout ?? '').trim() };
}

/**
 * Order: org exists, confirm equals org, component folder clean, components/<key>/ clean, checks pass, no breaking
 * surface change (unless allowed), prism publish, live version, record. Any refusal happens before prism runs.
 * @param {import('./types.mjs').BuilderConfig} config
 * @param {{ org: string, confirm?: string, allowBreaking?: boolean }} opts
 * @param {import('./types.mjs').Deps & { runCheck?: Function, now?: () => string }} deps
 * @param {string} repoRoot
 * @returns {{ code: 0|1|2, text: string, record?: object }}
 */
export function publish(config, { org, confirm, allowBreaking = false }, deps, repoRoot) {
  if (typeof org !== 'string' || !Object.hasOwn(config.orgs, org)) {
    return refuse(2, `unknown org ${JSON.stringify(String(org ?? '').slice(0, 40))} (not in components/${config.key}/builder.json)`);
  }
  if (confirm !== org) return refuse(2, `--confirm must equal --org (${org})`);

  const src = git(deps, config.source, ['status', '--porcelain', '--', '.']);
  if (!src.ok) return refuse(2, 'the component folder is not in a git repository (a publish needs a commit there)');
  if (src.out) return refuse(1, 'uncommitted changes in the component folder; commit them first');
  const ourPath = `components/${config.key}`;
  const ours = git(deps, repoRoot, ['status', '--porcelain', '--', ourPath]);
  if (!ours.ok) return refuse(2, 'could not read git status of this repository');
  if (ours.out) return refuse(1, `uncommitted changes in ${ourPath}/; commit them first`);

  const res = (deps.runCheck ?? defaultRunCheck)(config, deps, repoRoot);
  if (!res.ok) return refuse(1, `checks failed\n${renderReport(res, { json: false })}`);

  const diff = diffSurface(readRecord(config, org)?.surface ?? null, res.surface);
  if (diff.breaking.length && !allowBreaking) {
    return refuse(1, `breaking surface changes against published/${org}.json (use --allow-breaking):\n${diff.breaking.map((id) => `! ${id}`).join('\n')}`);
  }

  const componentHead = git(deps, config.source, ['rev-parse', 'HEAD']);
  const repoHead = git(deps, repoRoot, ['rev-parse', 'HEAD']);
  if (!componentHead.ok || !componentHead.out) return refuse(2, 'the component repository has no commit');
  if (!repoHead.ok || !repoHead.out) return refuse(2, 'this repository has no commit');
  const warnings = [];
  const pushed = git(deps, config.source, ['branch', '-r', '--contains', 'HEAD']);
  if (!pushed.ok || !pushed.out) warnings.push(`warning: component commit ${short(componentHead.out)} is not on any remote branch (not pushed)`);

  const profile = config.orgs[org].profile;
  const cwd = join(stagingDir(repoRoot, config.key), 'ship');
  const comment = `component ${short(componentHead.out)}, builder repo ${short(repoHead.out)}`;
  const r = prism(['components:publish', '--profile', profile, '--comment', comment, '--commitHash', componentHead.out, '--skip-on-signature-match', '--no-confirm'], { cwd }, deps);
  if (!r.ok) return { code: 2, text: [...warnings, `publish failed: prism components:publish exited with an error: ${brief(r.stderr)}`, 'no record written'].join('\n') };

  let live;
  try {
    live = liveVersion(config, org, deps, { cwd });
  } catch (e) {
    return { code: 2, text: [...warnings, `published, but reading the live version failed: ${e.message}`, `no record written; run: builder status ${config.key}`].join('\n') };
  }
  if (!live) return { code: 2, text: [...warnings, `published, but ${config.key} is not listed in org ${org}`, `no record written; run: builder status ${config.key}`].join('\n') };
  if (!live.signature) warnings.push('warning: the live signature does not match the staged package yet (still processing?)');

  const record = {
    version: live.version,
    signature: live.signature,
    date: deps.now ? deps.now() : new Date().toISOString(),
    componentCommit: componentHead.out,
    repoCommit: repoHead.out,
    surface: res.surface,
  };
  mkdirSync(join(config.dir, 'published'), { recursive: true });
  writeFileSync(join(config.dir, 'published', `${org}.json`), `${JSON.stringify(record, null, 2)}\n`);
  return { code: 0, text: [...warnings, `published ${config.key} v${live.version} to ${org}; record: ${ourPath}/published/${org}.json (commit it)`].join('\n'), record };
}

/**
 * Per org: the record (version, component commit, date) and the live version. Mismatch: they differ, or one is missing.
 * @param {import('./types.mjs').BuilderConfig} config
 * @param {import('./types.mjs').Deps} deps
 * @returns {{ code: 0|1|2, text: string, orgs: object[] }}
 */
export function status(config, deps) {
  const orgs = [];
  let code = 0;
  for (const org of Object.keys(config.orgs).sort()) {
    const rec = readRecord(config, org);
    const record = rec ? { version: rec.version, componentCommit: rec.componentCommit ?? null, date: rec.date ?? null, signature: rec.signature ?? null } : null;
    let live = null;
    let error;
    try {
      const l = liveVersion(config, org, deps);
      live = l ? { version: l.version } : null;
    } catch (e) {
      error = e.message;
    }
    const mismatch = error === undefined && (record?.version ?? null) !== (live?.version ?? null);
    if (error !== undefined) code = 2;
    else if (mismatch && code === 0) code = 1;
    orgs.push({ org, record, live, mismatch, ...(error !== undefined ? { error } : {}) });
  }
  const lines = orgs.map((o) => {
    const rec = o.record ? `record v${o.record.version} ${o.record.componentCommit ? short(o.record.componentCommit) : '-'} ${o.record.date ?? '-'}` : 'record none';
    const live = o.error !== undefined ? `live unavailable (${o.error})` : o.live ? `live v${o.live.version}` : 'live none';
    return `${o.org}: ${rec}; ${live}${o.mismatch ? '  MISMATCH' : ''}`;
  });
  return { code, text: lines.length ? lines.join('\n') : `no orgs in components/${config.key}/builder.json`, orgs };
}
