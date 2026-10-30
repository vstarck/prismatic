import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { listExports, readExport, readNotes, applyNotesOp, resolveExport, notesPathFor, resolveEditorTarget, isExport } from '../server/api.mjs';
import { prismaticApi } from '../server/plugin.mjs';

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'viewer-api-'));
  mkdirSync(join(root, 'examples', 'acme'), { recursive: true });
  mkdirSync(join(root, 'integrations'), { recursive: true });
  mkdirSync(join(root, 'secret'), { recursive: true });
  writeFileSync(join(root, 'examples', 'acme', 'one.yaml'), 'name: One\nflows: []\n');
  writeFileSync(join(root, 'examples', 'acme', 'one.review.yaml'), 'version: 1\nnotes: []\n');
  writeFileSync(join(root, 'secret', 'x.yaml'), 'name: X\n');
  return { repoRoot: root, roots: ['examples', 'integrations'] };
}

test('listExports finds exports under roots and skips review files', () => {
  const cfg = repo();
  const files = listExports(cfg);
  assert.deepEqual(files.map((f) => f.path), ['examples/acme/one.yaml']);
  assert.equal(files[0].openNotes, 0);
});

test('paths are confined to the allowed roots and to exports', () => {
  const cfg = repo();
  assert.throws(() => resolveExport(cfg, 'secret/x.yaml'), /outside allowed roots/);
  assert.throws(() => resolveExport(cfg, 'examples/../secret/x.yaml'), /outside allowed roots/);
  assert.throws(() => resolveExport(cfg, '/etc/passwd'), /outside allowed roots/);
  assert.throws(() => resolveExport(cfg, 'examples/acme/one.review.yaml'), /Not an integration export/);
  assert.equal(readExport(cfg, 'examples/acme/one.yaml').text, 'name: One\nflows: []\n');
});

test('notes: add, update, delete with read-modify-write', () => {
  const cfg = repo();
  const p = 'examples/acme/one.yaml';
  const now = new Date('2026-10-29T18:00:00Z');
  let r = applyNotesOp(cfg, p, { op: 'add', note: { flow: 'Main', step: 'getOrder', text: 'Why no retry?', author: 'val' } }, now);
  assert.equal(r.notes.length, 1);
  const id = r.notes[0].id;
  assert.match(id, /^20261029-[0-9a-f]{6}$/);

  // Someone else (an agent) appends a note directly on disk; our next op must keep it.
  const abs = notesPathFor(join(cfg.repoRoot, p));
  const disk = parse(readFileSync(abs, 'utf8'));
  disk.notes.push({ id: 'agent-1', flow: 'Main', status: 'open', author: 'agent', created: now.toISOString(), text: 'Flow-level note' });
  writeFileSync(abs, JSON.stringify(disk)); // JSON is valid YAML

  r = applyNotesOp(cfg, p, { op: 'update', id, patch: { status: 'resolved' } }, now);
  assert.deepEqual(r.notes.map((n) => [n.id, n.status]), [[id, 'resolved'], ['agent-1', 'open']]);

  r = applyNotesOp(cfg, p, { op: 'delete', id: 'agent-1' }, now);
  assert.equal(r.notes.length, 1);

  const text = readFileSync(abs, 'utf8');
  assert.match(text, /^# Review notes for one\.yaml/);
  assert.match(text, /step: getOrder/);
  assert.equal(readNotes(cfg, p).notes[0].status, 'resolved');
});

test('notes: invalid input is rejected and nothing is written', () => {
  const cfg = repo();
  const p = 'integrations/new.yaml';
  writeFileSync(join(cfg.repoRoot, p), 'name: New\n');
  assert.throws(() => applyNotesOp(cfg, p, { op: 'add', note: { flow: 'Main', text: '  ' } }), /text is required/);
  assert.throws(() => applyNotesOp(cfg, p, { op: 'add', note: { text: 'x' } }), /flow/);
  assert.throws(() => applyNotesOp(cfg, p, { op: 'nope' }), /op must be/);
  assert.equal(existsSync(join(cfg.repoRoot, 'integrations/new.review.yaml')), false);
});

// ---------------------------------------------------------------- security

test('responses carry no absolute paths', () => {
  const cfg = repo();
  assert.equal('abs' in readExport(cfg, 'examples/acme/one.yaml'), false);
  assert.equal('abs' in listExports(cfg)[0], false);
});

test('symlinks are refused: linked export, linked folder, linked notes sidecar', () => {
  const cfg = repo();
  const outside = mkdtempSync(join(tmpdir(), 'viewer-outside-'));
  writeFileSync(join(outside, 'creds.yaml'), 'name: Outside\n');
  symlinkSync(join(outside, 'creds.yaml'), join(cfg.repoRoot, 'examples', 'link.yaml'));
  symlinkSync(outside, join(cfg.repoRoot, 'examples', 'evil'));
  assert.throws(() => readExport(cfg, 'examples/link.yaml'), /Symlinks/);
  assert.throws(() => readExport(cfg, 'examples/evil/creds.yaml'), /Symlinks/);
  assert.throws(() => applyNotesOp(cfg, 'examples/evil/creds.yaml', { op: 'add', note: { flow: 'x', text: 'y' } }), /Symlinks/);
  assert.equal(existsSync(join(outside, 'creds.review.yaml')), false);
  assert.deepEqual(listExports(cfg).map((f) => f.path), ['examples/acme/one.yaml']); // links not listed

  writeFileSync(join(cfg.repoRoot, 'examples', 'acme', 'two.yaml'), 'name: Two\n');
  symlinkSync(join(outside, 'creds.yaml'), join(cfg.repoRoot, 'examples', 'acme', 'two.review.yaml'));
  assert.throws(() => readNotes(cfg, 'examples/acme/two.yaml'), /Symlinks/);
});

test('notes for a missing export are refused (no orphan sidecars)', () => {
  const cfg = repo();
  assert.throws(() => applyNotesOp(cfg, 'integrations/guess/integration.yaml', { op: 'add', note: { flow: 'x', text: 'y' } }), /Not found/);
  assert.equal(existsSync(join(cfg.repoRoot, 'integrations', 'guess')), false);
});

test('review sidecars are recognized case-insensitively', () => {
  assert.equal(isExport('a/foo.Review.yaml'), false);
  assert.equal(isExport('a/foo.REVIEW.YAML'), false);
  assert.equal(isExport('a/foo.yml'), true);
});

test('open-in-editor targets are confined to the repo', () => {
  const cfg = repo();
  assert.match(resolveEditorTarget(cfg, 'examples/acme/one.yaml:12:1'), /examples\/acme\/one\.yaml:12:1$/);
  assert.throws(() => resolveEditorTarget(cfg, '/etc/hostname:1:1'), /inside the repo|Not found/);
  assert.throws(() => resolveEditorTarget(cfg, '../../etc/hostname'), /inside the repo|Not found/);
});

// The plugin's middlewares on a plain HTTP server (no Vite), to test the request guard.
async function serve(cfg) {
  const plugin = prismaticApi({ repoRoot: cfg.repoRoot, roots: cfg.roots, token: 't0ken' });
  const mounts = [];
  const fake = {
    middlewares: { use: (path, fn) => mounts.push([path, fn]) },
    watcher: { add() {}, on() {} },
    ws: { send() {} },
    config: { logger: { error() {} } },
  };
  plugin.configureServer(fake);
  const server = createServer((req, res) => {
    const m = mounts.find(([p]) => req.url.startsWith(p));
    if (!m) return res.writeHead(404).end();
    req.url = req.url.slice(m[0].length) || '/';
    m[1](req, res, () => res.writeHead(299).end(req.url)); // 299 = passed through to "Vite"
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const call = (method, path, { headers = {}, body } = {}) =>
    new Promise((ok, fail) => {
      const r = request({ host: '127.0.0.1', port: server.address().port, method, path, headers }, (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => ok({ status: res.statusCode, body: data, headers: res.headers }));
      });
      r.on('error', fail);
      if (body) r.write(body);
      r.end();
    });
  return { call, close: () => server.close(), html: plugin.transformIndexHtml('<head></head>') };
}

test('api guard: token required, cross-site refused, JSON-only POSTs (CSRF)', async () => {
  const cfg = repo();
  const s = await serve(cfg);
  try {
    assert.match(s.html, /<meta name="viewer-token" content="t0ken" \/>/);
    const p = '/api/notes?path=examples/acme/one.yaml';
    const note = JSON.stringify({ op: 'add', note: { flow: 'x', text: 'CSRF', author: 'attacker' } });
    assert.equal((await s.call('GET', '/api/files')).status, 403); // no token
    assert.equal((await s.call('GET', '/api/files', { headers: { 'x-viewer-token': 'wrong' } })).status, 403);
    // the CSRF shape: a cross-site text/plain POST
    assert.equal((await s.call('POST', p, { headers: { 'content-type': 'text/plain', 'sec-fetch-site': 'cross-site' }, body: note })).status, 403);
    assert.equal((await s.call('POST', p, { headers: { 'content-type': 'text/plain', 'x-viewer-token': 't0ken' }, body: note })).status, 415);
    assert.equal((await s.call('GET', '/api/files', { headers: { 'x-viewer-token': 't0ken', 'sec-fetch-site': 'same-site' } })).status, 403);
    assert.equal(readNotes(cfg, 'examples/acme/one.yaml').notes.length, 0);
    // the real client
    const ok = await s.call('POST', p, { headers: { 'content-type': 'application/json', 'x-viewer-token': 't0ken', 'sec-fetch-site': 'same-origin' }, body: note });
    assert.equal(ok.status, 200);
    assert.equal(readNotes(cfg, 'examples/acme/one.yaml').notes.length, 1);
    const big = await s.call('POST', p, { headers: { 'content-type': 'application/json', 'x-viewer-token': 't0ken' }, body: 'x'.repeat(1_100_000) }).catch(() => ({ status: 'reset' }));
    assert.ok(big.status === 413 || big.status === 'reset');
  } finally {
    s.close();
  }
});

test('open-in-editor: cross-site refused, outside-repo refused, vetted path passed to Vite', async () => {
  const cfg = repo();
  const s = await serve(cfg);
  try {
    const q = (f) => `/__open-in-editor?file=${encodeURIComponent(f)}`;
    assert.equal((await s.call('GET', q('examples/acme/one.yaml:3:1'), { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
    assert.equal((await s.call('GET', q('/etc/hostname'))).status === 299, false);
    const ok = await s.call('GET', q('examples/acme/one.yaml:3:1'), { headers: { 'sec-fetch-site': 'same-origin' } });
    assert.equal(ok.status, 299);
    assert.match(decodeURIComponent(ok.body), /\/examples\/acme\/one\.yaml:3:1$/);
  } finally {
    s.close();
  }
});
