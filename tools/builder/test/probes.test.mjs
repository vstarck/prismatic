import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { containsCanary, runProbes } from '../lib/checks/probes.mjs';
import { loadDefinition } from '../lib/definition.mjs';

const FIXTURES = fileURLToPath(new URL('../fixtures/', import.meta.url));
const DIST = join(FIXTURES, 'bundle-acme', 'dist');
const DIR = join(FIXTURES, 'repo', 'components', 'acme');
const DEF = loadDefinition(DIST, process.execPath, { spawn: spawnSync });

const config = (dir = DIR) => ({ key: 'acme', dir, source: tmpdir(), orgs: {}, surface: { actions: [], dataSources: [], triggers: [] }, hooks: [] });
const only = (...keys) => ({ ...DEF, actions: Object.fromEntries(keys.map((k) => [k, DEF.actions[k]])), dataSources: {}, triggers: {} });

/** Runs the probes through a spawn that records every job, so the test can learn the canaries it must not see. */
function probe(ship, dir = DIR) {
  const jobs = [];
  const spawn = (cmd, args, opts) => {
    jobs.push(opts.input);
    return spawnSync(cmd, args, opts);
  };
  const findings = runProbes({ config: config(dir), ship, shipDist: DIST, nodePath: process.execPath, deps: { spawn } });
  const canaries = new Set(jobs.flatMap((j) => j.match(/[0-9a-f]{32,}/g) ?? []));
  const json = JSON.stringify(findings);
  for (const c of canaries) assert.ok(!json.includes(c), 'no finding holds a canary');
  return { findings, jobs, canaries };
}
const rules = (findings) => findings.map((f) => `${f.rule}@${f.item}`).sort();

test('containsCanary: encoded variants', () => {
  const c = 'a3f9c2e1d4b5a6f7e8d9c0b1a2f3e4d5';
  assert.equal(containsCanary(`token=${c};`, c), true, 'raw');
  assert.equal(containsCanary(JSON.stringify({ v: `"${c}\n` }).slice(1, -1), c), true, 'JSON-escaped');
  assert.equal(containsCanary(`Basic ${Buffer.from(`user:${c}`).toString('base64')}`, c), true, 'base64 user:c');
  assert.equal(containsCanary(Buffer.from(`x:${c}`).toString('base64'), c), true, 'base64 x:c');
  assert.equal(containsCanary(Buffer.from(`${c}:x`).toString('base64'), c), true, 'base64 c:x');
  assert.equal(containsCanary(Buffer.from(c).toString('base64'), c), true, 'base64 c');
  assert.equal(containsCanary(`q=${encodeURIComponent(`${c} ok`)}`, c), true, 'URL-encoded');
  const odd = 'pii+canary/é ok';
  assert.equal(containsCanary(`q=${encodeURIComponent(odd)}`, odd), true, 'URL-encoded, non-alphanumeric');
  assert.equal(containsCanary(JSON.stringify(odd), odd), true, 'JSON, non-ASCII');
  assert.equal(containsCanary('nothing to see here: 0123456789abcdef', c), false, 'unrelated');
  assert.equal(containsCanary('', c), false, 'empty');
});

test('probe: clean action passes', () => {
  const { findings, jobs, canaries } = probe(only('probeClean'));
  assert.deepEqual(findings, []);
  assert.equal(jobs.length, 4, 'every case runs with debug off and on');
  assert.ok(canaries.size >= 2, 'credential and personal-data canaries were sent');
});

test('probe: connection logged', () => {
  const { findings } = probe(only('probeLogsConnection'));
  assert.deepEqual(rules(findings), ['credential-in-logs@action:probeLogsConnection']);
  assert.equal(findings[0].stage, 'visibility');
});

test('probe: debug body logging is caught', () => {
  const { findings, jobs } = probe(only('probeDebugBody'));
  assert.equal(jobs.length, 4, 'each case runs with debug off and on');
  assert.deepEqual(rules(findings), ['pii-in-console@action:probeDebugBody']);
  assert.match(findings[0].message, /debug on/);
});

test('probe: unmocked request fails, no network', () => {
  const t0 = Date.now();
  const { findings } = probe(only('probeUnmocked'));
  assert.ok(Date.now() - t0 < 5000, 'completes in under 5 s');
  const r = rules(findings);
  assert.ok(r.includes('probe-unmatched-http@action:probeUnmocked'), r.join(', '));
  assert.ok(r.includes('probe-unexpected-outcome@action:probeUnmocked'), 'the success case could not succeed');
  assert.ok(!r.some((x) => x.startsWith('probe-crashed')));
});

test('probe: missing and incomplete probes', () => {
  const { findings, jobs } = probe(only('ping', 'getThing'));
  assert.deepEqual(rules(findings), ['probe-incomplete@action:getThing', 'probe-missing@action:ping']);
  assert.equal(findings.find((f) => f.rule === 'probe-missing').file, 'components/acme/probes/action.ping.json');
  assert.equal(jobs.length, 0, 'nothing runs without a complete probe');
});

test('probe: crash and malformed probe file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'probe-'));
  const repoDir = join(dir, 'components', 'acme');
  const probes = join(repoDir, 'probes');
  spawnSync('mkdir', ['-p', probes]);
  writeFileSync(join(probes, 'action.probeClean.json'), '{ not json');
  let f = probe(only('probeClean'), repoDir).findings;
  assert.deepEqual(rules(f), ['probe-invalid@action:probeClean']);

  const ok = { connection: { key: 'acmeApiKey', values: { baseUrl: 'https://api.example.test' } }, cases: [{ name: 's', expect: 'success', inputs: { id: 'a' } }, { name: 'e', expect: 'error', inputs: { id: 'b' } }] };
  writeFileSync(join(probes, 'action.probeClean.json'), JSON.stringify(ok));
  const crash = { spawn: () => ({ status: 1, stdout: 'garbage', stderr: '' }) };
  f = runProbes({ config: config(repoDir), ship: only('probeClean'), shipDist: DIST, nodePath: process.execPath, deps: crash });
  assert.deepEqual(rules(f), ['probe-crashed@action:probeClean']);

  writeFileSync(join(probes, 'action.probeClean.json'), JSON.stringify({ ...ok, connection: { key: 'nope', values: {} } }));
  assert.deepEqual(rules(probe(only('probeClean'), repoDir).findings), ['probe-invalid@action:probeClean']);
});

test('probe: stray stdout and stderr are scanned as console', () => {
  const dist = mkdtempSync(join(tmpdir(), 'probe-dist-'));
  writeFileSync(
    join(dist, 'index.js'),
    `exports.default = { key: 'acme', connections: [], actions: { a: { key: 'a', inputs: [{ key: 'q', type: 'string' }], perform: async (c, p) => {
      process.stdout.write('stray ' + p.q + '\\n'); process.stderr.write(Buffer.from(p.q).toString('base64') + '\\n'); return { data: 1 };
    } } }, dataSources: {}, triggers: {} };\n`,
  );
  const dir = mkdtempSync(join(tmpdir(), 'probe-'));
  const repoDir = join(dir, 'components', 'acme');
  spawnSync('mkdir', ['-p', join(repoDir, 'probes')]);
  const cases = [{ name: 's', expect: 'success', inputs: { q: '{{PII}}' } }, { name: 'e', expect: 'error', inputs: { q: 'none' } }];
  writeFileSync(join(repoDir, 'probes', 'action.a.json'), JSON.stringify({ cases }));
  const ship = { key: 'acme', connections: [], actions: { a: { key: 'a', inputs: [{ key: 'q', type: 'string' }] } }, dataSources: {}, triggers: {} };
  const f = runProbes({ config: config(repoDir), ship, shipDist: dist, nodePath: process.execPath, deps: { spawn: spawnSync } });
  assert.deepEqual(rules(f), ['pii-in-console@action:a', 'probe-unexpected-outcome@action:a']);
});

test('probe: requests never reach a real listener (fetch and node:http)', async () => {
  // A listener in a separate process (spawnSync blocks this one) records any connection it receives.
  const { spawn } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'probe-net-'));
  const hits = join(dir, 'hits');
  const server = spawn(process.execPath, ['-e', `
    const s = require('node:net').createServer((c) => { require('node:fs').appendFileSync(${JSON.stringify(hits)}, 'hit\\n'); c.destroy(); });
    s.listen(0, '127.0.0.1', () => console.log(s.address().port));`]);
  try {
    const port = await new Promise((ok) => server.stdout.once('data', (d) => ok(Number(String(d).trim()))));
    const dist = join(dir, 'dist');
    spawnSync('mkdir', ['-p', dist]);
    writeFileSync(join(dist, 'index.js'), `const http = require('node:http');
      const viaHttp = () => new Promise((ok, ko) => http.get('http://127.0.0.1:${port}/x', (r) => { r.resume(); r.on('end', ok); }).on('error', ko));
      exports.default = { key: 'acme', connections: [], actions: { a: { key: 'a', inputs: [], perform: async () => {
        const r = await Promise.allSettled([fetch('http://127.0.0.1:${port}/y'), viaHttp()]);
        if (r.some((x) => x.status === 'rejected' || !x.value.ok)) throw new Error('blocked');
        return { data: 1 };
      } } }, dataSources: {}, triggers: {} };\n`);
    const repoDir = join(dir, 'components', 'acme');
    spawnSync('mkdir', ['-p', join(repoDir, 'probes')]);
    const cases = [{ name: 's', expect: 'success' }, { name: 'e', expect: 'error' }];
    writeFileSync(join(repoDir, 'probes', 'action.a.json'), JSON.stringify({ cases }));
    const ship = { key: 'acme', connections: [], actions: { a: { key: 'a', inputs: [] } }, dataSources: {}, triggers: {} };
    const f = runProbes({ config: config(repoDir), ship, shipDist: dist, nodePath: process.execPath, deps: { spawn: spawnSync } });
    assert.deepEqual(rules(f), ['probe-unexpected-outcome@action:a', 'probe-unmatched-http@action:a']);
    await new Promise((ok) => setTimeout(ok, 200));
    let got = '';
    try { got = (await import('node:fs')).readFileSync(hits, 'utf8'); } catch { /* no hits file: nothing connected */ }
    assert.equal(got, '', 'no connection reached the listener');
  } finally {
    server.kill();
  }
});

const single = (key) => {
  const { findings } = probe(only(key));
  return { findings, r: rules(findings) };
};

test('probe: Spectral debug mode (globalDebug) is switched on in a second run', () => {
  const { findings, r } = single('probeSpectralDebug');
  assert.deepEqual(r, ['pii-in-logs@action:probeSpectralDebug']);
  assert.match(findings[0].message, /debug on/);
});

test('probe: credential in result is caught, also inside a Buffer', () => {
  assert.deepEqual(single('probeResultLeak').r, ['credential-in-result@action:probeResultLeak']);
  assert.deepEqual(single('probeBufferResult').r, ['credential-in-result@action:probeBufferResult']);
});

test('probe: credential and personal data in the error message are caught', () => {
  assert.deepEqual(single('probeErrorCredential').r, ['credential-in-error@action:probeErrorCredential']);
  assert.deepEqual(single('probeErrorPii').r, ['pii-in-error@action:probeErrorPii']);
});

test('probe: credential in error properties (clean message) is caught', () => {
  assert.deepEqual(single('probeErrorDetail').r, ['credential-in-error@action:probeErrorDetail']);
});

test('probe: logging after perform resolves is captured', () => {
  assert.deepEqual(single('probeLateLog').r, ['credential-in-logs@action:probeLateLog']);
});

test('probe: the child does not inherit the parent environment', () => {
  process.env.BUILDER_PROBE_ENV_MARKER = 'present';
  try {
    assert.deepEqual(single('probeEnv').r, []);
  } finally {
    delete process.env.BUILDER_PROBE_ENV_MARKER;
  }
});

// Trigger probes with a `prepare` hook: the payload is signed with the canary credential inside the probe run.
const signedOnly = () => ({ ...DEF, actions: {}, dataSources: {}, triggers: { probeSigned: DEF.triggers.probeSigned } });
const probeDirWith = (mutate) => {
  const dir = mkdtempSync(join(tmpdir(), 'probe-prepare-'));
  const repoDir = join(dir, 'components', 'acme');
  const probes = join(repoDir, 'probes');
  spawnSync('mkdir', ['-p', probes]);
  const file = JSON.parse(readFileSync(join(DIR, 'probes', 'trigger.probeSigned.json'), 'utf8'));
  writeFileSync(join(probes, 'sign.prepare.mjs'), readFileSync(join(DIR, 'probes', 'sign.prepare.mjs')));
  writeFileSync(join(probes, 'throws.prepare.mjs'), `export default () => { throw new Error('prepare blew up'); };\n`);
  writeFileSync(join(probes, 'trigger.probeSigned.json'), JSON.stringify(mutate(file)));
  return repoDir;
};

test('probe: prepare signs a trigger payload with the canary credential', () => {
  const { findings, jobs } = probe(signedOnly());
  assert.deepEqual(findings, []);
  assert.equal(jobs.length, 4, 'every case runs with debug off and on');
  for (const j of jobs) assert.ok(JSON.parse(j).prepare, 'the job names the prepare hook');
});

test("probe: without prepare the signed trigger's success case fails", () => {
  const repoDir = probeDirWith(({ prepare, ...rest }) => rest);
  assert.deepEqual(rules(probe(signedOnly(), repoDir).findings), ['probe-unexpected-outcome@trigger:probeSigned']);
});

test('probe: prepare outside the component folder is invalid', () => {
  const repoDir = probeDirWith((f) => ({ ...f, prepare: '../../outside.mjs' }));
  assert.deepEqual(rules(probe(signedOnly(), repoDir).findings), ['probe-invalid@trigger:probeSigned']);
});

test('probe: a throwing prepare is a crash, not an error outcome', () => {
  const repoDir = probeDirWith((f) => ({ ...f, prepare: 'probes/throws.prepare.mjs' }));
  const { findings, canaries } = probe(signedOnly(), repoDir);
  assert.deepEqual(rules(findings), ['probe-crashed@trigger:probeSigned']);
  assert.match(findings[0].message, /prepare/);
  for (const c of canaries) assert.ok(!findings[0].message.includes(c));
});
