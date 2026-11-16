// The Prismatic CLI, pinned as an exact devDependency of this repo (package.json) and run on this Node.
// Flags verified against `prism <cmd> --help` and the CLI source (11.4.0, 2026-11-16):
//   every call     --no-agent: prism 11 detects AI tools (CLAUDECODE, CODEX, CURSOR_AGENT, …) and switches to an agent
//                  output that ignores --output (only --no-agent or PRISM_NO_AGENT=1 turn it off). --format json: one JSON shape in both modes.
//   components list       --profile, --search (server-side substring on key/label), --extended (adds `key`),
//                         --read-only. JSON: { items: [{ key, public, versionNumber, customerId, … }], pageInfo }.
//                         No signature column.
//   components signature  --profile, --read-only; run in the package folder. JSON: { signature } ('' unless the live
//                         package equals the local one).
//   components publish    --profile, --comment, --commit-hash, --skip-on-signature-match, --yes (no prompt). With
//                         --wait (default) JSON: { componentId, label, versionNumber, available }. Never --include-source.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { maskPii } from '../../core/secrets.mjs';
import { BuilderError } from './errors.mjs';

const prismPackage = createRequire(import.meta.url).resolve('@prismatic-io/prism/package.json');
/** Absolute path of the pinned CLI's entry script. */
export const PRISM_BIN = join(dirname(prismPackage), JSON.parse(readFileSync(prismPackage, 'utf8')).bin.prism);

/**
 * @param {string[]} args @param {{ cwd: string }} opts @param {import('./types.mjs').Deps} deps
 * @returns {{ ok: boolean, stdout: string, stderr: string }} stderr is masked (secrets and emails)
 */
export function prism(args, { cwd }, deps) {
  if (args.includes('--include-source')) throw new BuilderError('refusing to pass --include-source to prism');
  const r = deps.spawn(process.execPath, [PRISM_BIN, ...args, '--no-agent', '--format', 'json'], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { ok: !r.error && r.status === 0, stdout: r.stdout ?? '', stderr: maskPii(r.stderr ?? (r.error ? r.error.message : '')) };
}

/** Last non-empty stderr line, masked and shortened, for error messages. */
export const brief = (stderr) => stderr.split('\n').map((l) => l.trim()).filter(Boolean).slice(-3).join(' | ').slice(0, 400);

/**
 * Latest version of config.key in the org (a private, non-customer component), or null if none.
 * `signature` is the live signature when `cwd` (a package folder, e.g. the staged ship folder) is given and the live
 * package matches it; otherwise ''.
 * @param {import('./types.mjs').BuilderConfig} config @param {string} org
 * @param {import('./types.mjs').Deps} deps @param {{ cwd?: string }} [opts]
 * @returns {{ version: number, signature: string }|null}
 */
export function liveVersion(config, org, deps, { cwd } = {}) {
  if (!Object.hasOwn(config.orgs, org)) throw new BuilderError(`unknown org ${JSON.stringify(String(org).slice(0, 40))}`);
  const profile = config.orgs[org].profile;
  const r = prism(['components', 'list', '--profile', profile, '--search', config.key, '--extended', '--read-only'], { cwd: cwd ?? config.dir }, deps);
  if (!r.ok) throw new BuilderError(`prism components list failed for org ${org}: ${brief(r.stderr)}`);
  const out = parseJson(r.stdout);
  if (!out) throw new BuilderError(`prism components list for org ${org} did not return JSON`);
  const rows = out.items;
  if (!Array.isArray(rows)) throw new BuilderError(`prism components list for org ${org} did not return a list`);
  if (out.pageInfo?.hasNextPage) throw new BuilderError(`prism components list for org ${org} returned more than one page`);
  const versions = rows
    .filter((x) => x && x.key === config.key && x.public !== true && String(x.public) !== 'true' && !x.customerId)
    .map((x) => Number(x.versionNumber))
    .filter(Number.isInteger);
  if (!versions.length) return null;
  let signature = '';
  if (cwd) {
    const s = prism(['components', 'signature', '--profile', profile, '--read-only'], { cwd }, deps);
    if (s.ok) signature = String(parseJson(s.stdout)?.signature ?? '').trim();
  }
  return { version: Math.max(...versions), signature };
}

/** prism's JSON output as an object, or null when it isn't one. */
export function parseJson(stdout) {
  try {
    const value = JSON.parse(stdout);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}
