#!/usr/bin/env node
// drift: does an integration's draft in Prismatic still match our last import? Run it before every replace-import:
// an edit made in the designer since then would be overwritten. See tools/drift/README.md.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { maskPii } from '../core/secrets.mjs';
import { brief, parseJson, prism } from '../builder/lib/prism.mjs';
import { compare } from './lib/compare.mjs';

const HELP = `drift: compare an integration's Prismatic draft with our baseline export

Usage:
  node tools/drift/drift.mjs --baseline <file> --integration <id> --profile <name> [options]
  node tools/drift/drift.mjs --baseline <file> --draft <file> [options]

Source of the draft (one):
  --integration <id>     Export the draft from Prismatic (read-only), with --profile <name>
  --draft <file>         A draft already exported (YAML)

Options:
  --baseline <file>      What the draft should be: our last imported export (e.g. integrations/rillet/rillet-export.yml)
  --ignore <path>        A plain path to leave out, repeatable (arrays as [i]). Always ignored:
                         configuration.instance.version (Prismatic moves it on its own; reported with both values)
  --write-draft <file>   Save the exported draft (only with --integration), drift or not
  --max <n>              List at most n differences (default 50)
  --json                 Machine-readable output

Values are never printed, only paths (they can hold config var defaults, code and connection inputs),
except for ignored paths.

Exit codes: 0 no drift, 1 drift (do not import), 2 usage or internal error

Example (before a Rillet release):
  node tools/drift/drift.mjs --baseline integrations/rillet/rillet-export.yml \\
    --integration <id> --profile dealhub-dev --write-draft /tmp/rillet-draft.yml`;

const DEFAULT_IGNORE = ['configuration.instance.version'];
const VALUED = new Set(['--baseline', '--integration', '--profile', '--draft', '--ignore', '--write-draft', '--max']);
const FLAGS = new Set(['--json']);
const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url));

class DriftError extends Error {}
const fail = (text) => ({ text: `drift: ${text}`, code: 2, stream: 'stderr' });

function parse(argv) {
  const opts = { ignore: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUED.has(a)) {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new DriftError(`${a} needs a value`);
      if (a === '--ignore') opts.ignore.push(v);
      else opts[a.slice(2)] = v;
    } else if (FLAGS.has(a)) opts[a.slice(2)] = true;
    else throw new DriftError(`unknown argument ${JSON.stringify(a.slice(0, 40))}. Run with --help.`);
  }
  if (!opts.baseline) throw new DriftError('--baseline is required. Run with --help.');
  if (!opts.draft === !opts.integration) throw new DriftError('give exactly one of --draft or --integration. Run with --help.');
  if (opts.integration && !opts.profile) throw new DriftError('--integration needs --profile');
  if (opts['write-draft'] && !opts.integration) throw new DriftError('--write-draft works only with --integration');
  if (opts.max !== undefined && !/^[1-9]\d*$/.test(opts.max)) throw new DriftError('--max must be a positive integer');
  return opts;
}

function readYaml(path, what) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new DriftError(`cannot read the ${what} ${JSON.stringify(path)}`);
  }
  return parseYaml(text, what);
}

function parseYaml(text, what) {
  try {
    const doc = YAML.parse(text);
    if (doc && typeof doc === 'object') return doc;
  } catch {}
  throw new DriftError(`the ${what} is not a YAML document`);
}

/** The draft's YAML text, exported read-only; prism answers `{ definition: "<yaml>" }` with --format json. */
function exportDraft(id, profile, deps, cwd) {
  const r = prism(['integrations', 'export', id, '--profile', profile, '--read-only'], { cwd }, deps);
  if (!r.ok) throw new DriftError(`prism integrations export failed: ${brief(r.stderr)}`);
  const definition = parseJson(r.stdout)?.definition;
  if (typeof definition !== 'string') throw new DriftError('prism integrations export did not return a definition');
  return definition;
}

const shortValue = (v) => maskPii(typeof v === 'string' ? v : JSON.stringify(v) ?? 'absent').slice(0, 80);
const MARK = { changed: '~', added: '+', removed: '-' };

/**
 * @param {string[]} argv
 * @param {{ spawn?: Function, repoRoot?: string }} [deps]
 * @returns {Promise<{ text: string, code: 0|1|2, stream?: 'stderr' }>}
 */
export async function run(argv, deps = {}) {
  if (argv.includes('-h') || argv.includes('--help')) return { text: HELP, code: 0 };
  try {
    const opts = parse(argv);
    const baseline = readYaml(opts.baseline, 'baseline');
    let draft;
    if (opts.draft) draft = readYaml(opts.draft, 'draft');
    else {
      const text = exportDraft(opts.integration, opts.profile, { spawn: deps.spawn ?? spawnSync }, deps.repoRoot ?? DEFAULT_ROOT);
      if (opts['write-draft']) writeFileSync(opts['write-draft'], text);
      draft = parseYaml(text, 'exported draft');
    }

    const { differences, ignored } = compare(baseline, draft, { ignore: [...DEFAULT_IGNORE, ...opts.ignore] });
    const max = Number(opts.max ?? 50);
    const listed = differences.slice(0, max);
    const truncated = differences.length - listed.length;
    const code = differences.length ? 1 : 0;

    if (opts.json) {
      const report = { drift: code === 1, differences: listed, truncated, ignored: ignored.map((x) => ({ path: x.path, baseline: shortValue(x.baseline), draft: shortValue(x.draft) })) };
      return { text: JSON.stringify(report, null, 2), code };
    }
    const lines = [code ? `drift: ${differences.length} difference(s) between the draft and ${opts.baseline}. Do not import.` : `drift: no drift (draft == ${opts.baseline})`];
    for (const d of listed) lines.push(`${MARK[d.kind]} ${d.path}`);
    if (truncated) lines.push(`… and ${truncated} more (--max)`);
    for (const x of ignored) lines.push(`ignored ${x.path}: ${shortValue(x.baseline)} → ${shortValue(x.draft)}`);
    return { text: lines.join('\n'), code };
  } catch (e) {
    if (e instanceof DriftError) return fail(e.message);
    throw e;
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const r = await run(process.argv.slice(2));
  (r.stream === 'stderr' ? process.stderr : process.stdout).write(`${r.text}\n`);
  process.exit(r.code);
}
