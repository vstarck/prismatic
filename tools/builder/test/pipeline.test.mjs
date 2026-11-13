import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCheck } from '../lib/pipeline.mjs';
import { renderReport } from '../lib/report.mjs';
import { loadConfig } from '../lib/config.mjs';
import { run } from '../builder.mjs';

const F = (stage, rule, item, extra = {}) => ({ stage, rule, item, message: `${rule} problem`, ...extra });

// Canned stage results through deps.stages; counts calls.
function fake({ source = [], build = [], technical = [], security = [], declarations = [], metadata = [], probes = [] } = {}) {
  const calls = [];
  const rec = (n, v) => (...a) => (calls.push(n), typeof v === 'function' ? v(...a) : v);
  return {
    calls,
    spawn: () => ({ status: 0, stdout: '', stderr: '' }),
    stages: {
      resolveNode: rec('node', '/n/bin/node'),
      source: rec('source', source),
      build: rec('build', { fullDist: '/f', shipDist: '/s', findings: build }),
      loadDefinition: rec('def', { key: 'acme' }),
      describeSurface: rec('surface', { actions: {} }),
      technical: rec('technical', technical),
      security: rec('security', security),
      declarations: rec('declarations', declarations),
      metadata: rec('metadata', metadata),
      probes: rec('probes', probes),
    },
  };
}
const cfg = (allow = []) => ({ key: 'acme', dir: tmpdir(), source: tmpdir(), orgs: {}, surface: { actions: [], dataSources: [], triggers: [] }, hooks: [], allow });

test('pipeline: source failure stops before build', () => {
  const d = fake({ source: [F('source', 'script-failed', 'lint')] });
  const r = runCheck(cfg(), d, '/r');
  assert.equal(r.ok, false);
  assert.ok(!d.calls.includes('build'));
  assert.deepEqual(r.stages.map((s) => s.name), ['source']);
  assert.equal(r.ship, null);
  assert.equal(r.shipDist, null);
});

test('pipeline: build failure stops before verify', () => {
  const d = fake({ build: [F('build', 'build-failed', 'ship')] });
  const r = runCheck(cfg(), d, '/r');
  assert.equal(r.ok, false);
  assert.deepEqual(r.stages.map((s) => s.name), ['source', 'build']);
  assert.ok(!d.calls.includes('technical'));
});

test('pipeline: verify runs every check', () => {
  const d = fake({ technical: [F('technical', 'x', 'action:a')], probes: [F('visibility', 'probe-incomplete', 'action:b')] });
  const r = runCheck(cfg(), d, '/r');
  assert.equal(r.ok, false);
  assert.deepEqual(r.stages.map((s) => s.name), ['source', 'build', 'technical', 'security', 'declarations', 'metadata', 'probes']);
  assert.equal(r.stages.find((s) => s.name === 'technical').findings.length, 1);
  assert.equal(r.stages.find((s) => s.name === 'probes').findings.length, 1);
  assert.equal(r.shipDist, '/s');
  assert.ok(r.ship && r.surface);
});

test('pipeline: allow entries move matching findings to allowed', () => {
  const d = fake({ probes: [F('visibility', 'probe-incomplete', 'action:b')] });
  const r = runCheck(cfg([{ rule: 'probe-incomplete', item: 'action:b', reason: 'ok' }]), d, '/r');
  assert.equal(r.ok, true);
  const p = r.stages.find((s) => s.name === 'probes');
  assert.equal(p.findings.length, 0);
  assert.equal(p.allowed.length, 1);
  const other = runCheck(cfg([{ rule: 'probe-incomplete', item: 'action:zzz', reason: 'ok' }]), fake({ probes: [F('visibility', 'probe-incomplete', 'action:b')] }), '/r');
  assert.equal(other.ok, false);
});

test('pipeline: scanner findings are allowed by exact item or by <file>#<rule> (all hits of that rule in that file)', () => {
  const hits = () => [
    F('security', 'dist:phone', 'index.js#phone#0a1b2c3d'),
    F('security', 'dist:phone', 'index.js#phone#99999999'),
    F('security', 'dist:email', 'index.js#email#12345678'),
    F('security', 'dist:phone', 'other.js#phone#0a1b2c3d'),
  ];
  const sec = (allow) => runCheck(cfg(allow), fake({ security: hits() }), '/r').stages.find((s) => s.name === 'security');
  let s = sec([{ rule: 'dist:phone', item: 'index.js#phone#0a1b2c3d', reason: 'r' }]);
  assert.deepEqual(s.allowed.map((f) => f.item), ['index.js#phone#0a1b2c3d']);
  s = sec([{ rule: 'dist:phone', item: 'index.js#phone', reason: 'r' }]);
  assert.deepEqual(s.allowed.map((f) => f.item), ['index.js#phone#0a1b2c3d', 'index.js#phone#99999999']);
  assert.deepEqual(s.findings.map((f) => f.item), ['index.js#email#12345678', 'other.js#phone#0a1b2c3d']);
  // A prefix that is not <file>#<rule> matches nothing.
  assert.equal(sec([{ rule: 'dist:phone', item: 'index.js', reason: 'r' }]).allowed.length, 0);
  assert.equal(sec([{ rule: 'dist:phone', item: 'index.js#pho', reason: 'r' }]).allowed.length, 0);
});

test('config: allow entry without reason makes loadConfig throw code 2', () => {
  const root = mkdtempSync(join(tmpdir(), 'builder-pl-'));
  mkdirSync(join(root, 'components', 'acme'), { recursive: true });
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'package.json'), '{}');
  writeFileSync(join(root, 'components', 'acme', 'builder.json'), JSON.stringify({ source: 'src', allow: [{ rule: 'r', item: 'i' }] }));
  assert.throws(() => loadConfig(root, 'acme'), (e) => e.code === 2);
});

test('report: deterministic and value-free', () => {
  const res = {
    ok: false,
    stages: [
      { name: 'technical', findings: [F('technical', 'zeta', 'b'), F('technical', 'alpha', 'z'), F('technical', 'alpha', 'a')] },
      { name: 'source', findings: [F('source', 'script-failed', 'lint', { message: 'bad\u001b[31m' })] },
    ],
  };
  const a = renderReport(res, { json: false });
  assert.equal(a, renderReport(res, { json: false }));
  const lines = a.split('\n');
  assert.equal(lines[0], 'FAIL source (1)');
  assert.ok(!a.includes('\u001b'));
  const order = ['technical alpha a', 'technical alpha z', 'technical zeta b'].map((s) => a.indexOf(s));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2]);
  assert.ok(a.indexOf('source script-failed') < order[0]);
  assert.deepEqual(Object.keys(JSON.parse(renderReport(res, { json: true }))), ['ok', 'stages']);
});

test('cli: check exits 1 on failure and 0 on pass, --json is parseable', async () => {
  const root = mkdtempSync(join(tmpdir(), 'builder-pl-'));
  mkdirSync(join(root, 'components', 'acme'), { recursive: true });
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'package.json'), '{}');
  writeFileSync(join(root, 'components', 'acme', 'builder.json'), JSON.stringify({ source: 'src' }));
  const bad = await run(['check', 'acme', '--json'], { repoRoot: root, ...fake({ source: [F('source', 'script-failed', 'lint')] }) });
  assert.equal(bad.code, 1);
  assert.equal(JSON.parse(bad.text).ok, false);
  const good = await run(['check', 'acme'], { repoRoot: root, ...fake() });
  assert.equal(good.code, 0);
  assert.match(good.text, /^PASS source \(0\)/);
});

test('pipeline: a throwing verify check becomes check-crashed and the rest still run', () => {
  const d = fake({ technical: [F('technical', 'x', 'action:a')] });
  d.stages.security = () => {
    throw new TypeError('secret-value-in-message');
  };
  const r = runCheck(cfg(), d, '/r');
  assert.equal(r.ok, false);
  const sec = r.stages.find((s) => s.name === 'security');
  assert.equal(sec.findings.length, 1);
  assert.equal(sec.findings[0].rule, 'check-crashed');
  assert.ok(sec.findings[0].message.includes('security') && sec.findings[0].message.includes('TypeError'));
  assert.ok(!sec.findings[0].message.includes('secret-value'));
  assert.deepEqual(r.stages.map((s) => s.name), ['source', 'build', 'technical', 'security', 'declarations', 'metadata', 'probes']);
  assert.ok(d.calls.includes('probes'));
});

test('pipeline: malformed allow.json is a BuilderError code 2 before any verify check', () => {
  const dir = mkdtempSync(join(tmpdir(), 'builder-pl-'));
  writeFileSync(join(dir, 'allow.json'), '{ nope');
  const d = fake();
  assert.throws(() => runCheck({ ...cfg(), dir }, d, '/r'), (e) => e.name === 'BuilderError' && e.code === 2);
  for (const n of ['technical', 'security', 'declarations', 'metadata', 'probes']) assert.ok(!d.calls.includes(n));
});
