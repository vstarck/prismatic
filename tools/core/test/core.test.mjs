import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseModel, usersOf, dependenciesOf, varUsages } from '../model.mjs';
import { check, looksLikeSecret } from '../check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const coreDir = join(here, '..');
const SAMPLE = join(here, '..', '..', 'iview', 'test', 'fixtures', 'sample.yaml');
const model = () => parseModel(readFileSync(SAMPLE, 'utf8'), 'sample.yaml');

test('core stays browser-safe: no node: imports outside node.mjs', () => {
  for (const f of readdirSync(coreDir).filter((f) => f.endsWith('.mjs') && f !== 'node.mjs')) {
    const src = readFileSync(join(coreDir, f), 'utf8');
    assert.doesNotMatch(src, /from\s+['"]node:/, `${f} imports a node: module`);
  }
});

test('dependenciesOf / usersOf give direct lineage within a flow', () => {
  const m = model();
  const get = (id) => m.flows[0].all.find((s) => s.refId === id);
  const deps = dependenciesOf(get('getAcmeOrder'));
  assert.deepEqual(deps.steps.map((d) => d.step.refId), ['getOrderLines']);
  assert.deepEqual(deps.unresolved, []);
  assert.deepEqual(usersOf(get('getAcmeOrder')).map((u) => u.step.refId), ['orderExists', 'reportNotFound']);
});

test('varUsages covers steps, other config vars and pages', () => {
  const m = model();
  const u = varUsages(m, m.configVars.find((c) => c.key === 'Acme Connection'));
  assert.deepEqual(u.steps.map((s) => s.step.refId), ['getAcmeOrder']);
  assert.deepEqual(u.configVars.map((c) => c.configVar.key), ['Field Mapping']);
  assert.deepEqual(u.pages, ['Setup']);
});

test('check issues carry structured targets', () => {
  const m = parseModel(readFileSync(SAMPLE, 'utf8').replace('value: getAcmeOrder.results\n', 'value: nope.results\n'));
  const res = check(m);
  const ref = res.issues.find((i) => i.code === 'unresolved-reference');
  assert.deepEqual(ref.target, { flow: 1, step: 'reportNotFound' });
  const unused = res.issues.find((i) => i.code === 'unused-config-var' && i.target.configVar === 'Unused Setting');
  assert.deepEqual(unused.target, { configVar: 'Unused Setting' });
});

test('a loop depends on its last body step (loop result = array of its results)', () => {
  const m = model();
  const get = (id) => m.flows[0].all.find((s) => s.refId === id);
  assert.deepEqual(dependenciesOf(get('loopOverLines')).steps.map((d) => [d.step.refId, d.via]), [
    ['getOrderLines', ['input:items']],
    ['mapLine', ['loop-result']],
  ]);
  assert.deepEqual(usersOf(get('mapLine')).map((u) => u.step.refId), ['loopOverLines']);
});

test('scoped connections (useScopedConfigVar) are not flagged as missing from config pages', () => {
  const res = check(model());
  const flagged = res.issues.filter((i) => i.code === 'config-var-not-on-page').map((i) => i.target.configVar);
  assert.ok(!flagged.includes('Shared Mailer Connection'));
  assert.ok(flagged.includes('Unused Setting'));
});

test('possible-secret: real-looking connection values are flagged, placeholders and URLs are not', () => {
  assert.equal(looksLikeSecret('SUPER_SECRET_VALUE'), false);
  assert.equal(looksLikeSecret('<your key here>'), false);
  assert.equal(looksLikeSecret('https://example.com/oauth/token'), false);
  assert.equal(looksLikeSecret('short1A'), false);
  assert.equal(looksLikeSecret('aB3dE5fG7hJ9kL1mN3pQ5rS7'), true);
  const src = readFileSync(SAMPLE, 'utf8').replace('value: SUPER_SECRET_VALUE', 'value: aB3dE5fG7hJ9kL1mN3pQ5rS7tU9');
  const issues = check(parseModel(src)).issues.filter((i) => i.code === 'possible-secret');
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0].target, { configVar: 'Acme Connection' });
  assert.doesNotMatch(issues[0].message, /aB3dE5/); // never echo the value
});
