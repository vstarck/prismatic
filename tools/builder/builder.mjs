#!/usr/bin/env node
// builder: check and publish Prismatic custom components. See tools/builder/DESIGN.md.

import { fileURLToPath } from 'node:url';
import { BuilderError } from './lib/errors.mjs';
import { loadConfig } from './lib/config.mjs';

const HELP = `builder: check and publish a Prismatic custom component

Usage: node tools/builder/builder.mjs <command> <key> [--org N] [--confirm N] [--allow-breaking] [--json]

Commands:
  check <key>      Build the component and run the checks
  surface <key>    Show the component's public surface
  status <key>     Compare the component with what is published
  publish <key>    Publish to an org (needs --org N and --confirm N, equal)

Options:
  --org N            Target org (a name from components/<key>/builder.json)
  --confirm N        Must equal --org; the only way to publish
  --allow-breaking   Publish even if the surface has breaking changes
  --json             Machine-readable output

Exit codes: 0 ok, 1 checks failed, 2 usage or internal error`;

const COMMANDS = new Set(['check', 'surface', 'status', 'publish']);
const FLAGS = new Set(['--allow-breaking', '--json']);
const VALUED = new Set(['--org', '--confirm']);
const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url));

const fail = (text) => ({ text: `builder: ${text}`, code: 2, stream: 'stderr' });

/**
 * @param {string[]} argv
 * @param {Partial<import('./lib/types.mjs').Deps> & { repoRoot?: string }} [deps]
 * @returns {Promise<{ text: string, code: 0|1|2, stream?: 'stderr' }>}
 */
export async function run(argv, deps = {}) {
  if (argv.includes('-h') || argv.includes('--help')) return { text: HELP, code: 0 };
  const [command, ...rest] = argv;
  if (!command) return fail('missing command. Run with --help.');
  if (!COMMANDS.has(command)) return fail(`unknown command ${JSON.stringify(command.slice(0, 40))}. Run with --help.`);
  const opts = {};
  let key;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (VALUED.has(a)) {
      const v = rest[++i];
      if (!v || v.startsWith('--')) return fail(`${a} needs a value`);
      opts[a.slice(2)] = v;
    } else if (FLAGS.has(a)) opts[a.slice(2)] = true;
    else if (a.startsWith('-')) return fail(`unknown option ${JSON.stringify(a.slice(0, 40))}. Run with --help.`);
    else if (key === undefined) key = a;
    else return fail('too many arguments. Run with --help.');
  }
  if (key === undefined) return fail(`${command} needs a <key>. Run with --help.`);
  try {
    loadConfig(deps.repoRoot ?? DEFAULT_ROOT, key);
  } catch (e) {
    if (e instanceof BuilderError) return { text: `builder: ${e.message}`, code: e.code, stream: 'stderr' };
    throw e;
  }
  return { text: 'not implemented', code: 2, stream: 'stderr' };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    const { text, code, stream } = await run(process.argv.slice(2));
    (stream === 'stderr' ? process.stderr : process.stdout).write(`${text}\n`);
    process.exitCode = code;
  } catch (e) {
    process.stderr.write(`builder: ${e.message}\n`);
    process.exitCode = 2;
  }
}
