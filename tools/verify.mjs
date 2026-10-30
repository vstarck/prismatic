#!/usr/bin/env node
// `npm run verify`: one command to confirm the workspace works on this machine.
// 1. Node matches .nvmrc (fails on a different major, warns on a different patch).
// 2. Runs: tests (incl. a real Vite smoke test), typecheck, card freshness, secret scan, viewer build.
// Exit 0 when everything passes, 1 otherwise. Output is a short summary per step.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const results = [];
const record = (name, ok, note = '') => {
  results.push({ name, ok, note });
  process.stdout.write(`${ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}\n`);
};

// 1. Node version
const want = readFileSync(join(repo, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
const have = process.versions.node;
const major = (v) => v.split('.')[0];
if (have === want) record('node version', true, `v${have}`);
else if (major(have) === major(want)) record('node version', true, `v${have}; .nvmrc pins v${want}, run \`nvm install\``);
else {
  record('node version', false, `v${have}, but .nvmrc pins v${want}. Run: nvm install && nvm use && npm install`);
  process.exit(1);
}

// 2. Steps
const steps = [
  // TAP output on purpose: the default reporter differs by Node version and TTY, and we parse the counts.
  ['tests', ['node', 'tools/run-tests.mjs', '--test-reporter=tap']],
  ['typecheck', ['npx', '--no-install', 'tsc', '-p', 'tools/viewer/tsconfig.json']],
  ['component cards up to date', ['node', 'tools/cards/cards.mjs', '--check'], () => existsSync(join(repo, 'docs/prismatic/llms-full.txt')) || 'docs dump missing: npm run docs:fetch'],
  ['secret scan (working tree)', ['node', 'tools/secrets/secrets.mjs'], () => existsSync(join(repo, '.git')) || 'not a git repo'],
  ['secret scan (git history)', ['node', 'tools/secrets/secrets.mjs', '--history'], () => existsSync(join(repo, '.git')) || 'not a git repo'],
  ['viewer production build', ['npx', '--no-install', 'vite', 'build', '--config', 'tools/viewer/vite.config.ts', '--logLevel', 'warn']],
];

for (const [name, [cmd, ...args], precondition] of steps) {
  const pre = precondition?.();
  if (typeof pre === 'string') {
    record(name, null, pre);
    continue;
  }
  const started = Date.now();
  const res = spawnSync(cmd === 'node' ? process.execPath : cmd, args, { cwd: repo, encoding: 'utf8' });
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const out = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (res.status === 0 && name === 'tests') {
    // Exit 0 with zero tests run would be a false pass: require the TAP summary.
    const pass = Number(/^# pass (\d+)/m.exec(out)?.[1] ?? 0);
    if (pass > 0) record(name, true, `${pass} tests, ${secs}s`);
    else {
      record(name, false, `exit 0 but no passing tests reported, ${secs}s`);
      process.stdout.write(`${out.trim().split('\n').slice(-15).map((l) => `      ${l}`).join('\n')}\n`);
    }
  } else if (res.status === 0) {
    record(name, true, `${secs}s`);
  } else {
    record(name, false, `exit ${res.status ?? res.signal ?? res.error?.code}, ${secs}s`);
    process.stdout.write(`${out.trim().split('\n').slice(-25).map((l) => `      ${l}`).join('\n')}\n`);
  }
}

const failed = results.filter((r) => r.ok === false).length;
process.stdout.write(`\n${failed ? `${failed} step(s) failed` : 'All checks passed'} on Node v${have}.\n`);
process.exit(failed ? 1 : 0);
