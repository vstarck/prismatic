import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { satisfies, assertNodeVersion } from '../lib/node.mjs';
import { BuilderError } from '../lib/errors.mjs';
import { run } from '../builder.mjs';

function repo(pkg) {
  const dir = mkdtempSync(join(tmpdir(), 'builder-node-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  return dir;
}

test('satisfies: a lower bound and an exclusive upper major', () => {
  const range = '>=26.13.0 <27';
  for (const v of ['v26.13.0', 'v26.20.1', '26.13.0']) assert.equal(satisfies(v, range), true, v);
  for (const v of ['v20.20.2', 'v26.12.9', 'v27.0.0', 'v22.19.0']) assert.equal(satisfies(v, range), false, v);
});

// Partial versions as npm reads them: >22.18 is above every 22.18.x, <=26 and =26 include every 26.x.
test('satisfies: >, <=, = and bare versions', () => {
  assert.equal(satisfies('v22.19.0', '>=22.19.0'), true);
  assert.equal(satisfies('v22.18.9', '>22.18'), false);
  assert.equal(satisfies('v22.18.1', '>22.18'), false);
  assert.equal(satisfies('v22.19.0', '>22.18'), true);
  assert.equal(satisfies('v26.0.0', '<=26'), true);
  assert.equal(satisfies('v26.5.0', '<=26'), true); // npm: <=26 means every 26.x
  assert.equal(satisfies('v27.0.0', '<=26'), false);
  assert.equal(satisfies('v26.5.0', '=26'), true);
  assert.equal(satisfies('v26.0.0', '>26'), false);
  assert.equal(satisfies('v26.0.0', '=26.0.0'), true);
  assert.equal(satisfies('v26.0.1', '26.0.0'), false);
});

test('satisfies: an unsupported range is a usage error, not a pass', () => {
  for (const range of ['^26', '~26.1', '26.x', '>=22 || >=26']) {
    assert.throws(() => satisfies('v26.0.0', range), (e) => e instanceof BuilderError && e.code === 2, range);
  }
});

test('assertNodeVersion: names the range, the running version and the fix', () => {
  const root = repo({ engines: { node: '>=26.13.0 <27' } });
  assert.throws(
    () => assertNodeVersion(root, 'v20.20.2'),
    (e) => e instanceof BuilderError && e.code === 2 && e.message.includes('>=26.13.0 <27') && e.message.includes('v20.20.2') && e.message.includes('nvm use'),
  );
  assertNodeVersion(root, 'v26.13.0');
});

test('assertNodeVersion: no engines.node, no check', () => {
  assertNodeVersion(repo({ name: 'x' }), 'v20.20.2');
});

test('cli: a Node outside engines exits 2 before anything runs', async () => {
  const root = repo({ engines: { node: '>=26.13.0 <27' } });
  const calls = [];
  const spawn = (...a) => (calls.push(a), { status: 0, stdout: '', stderr: '' });
  for (const argv of [['check', 'acme'], ['status', 'acme', '--org', 'dev'], ['publish', 'acme', '--org', 'dev', '--confirm', 'dev']]) {
    const r = await run(argv, { spawn, repoRoot: root, nodeVersion: 'v20.20.2' });
    assert.equal(r.code, 2, argv.join(' '));
    assert.equal(r.stream, 'stderr');
    assert.match(r.text, /Node/);
  }
  assert.equal(calls.length, 0);
});

test('cli: --help works on any Node', async () => {
  const r = await run(['--help'], { repoRoot: repo({ engines: { node: '>=26.13.0 <27' } }), nodeVersion: 'v20.20.2' });
  assert.equal(r.code, 0);
});
