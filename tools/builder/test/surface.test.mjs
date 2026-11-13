import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeSurface, diffSurface, readRecord } from '../lib/surface.mjs';
import { run } from '../builder.mjs';

const item = (inputs) => ({ inputs });
const surf = (o = {}) => ({ actions: {}, dataSources: {}, triggers: {}, connections: {}, ...o });
const inp = (type = 'string', required = false) => ({ type, required });

test('describeSurface: keys items and inputs, includes connections, absent required is false', () => {
  const def = {
    key: 'acme',
    connections: [{ key: 'oauth', inputs: [{ key: 'token', label: 'T', type: 'password', required: true }] }],
    actions: { a: { key: 'a', inputs: [{ key: 'x', type: 'string' }, { key: 'y', type: 'code', required: true, default: 'z' }] } },
    dataSources: {},
    triggers: { t: { key: 't', inputs: [] } },
  };
  assert.deepEqual(describeSurface(def), {
    actions: { a: { inputs: { x: { type: 'string', required: false }, y: { type: 'code', required: true } } } },
    dataSources: {},
    triggers: { t: { inputs: {} } },
    connections: { oauth: { inputs: { token: { type: 'password', required: true } } } },
  });
});

test('diffSurface: additive changes', () => {
  const prev = surf({ actions: { a: item({ y: inp() }) } });
  const next = surf({ actions: { a: item({ y: inp(), x: inp() }), b: item({}) } });
  assert.deepEqual(diffSurface(prev, next), { added: ['action:a.input:x', 'action:b'], removed: [], changed: [], breaking: [] });
});

test('diffSurface: breaking changes', () => {
  const base = () => surf({ actions: { a: item({ x: inp('string', false), y: inp() }), b: item({}) }, connections: { c: item({ k: inp('password', true) }) } });
  const cases = [
    [(s) => { delete s.actions.b; }, 'action:b'],
    [(s) => { delete s.actions.a.inputs.y; }, 'action:a.input:y'],
    [(s) => { s.actions.a.inputs.x.required = true; }, 'action:a.input:x'],
    [(s) => { s.actions.a.inputs.x.type = 'code'; }, 'action:a.input:x'],
    [(s) => { s.actions.a.inputs.n = inp('string', true); }, 'action:a.input:n'],
    [(s) => { delete s.connections.c.inputs.k; }, 'connection:c.input:k'],
  ];
  for (const [mutate, id] of cases) {
    const next = base();
    mutate(next);
    assert.deepEqual(diffSurface(base(), next).breaking, [id], id);
  }
});

test('diffSurface: required true->false is changed, not breaking; new item with required input is not breaking', () => {
  const prev = surf({ actions: { a: item({ x: inp('string', true) }) } });
  const next = surf({ actions: { a: item({ x: inp('string', false) }), b: item({ r: inp('string', true) }) } });
  assert.deepEqual(diffSurface(prev, next), { added: ['action:b'], removed: [], changed: ['action:a.input:x'], breaking: [] });
});

test('diffSurface: first publish', () => {
  const next = surf({ actions: { a: item({ x: inp('string', true) }) }, connections: { c: item({}) } });
  assert.deepEqual(diffSurface(null, next), { added: ['action:a', 'connection:c'], removed: [], changed: [], breaking: [] });
});

function repo({ record } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'builder-surface-'));
  const dir = join(root, 'components', 'acme');
  const source = join(root, 'source');
  mkdirSync(join(dir, 'published'), { recursive: true });
  mkdirSync(source);
  writeFileSync(join(source, 'package.json'), '{}\n');
  writeFileSync(join(source, '.nvmrc'), '20\n');
  writeFileSync(join(source, 'tsdown.config.ts'), 'export default {};\n');
  writeFileSync(join(dir, 'builder.json'), JSON.stringify({ source: 'source', orgs: { one: { profile: 'p' } } }));
  if (record) writeFileSync(join(dir, 'published', 'one.json'), JSON.stringify(record));
  return root;
}

const DEF = { key: 'acme', connections: [], actions: { a: { key: 'a', inputs: [{ key: 'x', type: 'string', required: true }] } }, dataSources: {}, triggers: {} };
const fakeSpawn = ({ buildStatus = 0 } = {}) => ({
  spawn: (cmd, args) => {
    if (cmd === 'bash') return { status: 0, stdout: '/fake/bin/node\n', stderr: '' };
    if (String(args[0]).endsWith('describe-child.cjs')) return { status: 0, stdout: JSON.stringify(DEF), stderr: '' };
    return { status: buildStatus, stdout: '', stderr: '' };
  },
});

test('readRecord: null when absent, parsed when present', () => {
  const root = repo({ record: { version: 3, surface: surf() } });
  const dir = join(root, 'components', 'acme');
  assert.equal(readRecord({ dir }, 'one').version, 3);
  assert.equal(readRecord({ dir }, 'two'), null);
});

test('surface command: prints the surface as JSON', async () => {
  const r = await run(['surface', 'acme', '--json'], { repoRoot: repo(), ...fakeSpawn() });
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.text).actions, { a: { inputs: { x: { type: 'string', required: true } } } });
});

test('surface command: --org with a breaking diff exits 1 and marks with !', async () => {
  const record = { version: 1, surface: surf({ actions: { a: item({ x: inp('string', false) }), gone: item({}) } }) };
  const r = await run(['surface', 'acme', '--org', 'one'], { repoRoot: repo({ record }), ...fakeSpawn() });
  assert.equal(r.code, 1);
  assert.match(r.text, /^! action:a\.input:x$/m);
  assert.match(r.text, /^! action:gone$/m);
});

test('surface command: no record means first publish, exit 0', async () => {
  const r = await run(['surface', 'acme', '--org', 'one'], { repoRoot: repo(), ...fakeSpawn() });
  assert.equal(r.code, 0);
  assert.match(r.text, /^\+ action:a$/m);
});

test('surface command: unknown org exits 2', async () => {
  const r = await run(['surface', 'acme', '--org', 'nope'], { repoRoot: repo(), ...fakeSpawn() });
  assert.equal(r.code, 2);
});

test('surface command: build findings are reported, exit 1', async () => {
  const r = await run(['surface', 'acme'], { repoRoot: repo(), ...fakeSpawn({ buildStatus: 1 }) });
  assert.equal(r.code, 1);
  assert.match(r.text, /build-failed/);
});

test('surface command: --org with nothing changed prints "no changes"', async () => {
  const record = { version: 1, surface: surf({ actions: { a: item({ x: inp('string', true) }) } }) };
  const r = await run(['surface', 'acme', '--org', 'one'], { repoRoot: repo({ record }), ...fakeSpawn() });
  assert.equal(r.code, 0);
  assert.equal(r.text, 'no changes');
});
