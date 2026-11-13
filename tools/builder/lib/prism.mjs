// The pinned Prismatic CLI, run through npx. Flags verified against `prism <cmd> --help` and the CLI source (10.6.0):
//   components:list      --profile, --search (server-side substring on key/label), --extended (adds the `key`
//                        column), --output json (rows keyed by column: key, public, versionNumber, customerId, …).
//                        It has no signature column.
//   components:signature --profile; run in the package folder, prints the live signature only if it equals the
//                        local package's (else an empty line).
//   components:publish   --profile, --comment, --commitHash (camelCase), --skip-on-signature-match,
//                        --no-confirm (the default prompts); there is no --yes. Never --include-source.
import { maskPii } from '../../core/secrets.mjs';
import { BuilderError } from './errors.mjs';

export const PRISM = '@prismatic-io/prism@10.6.0';

/**
 * @param {string[]} args @param {{ cwd: string }} opts @param {import('./types.mjs').Deps} deps
 * @returns {{ ok: boolean, stdout: string, stderr: string }} stderr is masked (secrets and emails)
 */
export function prism(args, { cwd }, deps) {
  if (args.includes('--include-source')) throw new BuilderError('refusing to pass --include-source to prism');
  const r = deps.spawn('npx', ['-y', PRISM, ...args], { cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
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
  const r = prism(['components:list', '--profile', profile, '--search', config.key, '--extended', '--output', 'json'], { cwd: cwd ?? config.dir }, deps);
  if (!r.ok) throw new BuilderError(`prism components:list failed for org ${org}: ${brief(r.stderr)}`);
  let rows;
  try {
    rows = JSON.parse(r.stdout);
  } catch {
    throw new BuilderError(`prism components:list for org ${org} did not return JSON`);
  }
  if (!Array.isArray(rows)) throw new BuilderError(`prism components:list for org ${org} did not return a list`);
  const versions = rows
    .filter((x) => x && x.key === config.key && x.public !== true && String(x.public) !== 'true' && !x.customerId)
    .map((x) => Number(x.versionNumber))
    .filter(Number.isInteger);
  if (!versions.length) return null;
  let signature = '';
  if (cwd) {
    const s = prism(['components:signature', '--profile', profile], { cwd }, deps);
    if (s.ok) signature = s.stdout.trim();
  }
  return { version: Math.max(...versions), signature };
}
