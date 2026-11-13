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
