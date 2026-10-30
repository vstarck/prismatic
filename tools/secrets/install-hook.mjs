#!/usr/bin/env node
// Points this repo's git hooks at .githooks/ (versioned), so the pre-commit secret scan runs.
// Runs from `npm install` (prepare script) and `npm run hooks`. Only touches this repo's
// local git config. No-op outside a git work tree. Won't override another hooksPath without --force.

import { execFileSync } from 'node:child_process';
import { chmodSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const quiet = process.argv.includes('--quiet');
const force = process.argv.includes('--force');
const say = (m) => quiet || process.stdout.write(`${m}\n`);
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

try {
  if (git('rev-parse', '--is-inside-work-tree') !== 'true') throw new Error();
} catch {
  say('hooks: not a git work tree, skipped');
  process.exit(0);
}

let current = '';
try {
  current = git('config', '--local', 'core.hooksPath');
} catch {
  /* unset */
}
if (current && current !== '.githooks' && !force) {
  process.stderr.write(`hooks: core.hooksPath is already "${current}". Not changed; re-run with --force, or call .githooks/pre-commit from your hook.\n`);
  process.exit(0);
}

const dir = join(repo, '.githooks');
for (const f of readdirSync(dir)) chmodSync(join(dir, f), 0o755); // file modes may not survive copies
git('config', '--local', 'core.hooksPath', '.githooks');
say('hooks: installed (core.hooksPath = .githooks). Commits are now scanned for secrets and personal data.');
