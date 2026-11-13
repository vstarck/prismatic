import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../lib/config.mjs';
import { BuilderError } from '../lib/errors.mjs';

const FIX = fileURLToPath(new URL('../fixtures/repo', import.meta.url));

test('config: loads and resolves paths', () => {
  const c = loadConfig(FIX, 'acme');
  assert.equal(c.key, 'acme');
  assert.ok(c.source.startsWith('/') && c.source.endsWith('fixtures/component-acme'));
  assert.deepEqual(c.surface.dataSources, []);
  assert.deepEqual(c.surface.actions, ['ping']);
  assert.equal(c.hooks[0], join(c.dir, 'hooks', 'pre.mjs'));
  assert.equal(c.orgs.sandbox.profile, 'acme-sandbox');
});

function tmpRepo(builder, withPkg = true) {
  const root = mkdtempSync(join(tmpdir(), 'builder-cfg-'));
  mkdirSync(join(root, 'components', 'acme'), { recursive: true });
  mkdirSync(join(root, 'src'));
  if (withPkg) writeFileSync(join(root, 'src', 'package.json'), '{}');
  if (builder) writeFileSync(join(root, 'components', 'acme', 'builder.json'), JSON.stringify({ source: 'src', ...builder }));
  return root;
}

test('config: rejects bad input', () => {
  const cases = [
    ['unsafe key', () => loadConfig(FIX, '../x')],
    ['missing builder.json', () => loadConfig(tmpRepo(null), 'acme')],
    ['source without package.json', () => loadConfig(tmpRepo({}, false), 'acme')],
    ['hook outside component', () => loadConfig(tmpRepo({ hooks: ['../../evil.mjs'] }), 'acme')],
    ['bad org name', () => loadConfig(tmpRepo({ orgs: { '../o': { profile: 'p' } } }), 'acme')],
  ];
  for (const [name, fn] of cases) {
    assert.throws(fn, (e) => e instanceof BuilderError && e.code === 2, name);
  }
});

test('config: allow entries default to [] and are exposed', () => {
  assert.deepEqual(loadConfig(tmpRepo({}), 'acme').allow, []);
  const allow = [{ rule: 'probe-incomplete', item: 'action:ping', reason: 'no example payload' }];
  assert.deepEqual(loadConfig(tmpRepo({ allow }), 'acme').allow, allow);
});

test('config: allow entries need rule, item and reason (exit 2)', () => {
  for (const bad of [{ rule: 'r', item: 'i' }, { rule: 'r', reason: 'x' }, { item: 'i', reason: 'x' }, { rule: 'r', item: 'i', reason: '' }, 'str']) {
    assert.throws(() => loadConfig(tmpRepo({ allow: [bad] }), 'acme'), (e) => e instanceof BuilderError && e.code === 2);
  }
  assert.throws(() => loadConfig(tmpRepo({ allow: {} }), 'acme'), (e) => e instanceof BuilderError && e.code === 2);
});
