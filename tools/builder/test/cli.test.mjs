import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../builder.mjs';

test('cli: --help exits 0 and lists check, surface, status, publish', async () => {
  const r = await run(['--help']);
  assert.equal(r.code, 0);
  for (const c of ['check', 'surface', 'status', 'publish']) assert.match(r.text, new RegExp(c));
});

test('cli: unknown command exits 2 on stderr', async () => {
  const r = await run(['frobnicate', 'acme']);
  assert.equal(r.code, 2);
  assert.equal(r.stream, 'stderr');
});

test('cli: missing <key> exits 2', async () => {
  const r = await run(['check']);
  assert.equal(r.code, 2);
  assert.equal(r.stream, 'stderr');
});

test('cli: options that do not apply to the command exit 2 before anything runs', async () => {
  const calls = [];
  const spawn = (...a) => (calls.push(a), { status: 0, stdout: '', stderr: '' });
  for (const argv of [
    ['check', 'acme', '--org', 'dev'],
    ['check', 'acme', '--confirm', 'dev'],
    ['check', 'acme', '--allow-breaking'],
    ['surface', 'acme', '--confirm', 'dev'],
    ['surface', 'acme', '--allow-breaking'],
    ['status', 'acme', '--confirm', 'dev'],
    ['status', 'acme', '--allow-breaking'],
  ]) {
    const r = await run(argv, { spawn, repoRoot: '/nonexistent' });
    assert.equal(r.code, 2, argv.join(' '));
    assert.equal(r.stream, 'stderr');
    assert.match(r.text, /does not apply|not allowed|only/);
  }
  assert.equal(calls.length, 0);
});
