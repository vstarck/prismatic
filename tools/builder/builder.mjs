#!/usr/bin/env node
// builder: check and publish Prismatic custom components. See tools/builder/DESIGN.md.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BuilderError } from './lib/errors.mjs';
import { loadConfig } from './lib/config.mjs';
import { resolveComponentNode } from './lib/exec.mjs';
import { assertNodeVersion } from './lib/node.mjs';
import { buildStage } from './lib/stages/build.mjs';
import { loadDefinition } from './lib/definition.mjs';
import { runCheck } from './lib/pipeline.mjs';
import { renderReport } from './lib/report.mjs';
import { describeSurface, diffSurface, readRecord } from './lib/surface.mjs';
import { publish, status } from './lib/publish.mjs';

const HELP = `builder: check and publish a Prismatic custom component

Usage: node tools/builder/builder.mjs <command> <key> [options] [--json]

Commands:
  check <key>                  Build the component and run the checks
  surface <key> [--org N]      Show the shipped surface; with --org, its diff against published/<N>.json
  status <key> [--org N]       Per org (or only N): the record (version, commit, date, signature) and the live version
  publish <key> --org N --confirm N [--allow-breaking]
                               Publish to an org (--org and --confirm must be equal)

Options:
  --org N            An org from components/<key>/builder.json (surface, status, publish)
  --confirm N        Must equal --org; the only way to publish
  --allow-breaking   Publish even if the surface has breaking changes
  --json             Machine-readable output

Exit codes: 0 ok, 1 checks failed, 2 usage or internal error`;

const COMMANDS = new Set(['check', 'surface', 'status', 'publish']);
const FLAGS = new Set(['--allow-breaking', '--json']);
const VALUED = new Set(['--org', '--confirm']);
/** Options each command accepts (besides --json and --help). */
const APPLIES = { check: new Set(), surface: new Set(['org']), status: new Set(['org']), publish: new Set(['org', 'confirm', 'allow-breaking']) };
const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url));

const out = (json, obj, text, code = 0) => ({ text: json ? JSON.stringify(obj, null, 2) : text, code });

function surfaceLines(s) {
  const lines = [];
  for (const [field, label] of [['actions', 'action'], ['dataSources', 'dataSource'], ['triggers', 'trigger'], ['connections', 'connection']]) {
    for (const [k, it] of Object.entries(s[field])) {
      lines.push(`${label}:${k}`);
      for (const [ik, i] of Object.entries(it.inputs)) lines.push(`${label}:${k}.input:${ik} (${i.type}${i.required ? ', required' : ''})`);
    }
  }
  return lines;
}

function diffLines(d) {
  const mark = new Map();
  for (const [list, m] of [[d.added, '+'], [d.removed, '-'], [d.changed, '~'], [d.breaking, '!']]) for (const id of list) mark.set(id, m);
  return [...mark].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([id, m]) => `${m} ${id}`);
}

async function surfaceCommand(config, opts, deps, repoRoot) {
  if (opts.org !== undefined && !(opts.org in config.orgs)) return fail(`unknown org ${JSON.stringify(opts.org.slice(0, 40))} (not in components/${config.key}/builder.json)`);
  const d = { spawn: deps.spawn ?? spawnSync };
  const nodePath = resolveComponentNode(config.source, d);
  const { shipDist, findings } = buildStage(config, nodePath, d, repoRoot);
  if (findings.length) {
    return out(opts.json, { findings }, findings.map((f) => `${f.stage} ${f.rule}${f.item ? ` ${f.item}` : ''}: ${f.message}`).join('\n'), 1);
  }
  const surface = describeSurface(loadDefinition(shipDist, nodePath, d));
  if (opts.org === undefined) return out(opts.json, surface, surfaceLines(surface).join('\n'));
  const diff = diffSurface(readRecord(config, opts.org)?.surface ?? null, surface);
  const lines = diffLines(diff);
  return out(opts.json, diff, lines.length ? lines.join('\n') : 'no changes', diff.breaking.length ? 1 : 0);
}

function checkCommand(config, opts, deps, repoRoot) {
  const res = runCheck(config, { ...deps, spawn: deps.spawn ?? spawnSync }, repoRoot);
  return { text: renderReport(res, { json: !!opts.json }), code: res.ok ? 0 : 1 };
}

function statusCommand(config, opts, deps) {
  const r = status(config, { ...deps, spawn: deps.spawn ?? spawnSync }, { org: opts.org });
  const res = out(opts.json, { orgs: r.orgs }, r.text, r.code);
  return r.code === 2 ? { ...res, stream: 'stderr' } : res;
}

function publishCommand(config, opts, deps, repoRoot) {
  if (opts.org === undefined) return fail('publish needs --org N and --confirm N. Run with --help.');
  const r = publish(config, { org: opts.org, confirm: opts.confirm, allowBreaking: !!opts['allow-breaking'] }, { ...deps, spawn: deps.spawn ?? spawnSync }, repoRoot);
  const res = out(opts.json, { code: r.code, message: r.text, record: r.record ?? null }, r.text, r.code);
  return r.code === 2 ? { ...res, stream: 'stderr' } : res;
}

const fail = (text) => ({ text: `builder: ${text}`, code: 2, stream: 'stderr' });

/**
 * @param {string[]} argv
 * @param {Partial<import('./lib/types.mjs').Deps> & { repoRoot?: string, nodeVersion?: string }} [deps]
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
  for (const o of Object.keys(opts)) {
    if (o !== 'json' && !APPLIES[command].has(o)) return fail(`--${o} does not apply to ${command}. Run with --help.`);
  }
  if (key === undefined) return fail(`${command} needs a <key>. Run with --help.`);
  const repoRoot = deps.repoRoot ?? DEFAULT_ROOT;
  try {
    assertNodeVersion(repoRoot, deps.nodeVersion ?? process.version);
    const config = loadConfig(repoRoot, key);
    if (command === 'check') return checkCommand(config, opts, deps, repoRoot);
    if (command === 'surface') return await surfaceCommand(config, opts, deps, repoRoot);
    if (command === 'status') return statusCommand(config, opts, deps);
    if (command === 'publish') return publishCommand(config, opts, deps, repoRoot);
  } catch (e) {
    if (e instanceof BuilderError) return { text: `builder: ${e.message}`, code: e.code, stream: 'stderr' };
    throw e;
  }
  return fail(`unknown command ${JSON.stringify(command)}`);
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
