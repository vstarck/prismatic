import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { listExports, readExport, readNotes, applyNotesOp, resolveExport, notesPathFor } from '../server/api.mjs';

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
