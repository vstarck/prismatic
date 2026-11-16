import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveComponentNode, runScript } from '../lib/exec.mjs';
import { sourceStage } from '../lib/stages/source.mjs';
import { BuilderError } from '../lib/errors.mjs';

function tmp() {
  return mkdtempSync(join(tmpdir(), 'builder-exec-'));
}
function fakeSpawn(handler) {
  const calls = [];
  const spawn = (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    return { status: 0, stdout: '', stderr: '', ...handler(cmd, args, opts) };
  };
  return { spawn, calls };
}

test('resolveComponentNode: reads .nvmrc and asks nvm', () => {
  const dir = tmp();
  writeFileSync(join(dir, '.nvmrc'), '22\n');
  const { spawn, calls } = fakeSpawn(() => ({ stdout: '/nvm/v22.1.0/bin/node\n' }));
  assert.equal(resolveComponentNode(dir, { spawn }), '/nvm/v22.1.0/bin/node');
  assert.equal(calls[0].cmd, 'bash');
  assert.ok(calls[0].args.includes('22'));
});

// Under `npm run`, npm exports npm_config_prefix (the running Node's install). nvm.sh refuses to run when it points
// outside NVM_DIR, e.g. when the builder runs on a Node from another manager (nvm.fish).
test('resolveComponentNode: hides npm_config_prefix from nvm', () => {
  const dir = tmp();
  writeFileSync(join(dir, '.nvmrc'), '22\n');
  const saved = { lower: process.env.npm_config_prefix, upper: process.env.NPM_CONFIG_PREFIX };
  process.env.npm_config_prefix = '/elsewhere/v26';
  process.env.NPM_CONFIG_PREFIX = '/elsewhere/v26';
  try {
    const { spawn, calls } = fakeSpawn(() => ({ stdout: '/nvm/v22.1.0/bin/node\n' }));
    resolveComponentNode(dir, { spawn });
    assert.equal(calls[0].opts.env.npm_config_prefix, undefined);
    assert.equal(calls[0].opts.env.NPM_CONFIG_PREFIX, undefined);
  } finally {
    for (const [k, v] of [['npm_config_prefix', saved.lower], ['NPM_CONFIG_PREFIX', saved.upper]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('resolveComponentNode: missing version', () => {
  const dir = tmp();
  writeFileSync(join(dir, '.nvmrc'), '22\n');
  const { spawn } = fakeSpawn(() => ({ status: 1, stderr: 'N/A' }));
  assert.throws(() => resolveComponentNode(dir, { spawn }), (e) => e instanceof BuilderError && e.code === 2 && e.message.includes('nvm install 22'));
});

test('resolveComponentNode: missing .nvmrc', () => {
  const dir = tmp();
  const { spawn } = fakeSpawn(() => ({}));
  assert.throws(() => resolveComponentNode(dir, { spawn }), (e) => e instanceof BuilderError && e.code === 2 && e.message.includes('.nvmrc'));
});

test('runScript: uses the component npm and PATH, logs output', () => {
  const dir = tmp();
  const logDir = join(tmp(), 'logs');
  const { spawn, calls } = fakeSpawn(() => ({ stdout: 'out', stderr: 'err', status: 3 }));
  const r = runScript(dir, 'lint', '/nvm/v22/bin/node', { spawn }, logDir);
  assert.ok(calls[0].cmd.endsWith('/npm'));
  assert.deepEqual(calls[0].args, ['run', 'lint']);
  assert.equal(calls[0].opts.cwd, dir);
  assert.ok(calls[0].opts.env.PATH.startsWith('/nvm/v22/bin'));
  assert.equal(r.ok, false);
  assert.equal(r.status, 3);
  assert.equal(r.logFile, join(logDir, 'lint.log'));
  assert.equal(readFileSync(r.logFile, 'utf8'), 'outerr');
  assert.ok(calls[0].opts.maxBuffer >= 256 * 1024 * 1024, 'large script output must not fail with ENOBUFS');
});

function component(scripts) {
  const root = tmp();
  const dir = join(root, 'components', 'acme');
  const source = join(root, 'src');
  mkdirSync(dir, { recursive: true });
  mkdirSync(source);
  writeFileSync(join(source, 'package.json'), JSON.stringify({ scripts }));
  return { key: 'acme', dir, source, orgs: {}, surface: { actions: [], dataSources: [], triggers: [] }, hooks: [], root };
}

test('sourceStage: order and findings', () => {
  const config = component({ lint: 'x', typecheck: 'x', test: 'x' });
  const { spawn, calls } = fakeSpawn((cmd, args) => (args[1] === 'typecheck' ? { status: 2, stdout: 'secret-ish' } : {}));
  const findings = sourceStage(config, '/n/bin/node', { spawn });
  assert.deepEqual(calls.map((c) => c.args[1]), ['lint', 'typecheck', 'test']);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].stage, 'source');
  assert.equal(findings[0].rule, 'script-failed');
  assert.equal(findings[0].item, 'typecheck');
  assert.ok(findings[0].message.includes('typecheck') && findings[0].message.includes('2') && findings[0].message.includes('typecheck.log'));
  assert.ok(!findings[0].message.includes('secret-ish'));
  assert.ok(existsSync(join(config.root, '.tmp', 'builder', 'acme', 'logs', 'typecheck.log')));
});

test('sourceStage: missing script', () => {
  const config = component({ typecheck: 'x', test: 'x' });
  const { spawn, calls } = fakeSpawn(() => ({}));
  const findings = sourceStage(config, '/n/bin/node', { spawn });
  assert.deepEqual(calls.map((c) => c.args[1]), ['typecheck', 'test']);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].rule, 'missing-script');
  assert.equal(findings[0].item, 'lint');
});
