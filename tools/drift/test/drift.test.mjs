import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { compare } from '../lib/compare.mjs';
import { run } from '../drift.mjs';

const FIX = fileURLToPath(new URL('../fixtures/', import.meta.url));
const BASELINE = join(FIX, 'baseline.yml');
const base = () => YAML.parse(readFileSync(BASELINE, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'drift-'));
const writeDraft = (doc) => {
  const p = join(tmp(), 'draft.yml');
  writeFileSync(p, YAML.stringify(doc));
  return p;
};
/** A spawn that answers prism's export with the given YAML text, as `--format json` does. */
const prismSpawn = (yamlText, calls = []) => (cmd, args) => {
  calls.push(args);
  return { status: 0, stdout: JSON.stringify({ definition: yamlText }), stderr: '' };
};

test('compare: equal documents → no differences', () => {
  assert.deepEqual(compare(base(), base()), { differences: [], ignored: [] });
});

test('compare: a changed value is reported by path, flow and step names, never by value', () => {
  const draft = base();
  draft.flows[0].steps[1].inputs.code.value = 'module.exports = async () => ({ data: 2 });';
  const { differences } = compare(base(), draft);
  assert.deepEqual(differences, [{ path: 'flows[0 "First Flow"].steps[1 "Build Body"].inputs.code.value', kind: 'changed' }]);
  assert.ok(!JSON.stringify(differences).includes('data: 2'));
});

test('compare: added and removed keys and array items', () => {
  const draft = base();
  draft.flows[0].steps.push({ name: 'Extra', action: { component: { key: 'code', version: 11 } } });
  delete draft.requiredConfigVars[0].defaultValue;
  draft.description = 'new';
  const { differences } = compare(base(), draft);
  assert.deepEqual(differences, [
    { path: 'description', kind: 'added' },
    { path: 'flows[0 "First Flow"].steps[2 "Extra"]', kind: 'added' },
    { path: 'requiredConfigVars[0 "Api Key"].defaultValue', kind: 'removed' },
  ]);
});

test('compare: a type change (object ↔ value) is one difference', () => {
  const draft = base();
  draft.flows[0].steps[1].inputs.code = 'text';
  assert.deepEqual(compare(base(), draft).differences, [
    { path: 'flows[0 "First Flow"].steps[1 "Build Body"].inputs.code', kind: 'changed' },
  ]);
});

test('compare: ignored paths are listed apart, with both values', () => {
  const draft = base();
  draft.configuration.instance.version = '00000000-0000-4000-8000-000000000002';
  assert.deepEqual(compare(base(), draft, { ignore: ['configuration.instance.version'] }), {
    differences: [],
    ignored: [{ path: 'configuration.instance.version', baseline: '00000000-0000-4000-8000-000000000001', draft: '00000000-0000-4000-8000-000000000002' }],
  });
});

test('cli: --help exits 0', async () => {
  const r = await run(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.text, /Usage/);
});

test('cli: usage errors exit 2', async () => {
  assert.equal((await run([])).code, 2);
  assert.equal((await run(['--baseline', BASELINE])).code, 2, 'needs --draft or --integration');
  assert.equal((await run(['--baseline', BASELINE, '--integration', 'X'])).code, 2, '--integration needs --profile');
  assert.equal((await run(['--baseline', BASELINE, '--draft', BASELINE, '--integration', 'X', '--profile', 'p'])).code, 2, 'one source only');
  assert.equal((await run(['--baseline', BASELINE, '--draft', BASELINE, '--bogus'])).code, 2);
  assert.equal((await run(['--baseline', join(FIX, 'missing.yml'), '--draft', BASELINE])).code, 2);
});

test('cli: same draft → exit 0; the default ignore reports the moved reference', async () => {
  const draft = base();
  draft.configuration.instance.version = '00000000-0000-4000-8000-000000000002';
  const r = await run(['--baseline', BASELINE, '--draft', writeDraft(draft)]);
  assert.equal(r.code, 0);
  assert.match(r.text, /no drift/);
  assert.match(r.text, /configuration\.instance\.version: 00000000-0000-4000-8000-000000000001 → 00000000-0000-4000-8000-000000000002/);
});

test('cli: a designer edit → exit 1 with the path, not the value', async () => {
  const draft = base();
  draft.requiredConfigVars[0].defaultValue = 'someone@customer.example.org';
  const r = await run(['--baseline', BASELINE, '--draft', writeDraft(draft)]);
  assert.equal(r.code, 1);
  assert.match(r.text, /~ requiredConfigVars\[0 "Api Key"\]\.defaultValue/);
  assert.ok(!r.text.includes('someone@'));
});

test('cli: --json', async () => {
  const draft = base();
  draft.name = 'Renamed';
  const r = await run(['--baseline', BASELINE, '--draft', writeDraft(draft), '--json']);
  assert.equal(r.code, 1);
  assert.deepEqual(JSON.parse(r.text), {
    drift: true,
    differences: [{ path: 'name', kind: 'changed' }],
    truncated: 0,
    ignored: [],
  });
});

test('cli: --max caps the listed differences and says how many were left out', async () => {
  const draft = base();
  draft.name = 'A';
  draft.description = 'B';
  draft.labels = ['C'];
  const r = await run(['--baseline', BASELINE, '--draft', writeDraft(draft), '--max', '1', '--json']);
  const out = JSON.parse(r.text);
  assert.equal(out.differences.length, 1);
  assert.equal(out.truncated, 2);
});

test('cli: --integration exports the draft read-only through the pinned prism and unwraps it', async () => {
  const calls = [];
  const yamlText = readFileSync(BASELINE, 'utf8');
  const r = await run(['--baseline', BASELINE, '--integration', 'SW50ZWdyYXRpb246eA==', '--profile', 'dev'], { spawn: prismSpawn(yamlText, calls) });
  assert.equal(r.code, 0);
  const args = calls[0];
  assert.ok(args.includes('export') && args.includes('SW50ZWdyYXRpb246eA==') && args.includes('--read-only'));
  assert.deepEqual(args.slice(args.indexOf('--profile'), args.indexOf('--profile') + 2), ['--profile', 'dev']);
});

test('cli: --write-draft saves the exported draft (only with --integration)', async () => {
  const yamlText = readFileSync(BASELINE, 'utf8');
  const out = join(tmp(), 'export.yml');
  const r = await run(['--baseline', BASELINE, '--integration', 'X', '--profile', 'dev', '--write-draft', out], { spawn: prismSpawn(yamlText) });
  assert.equal(r.code, 0);
  assert.equal(readFileSync(out, 'utf8'), yamlText);
  assert.equal((await run(['--baseline', BASELINE, '--draft', BASELINE, '--write-draft', out])).code, 2);
});

test('cli: --write-draft writes even when the draft drifted, so it can be inspected', async () => {
  const doc = base();
  doc.name = 'Changed';
  const out = join(tmp(), 'export.yml');
  const r = await run(['--baseline', BASELINE, '--integration', 'X', '--profile', 'dev', '--write-draft', out], { spawn: prismSpawn(YAML.stringify(doc)) });
  assert.equal(r.code, 1);
  assert.ok(existsSync(out));
});

test('cli: prism failures and unexpected output exit 2', async () => {
  const failing = () => ({ status: 1, stdout: '', stderr: 'Not authenticated' });
  const r1 = await run(['--baseline', BASELINE, '--integration', 'X', '--profile', 'dev'], { spawn: failing });
  assert.equal(r1.code, 2);
  assert.match(r1.text, /Not authenticated/);
  const odd = () => ({ status: 0, stdout: '{"other":1}', stderr: '' });
  assert.equal((await run(['--baseline', BASELINE, '--integration', 'X', '--profile', 'dev'], { spawn: odd })).code, 2);
});
