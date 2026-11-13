import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkTechnical } from '../lib/checks/technical.mjs';
import { checkSecurity } from '../lib/checks/security.mjs';
import { BuilderError } from '../lib/errors.mjs';

// Fake credentials are assembled at runtime so this file passes the repo secret scan.
const j = (...p) => p.join('');
const BEARER = j('Bear', 'er ', 'k7Q2v9XwLm3Np8Rt5Yz1');

const disp = { label: 'L', description: 'D' };
const full = { key: 'acme', display: { ...disp, iconPath: 'icon.png' }, connections: [], actions: { a: { key: 'a', display: disp, inputs: [] } }, dataSources: {}, triggers: {} };
const cfg = (surface) => ({ key: 'acme', dir: tmpdir(), source: tmpdir(), orgs: {}, surface: { actions: [], dataSources: [], triggers: [], ...surface }, hooks: [] });
const tmp = () => mkdtempSync(join(tmpdir(), 'chk-'));
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from('rest')]);

test('technical: unknown, duplicate and empty surface keys', () => {
  const d = tmp();
  writeFileSync(join(d, 'icon.png'), PNG);
  const f = checkTechnical({ config: cfg({ actions: ['a', 'a', 'zzz'] }), full, ship: full, shipDist: d });
  assert.deepEqual(f.filter((x) => x.rule === 'duplicate-surface-key').map((x) => x.item), ['action:a']);
  assert.deepEqual(f.filter((x) => x.rule === 'unknown-surface-key').map((x) => x.item), ['action:zzz']);
  assert.equal(f.some((x) => x.rule === 'empty-surface'), false);
  const e = checkTechnical({ config: cfg({}), full, ship: { ...full, actions: {} }, shipDist: d });
  assert.deepEqual(e.map((x) => x.rule), ['empty-surface']);
});

test('technical: unlisted item shipped, missing label and description', () => {
  const d = tmp();
  writeFileSync(join(d, 'icon.png'), PNG);
  const ship = { ...full, display: { iconPath: 'icon.png' }, actions: { a: { key: 'a', display: disp, inputs: [] }, b: { key: 'b', display: {}, inputs: [] } } };
  const f = checkTechnical({ config: cfg({ actions: ['a'] }), full: ship, ship, shipDist: d });
  assert.deepEqual(f.map((x) => `${x.rule}@${x.item}`).sort(), ['missing-description@action:b', 'missing-description@component', 'missing-label@action:b', 'missing-label@component', 'unlisted-item-shipped@action:b']);
});

test('technical: icon checks', () => {
  const d = tmp();
  const c = cfg({ actions: ['a'] });
  assert.deepEqual(checkTechnical({ config: c, full, ship: full, shipDist: d }).map((x) => x.rule), ['icon-missing']);
  writeFileSync(join(d, 'icon.png'), 'not a png');
  assert.deepEqual(checkTechnical({ config: c, full, ship: full, shipDist: d }).map((x) => x.rule), ['icon-not-png']);
});

test('security: dist extra file and secret in bundle', () => {
  const src = tmp();
  spawnSync('git', ['-C', src, 'init', '-q']);
  writeFileSync(join(src, 'package.json'), '{}');
  writeFileSync(join(src, 'clean.js'), 'export const x = 1;\n');
  const dist = tmp();
  mkdirSync(join(dist, 'sub'));
  writeFileSync(join(dist, 'index.js'), 'x');
  writeFileSync(join(dist, 'icon.png'), PNG);
  writeFileSync(join(dist, 'notes.md'), 'hello');
  const config = { ...cfg({}), dir: tmp(), source: src };
  const run = () => checkSecurity({ config, ship: full, shipDist: dist, deps: { spawn: spawnSync } });
  let f = run();
  assert.deepEqual(f.map((x) => x.rule), ['dist-extra-file']);
  assert.equal(f[0].file, 'notes.md');
  writeFileSync(join(dist, 'index.js'), `const h = "${BEARER}";\n`);
  writeFileSync(join(src, 'leak.js'), `const h = "${BEARER}";\n`);
  f = run();
  assert.deepEqual(f.map((x) => x.rule).sort(), ['dist-extra-file', 'dist:auth-header', 'source:auth-header']);
  assert.ok(!JSON.stringify(f).includes('k7Q2v9XwLm3Np8Rt5Yz1'));
});

test('security: git failure is a finding', () => {
  const dist = tmp();
  writeFileSync(join(dist, 'index.js'), 'x');
  const config = { ...cfg({}), source: tmp() };
  const f = checkSecurity({ config, ship: { connections: [] }, shipDist: dist, deps: { spawn: () => ({ status: 1, stdout: '', stderr: '' }) } });
  assert.deepEqual(f.map((x) => x.rule), ['source:scan-failed']);
});

test('security: symlinks in dist are flagged and never followed', () => {
  const src = tmp();
  spawnSync('git', ['-C', src, 'init', '-q']);
  writeFileSync(join(src, 'package.json'), '{}');
  const dist = tmp();
  const target = join(tmp(), 'target.txt');
  writeFileSync(target, `const h = "${BEARER}";\n`);
  writeFileSync(join(dist, 'index.js'), 'x');
  symlinkSync(target, join(dist, 'leak'));
  symlinkSync(target, join(dist, 'icon.png'));
  const config = { ...cfg({}), dir: tmp(), source: src };
  const f = checkSecurity({ config, ship: full, shipDist: dist, deps: { spawn: spawnSync } });
  assert.deepEqual(f.map((x) => `${x.rule} ${x.file}`).sort(), ['dist-extra-file icon.png', 'dist-extra-file leak']);
});

test('icon paths outside dist are rejected by technical and ignored by security', () => {
  const d = tmp();
  for (const bad of ['/etc/passwd', '../x.png', 'a/../../x.png']) {
    const def = { ...full, display: { ...disp, iconPath: bad } };
    const f = checkTechnical({ config: cfg({ actions: ['a'] }), full: def, ship: def, shipDist: d });
    assert.deepEqual(f.map((x) => x.rule), ['icon-path-outside-dist'], bad);
  }
  const src = tmp();
  spawnSync('git', ['-C', src, 'init', '-q']);
  writeFileSync(join(src, 'package.json'), '{}');
  writeFileSync(join(d, 'index.js'), 'x');
  writeFileSync(join(d, 'x.png'), PNG);
  const def = { ...full, display: { ...disp, iconPath: '../x.png' } };
  const f = checkSecurity({ config: { ...cfg({}), dir: tmp(), source: src }, ship: def, shipDist: d, deps: { spawn: spawnSync } });
  assert.deepEqual(f.map((x) => x.rule), ['dist-extra-file']);
});

test('security: allow.json suppresses an allowed hit; malformed allow.json is a BuilderError (2)', () => {
  const src = tmp();
  spawnSync('git', ['-C', src, 'init', '-q']);
  const email = j('jane.doe', '@', 'acme-corp.io');
  writeFileSync(join(src, 'package.json'), '{}');
  writeFileSync(join(src, 'a.txt'), `contact ${email}\n`);
  const dir = tmp();
  const dist = tmp();
  writeFileSync(join(dist, 'index.js'), 'x');
  const config = { ...cfg({}), dir, source: src };
  const run = () => checkSecurity({ config, ship: { connections: [] }, shipDist: dist, deps: { spawn: spawnSync } });
  assert.equal(run().length, 1);
  writeFileSync(join(dir, 'allow.json'), JSON.stringify({ emails: [email] }));
  assert.deepEqual(run(), []);
  writeFileSync(join(dir, 'allow.json'), '{ nope');
  assert.throws(run, (e) => e instanceof BuilderError && e.code === 2);
});

test('technical: icon through a symlinked directory is outside dist; "sub/.." is missing', () => {
  const d = tmp();
  const outside = tmp();
  writeFileSync(join(outside, 'icon.png'), PNG);
  symlinkSync(outside, join(d, 'sub'));
  mkdirSync(join(d, 'real'));
  const rules = (iconPath) => {
    const def = { ...full, display: { ...disp, iconPath } };
    return checkTechnical({ config: cfg({ actions: ['a'] }), full: def, ship: def, shipDist: d }).map((x) => x.rule);
  };
  assert.deepEqual(rules('sub/icon.png'), ['icon-path-outside-dist']);
  assert.deepEqual(rules('real/..'), ['icon-missing']);
});

/** A git-initialised component folder with a package.json and the given files. */
function gitSource(files = {}) {
  const src = tmp();
  spawnSync('git', ['-C', src, 'init', '-q']);
  writeFileSync(join(src, 'package.json'), '{}');
  for (const [name, text] of Object.entries(files)) writeFileSync(join(src, name), text);
  return src;
}

test('security: every scanner finding has a stable, value-free item <file>#<rule>#<8 hex>', () => {
  const src = gitSource({ 'leak.js': `const a = "${BEARER}";\nconst b = "${BEARER}x";\n` });
  const dist = tmp();
  writeFileSync(join(dist, 'index.js'), `const h = "${BEARER}";\n`);
  const config = { ...cfg({}), dir: tmp(), source: src };
  const run = () => checkSecurity({ config, ship: { connections: [] }, shipDist: dist, deps: { spawn: spawnSync } });
  const f = run();
  const src2 = f.filter((x) => x.rule === 'source:auth-header');
  assert.equal(src2.length, 2);
  for (const x of src2) assert.match(x.item, /^leak\.js#auth-header#[0-9a-f]{8}$/);
  assert.notEqual(src2[0].item, src2[1].item);
  assert.match(f.find((x) => x.rule === 'dist:auth-header').item, /^index\.js#auth-header#[0-9a-f]{8}$/);
  assert.ok(!JSON.stringify(f).includes('k7Q2v9XwLm3Np8Rt5Yz1'));
  // Stable when the hit moves to another line.
  writeFileSync(join(src, 'leak.js'), `\n\nconst a = "${BEARER}";\nconst b = "${BEARER}x";\n`);
  assert.deepEqual(run().filter((x) => x.rule === 'source:auth-header').map((x) => x.item), src2.map((x) => x.item));
});

test('security: a git listing without package.json is source:scan-failed (never a silent empty scan)', () => {
  const dist = tmp();
  writeFileSync(join(dist, 'index.js'), 'x');
  const config = { ...cfg({}), dir: tmp(), source: tmp() };
  const listed = (stdout) => checkSecurity({ config, ship: { connections: [] }, shipDist: dist, deps: { spawn: () => ({ status: 0, stdout, stderr: '' }) } });
  assert.deepEqual(listed('').map((x) => x.rule), ['source:scan-failed']);
  assert.deepEqual(listed('a.js\0').map((x) => x.rule), ['source:scan-failed']);
  const src = tmp();
  spawnSync('git', ['-C', src, 'init', '-q']);
  writeFileSync(join(src, 'a.js'), 'x');
  assert.deepEqual(checkSecurity({ config: { ...config, source: src }, ship: { connections: [] }, shipDist: dist, deps: { spawn: spawnSync } }).map((x) => x.rule), ['source:scan-failed']);
});

test('security: index.js is scanned even when it holds a NUL byte', () => {
  const src = gitSource();
  const dist = tmp();
  writeFileSync(join(dist, 'index.js'), `const z = "\0";\nconst h = "${BEARER}";\n`);
  const f = checkSecurity({ config: { ...cfg({}), dir: tmp(), source: src }, ship: { connections: [] }, shipDist: dist, deps: { spawn: spawnSync } });
  assert.deepEqual(f.map((x) => x.rule), ['dist:auth-header']);
});

test('technical: the definition key must equal the folder key', () => {
  const d = tmp();
  writeFileSync(join(d, 'icon.png'), PNG);
  const rules = (def) => checkTechnical({ config: cfg({ actions: ['a'] }), full: def, ship: def, shipDist: d }).map((x) => `${x.rule}@${x.item}`);
  assert.deepEqual(rules(full), []);
  assert.deepEqual(rules({ ...full, key: 'other' }), ['component-key-mismatch@component']);
  const { key: _k, ...noKey } = full;
  assert.deepEqual(rules(noKey), ['missing-key@component']);
});
