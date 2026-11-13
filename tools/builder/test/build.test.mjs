import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStage, mapCopy, stagingDir, writeEntry, writeTsdownConfig } from '../lib/stages/build.mjs';
import { loadDefinition } from '../lib/definition.mjs';
import { resolveComponentNode } from '../lib/exec.mjs';

const FIXTURES = fileURLToPath(new URL('../fixtures/', import.meta.url));

function tmp() {
  return mkdtempSync(join(tmpdir(), 'builder-build-'));
}

// A repo with components/acme/ and a component source holding a tsdown config.
function repo({ hooks = [], surface = { actions: ['ping', 'getThing'], dataSources: ['listThings'], triggers: [] } } = {}) {
  const root = tmp();
  const dir = join(root, 'components', 'acme');
  const source = join(root, 'source');
  mkdirSync(join(dir, 'hooks'), { recursive: true });
  mkdirSync(source);
  writeFileSync(join(source, 'package.json'), '{ "name": "component-acme", "private": true }\n');
  writeFileSync(join(source, 'tsdown.config.ts'), 'export default { entry: { index: "src/index.ts" }, outDir: "dist", copy: [{ from: "assets/*", to: "dist" }] };\n');
  const hookPaths = hooks.map((h) => join(dir, 'hooks', h));
  for (const h of hookPaths) writeFileSync(h, 'export default (d) => d;\n');
  return { root, config: { key: 'acme', dir, source, orgs: {}, surface, hooks: hookPaths } };
}

test('stagingDir: <repo>/.tmp/builder/<key>', () => {
  assert.equal(stagingDir('/r', 'acme'), resolve('/r', '.tmp', 'builder', 'acme'));
});

test('writeEntry: ship filters and applies hooks in order', () => {
  const { config } = repo({ hooks: ['a.mjs', 'b.mjs'] });
  const out = join(tmp(), 'ship');
  const file = writeEntry(config, 'ship', out);
  assert.equal(file, join(out, 'entry.mjs'));
  const text = readFileSync(file, 'utf8');
  assert.ok(text.includes(JSON.stringify(join(config.source, 'src', 'index.ts'))), 'imports the source index');
  for (const k of ['ping', 'getThing', 'listThings']) {
    assert.equal(text.split(JSON.stringify(k)).length - 1, 1, `${k} listed once`);
  }
  assert.ok(text.includes(JSON.stringify(config.hooks[0])) && text.includes(JSON.stringify(config.hooks[1])));
  assert.ok(text.includes('export default hook1(hook0(filtered));'));

  const full = readFileSync(writeEntry(config, 'full', join(tmp(), 'full')), 'utf8');
  assert.ok(full.includes(JSON.stringify(join(config.source, 'src', 'index.ts'))));
  assert.ok(!full.includes('pick'));
  assert.ok(!full.includes('hook'));
});

test('writeEntry: ship without hooks exports the filtered definition', () => {
  const { config } = repo();
  const text = readFileSync(writeEntry(config, 'ship', tmp()), 'utf8');
  assert.ok(text.includes('export default filtered;'));
});

test('writeTsdownConfig: absolute paths, never the source dist', () => {
  const { config } = repo();
  const variantDir = join(tmp(), 'ship');
  const entry = writeEntry(config, 'ship', variantDir);
  const outDir = join(variantDir, 'dist');
  const file = writeTsdownConfig(config, entry, outDir);
  assert.equal(file, join(variantDir, 'tsdown.config.mts'));
  const text = readFileSync(file, 'utf8');
  assert.ok(text.includes(JSON.stringify(outDir)), 'absolute outDir');
  assert.ok(text.includes(JSON.stringify(entry)), 'absolute entry');
  assert.ok(text.includes(JSON.stringify(join(config.source, 'tsdown.config.ts'))), 'imports the base config');
  assert.ok(!/outDir:\s*["']dist["']/.test(text));
});

test('writeTsdownConfig: finds the base config whatever its extension', () => {
  const { config } = repo();
  const mts = join(config.source, 'tsdown.config.mts');
  writeFileSync(mts, readFileSync(join(config.source, 'tsdown.config.ts')));
  spawnSync('rm', [join(config.source, 'tsdown.config.ts')]);
  const variantDir = tmp();
  const text = readFileSync(writeTsdownConfig(config, join(variantDir, 'entry.mjs'), join(variantDir, 'dist')), 'utf8');
  assert.ok(text.includes(JSON.stringify(mts)));
});

test('loadDefinition: reads the fixture bundle', () => {
  const def = loadDefinition(join(FIXTURES, 'bundle-acme', 'dist'), process.execPath, { spawn: spawnSync });
  assert.equal(def.key, 'acme');
  assert.ok(Array.isArray(def.actions.ping.inputs));
  assert.equal(def.actions.ping.inputs[1].key, 'verbose');
  assert.equal(def.actions.ping.examplePayload.data.ok, true);
  assert.equal(def.connections[0].inputs.length, 2);
  const json = JSON.stringify(def);
  assert.ok(!json.includes('"perform"') && !json.includes('"clean"'), 'functions dropped');
  assert.deepEqual(def.hooks, {});
  const walk = (v) => {
    assert.notEqual(typeof v, 'function');
    if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(def);
});

test('loadDefinition: a broken bundle is a BuilderError', () => {
  const dir = tmp();
  writeFileSync(join(dir, 'index.js'), 'throw new Error("boom");\n');
  writeFileSync(join(dir, 'package.json'), '{}\n');
  assert.throws(() => loadDefinition(dir, process.execPath, { spawn: spawnSync }), (e) => e.name === 'BuilderError' && e.code === 2);
});

test('buildStage: two tsdown runs, cwd is the source', () => {
  const { root, config } = repo();
  const calls = [];
  const spawn = (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    return { status: 0, stdout: '', stderr: '' };
  };
  const r = buildStage(config, '/n/bin/node', { spawn }, root);
  const staging = join(root, '.tmp', 'builder', 'acme');
  assert.equal(calls.length, 2);
  for (const c of calls) {
    assert.equal(c.cmd, '/n/bin/node');
    assert.equal(c.args[0], join(config.source, 'node_modules', '.bin', 'tsdown'));
    assert.equal(c.opts.cwd, config.source);
  }
  assert.deepEqual(calls.map((c) => c.args.slice(1)), [
    ['--config', join(staging, 'full', 'tsdown.config.mts')],
    ['--config', join(staging, 'ship', 'tsdown.config.mts')],
  ]);
  assert.equal(r.fullDist, join(staging, 'full', 'dist'));
  assert.equal(r.shipDist, join(staging, 'ship', 'dist'));
  assert.deepEqual(r.findings, []);
  assert.deepEqual(JSON.parse(readFileSync(join(staging, 'ship', 'package.json'), 'utf8')), { name: 'acme-staging', private: true });
});

test('buildStage: a failed tsdown run is a build-failed finding without output', () => {
  const { root, config } = repo();
  const spawn = (cmd, args) => (args[2].includes('/ship/') ? { status: 1, stdout: 'leaky-value', stderr: '' } : { status: 0, stdout: '', stderr: '' });
  const { findings } = buildStage(config, '/n/bin/node', { spawn }, root);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].stage, 'build');
  assert.equal(findings[0].rule, 'build-failed');
  assert.equal(findings[0].item, 'ship');
  assert.ok(!findings[0].message.includes('leaky-value'));
  assert.ok(existsSync(join(root, '.tmp', 'builder', 'acme', 'logs', 'build-ship.log')));
});

// Gated: BUILDER_E2E_SOURCE = a real template component; BUILDER_E2E_ACTION = one of its action keys.
const E2E_SOURCE = process.env.BUILDER_E2E_SOURCE;
const E2E_ACTION = process.env.BUILDER_E2E_ACTION;
test('buildStage: real component (e2e)', { skip: !(E2E_SOURCE && E2E_ACTION) && 'set BUILDER_E2E_SOURCE and BUILDER_E2E_ACTION' }, () => {
  const source = resolve(E2E_SOURCE);
  const gitStatus = () => {
    const r = spawnSync('git', ['-C', source, 'status', '--porcelain', '--untracked-files=all', '--ignored', '--', '.'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const distStat = () => spawnSync('bash', ['-c', 'cd "$1" && find dist -type f -printf "%p %s %T@\\n" 2>/dev/null | sort', '_', source], { encoding: 'utf8' }).stdout;
  const before = gitStatus();
  const distBefore = distStat();

  const root = tmp();
  const key = basename(source);
  const dir = join(root, 'components', key);
  mkdirSync(join(dir, 'hooks'), { recursive: true });
  const hook = join(dir, 'hooks', 'mark.mjs');
  writeFileSync(hook, 'export default (d) => ({ ...d, display: { ...d.display, description: "staged by builder" } });\n');
  const config = { key, dir, source, orgs: {}, surface: { actions: [E2E_ACTION], dataSources: [], triggers: [] }, hooks: [hook] };

  const deps = { spawn: spawnSync };
  const nodePath = resolveComponentNode(source, deps);
  const r = buildStage(config, nodePath, deps, root);
  const logs = join(root, '.tmp', 'builder', key, 'logs');
  assert.deepEqual(r.findings, [], `see ${logs}`);
  assert.ok(existsSync(join(r.fullDist, 'index.js')));
  assert.ok(existsSync(join(r.shipDist, 'index.js')));

  const full = loadDefinition(r.fullDist, nodePath, deps);
  const ship = loadDefinition(r.shipDist, nodePath, deps);
  assert.ok(E2E_ACTION in full.actions);
  assert.deepEqual(Object.keys(ship.actions), [E2E_ACTION]);
  assert.equal(ship.display.description, 'staged by builder');
  assert.notEqual(full.display.description, 'staged by builder');
  if (full.display.iconPath) assert.ok(existsSync(join(r.shipDist, full.display.iconPath)), 'assets copied into the staged dist');

  assert.equal(gitStatus(), before, 'no writes into the source');
  assert.equal(distStat(), distBefore, 'source dist untouched');
});

test('buildStage: removes stale output of both variants before building', () => {
  const { root, config } = repo();
  const staging = join(root, '.tmp', 'builder', 'acme');
  for (const v of ['full', 'ship']) {
    mkdirSync(join(staging, v, 'dist'), { recursive: true });
    writeFileSync(join(staging, v, 'dist', 'index.js'), 'stale');
  }
  const seen = [];
  const spawn = () => {
    seen.push(['full', 'ship'].map((v) => existsSync(join(staging, v, 'dist', 'index.js'))));
    return { status: 1, stdout: '', stderr: '' };
  };
  buildStage(config, '/n/bin/node', { spawn }, root);
  assert.deepEqual(seen[0], [false, true], 'full removed before its build');
  assert.equal(seen[1][1], false, 'ship removed before its build');
  assert.ok(!existsSync(join(staging, 'ship', 'dist', 'index.js')));
});

test('mapCopy: string and object entries, `to` kept relative to the base outDir', () => {
  const source = '/c';
  const out = '/stage/ship/dist';
  assert.deepEqual(mapCopy(undefined, source, 'dist', out), []);
  assert.deepEqual(mapCopy('assets/*', source, 'dist', out), [{ from: '/c/assets/*', to: out }]);
  assert.deepEqual(mapCopy([{ from: 'assets/*', to: 'dist' }], source, 'dist', out), [{ from: '/c/assets/*', to: out }]);
  assert.deepEqual(mapCopy([{ from: 'a.png', to: 'dist/icons', rename: 'x.png' }], source, 'dist', out), [{ from: '/c/a.png', to: '/stage/ship/dist/icons', rename: 'x.png' }]);
  assert.deepEqual(mapCopy([{ from: 'a.png', to: './build/img' }], source, 'build', out), [{ from: '/c/a.png', to: '/stage/ship/dist/img' }]);
  assert.deepEqual(mapCopy(['x.txt', { from: 'y' }], source, undefined, out), [{ from: '/c/x.txt', to: out }, { from: '/c/y', to: out }]);
  assert.throws(() => mapCopy([{ from: 'a', to: 'elsewhere' }], source, 'dist', out), /outside/);
  assert.throws(() => mapCopy(() => [], source, 'dist', out), /function/);
});

test('writeTsdownConfig: copy goes through mapCopy with the base outDir', () => {
  const { config } = repo();
  const variantDir = tmp();
  const text = readFileSync(writeTsdownConfig(config, join(variantDir, 'entry.mjs'), join(variantDir, 'dist')), 'utf8');
  assert.match(text, /import \{ mapCopy \} from /);
  assert.match(text, /copy: mapCopy\(base\.copy, source, base\.outDir, outDir\)/);
});
