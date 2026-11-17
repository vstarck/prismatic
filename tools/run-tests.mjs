#!/usr/bin/env node
// Portable test runner for `npm test`: finds tools/**/*.test.mjs and integrations/**/*.test.mjs and passes the files to `node --test`.
// Why not a glob: Node 20 doesn't expand globs in `node --test` ("Could not find '…/**/*.test.mjs'"),
// and Node 22 rejects a directory argument. An explicit file list works on every supported version.
// Extra args are forwarded, e.g. `npm test -- --test-name-pattern=secret`.

import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const toolsDir = fileURLToPath(new URL('.', import.meta.url));
const repo = join(toolsDir, '..');

const files = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'fixtures' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile() && e.name.endsWith('.test.mjs')) files.push(relative(repo, p));
  }
};
walk(toolsDir);
walk(join(repo, 'integrations')); // code-step tests live next to their steps
files.sort();

if (!files.length) {
  process.stderr.write('run-tests: no tools/**/*.test.mjs files found\n');
  process.exit(2);
}

const res = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...files], { cwd: repo, stdio: 'inherit' });
process.exit(res.status ?? 1);
