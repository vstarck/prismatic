import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { camelCase, scanCode } from '../../core/model.mjs';
import { load } from '../../core/node.mjs';
import { run } from '../iview.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SAMPLE = join(here, 'fixtures', 'sample.yaml');
const iv = (...args) => run([...args]);
const ivJson = (...args) => JSON.parse(run([...args, '--json']).text);

test('camelCase matches Prismatic step reference ids (observed, not lodash)', () => {
  assert.equal(camelCase('Build Credit Memo URL'), 'buildCreditMemoUrl');
  assert.equal(camelCase('Get TaxCode From QueryResult'), 'getTaxcodeFromQueryresult');
  assert.equal(camelCase('Is TaxCode Mapped?'), 'isTaxcodeMapped');
  assert.equal(camelCase('Build DealHub Callback On Error'), 'buildDealhubCallbackOnError');
  assert.equal(camelCase('Stop Execution 4'), 'stopExecution4');
  assert.equal(camelCase('Address Mapping (Optional)'), 'addressMappingOptional');
});

test('scanCode finds stepResults/configVars usages without false positives', () => {
  const code = `
    const a = stepResults.getOrder.results;
    const b = stepResults["Other Step"];
    const { x, y: z } = stepResults;
    const { notAStep } = stepResults.getOrder.results.body;
    const n = response.stepResults.nodes;
    const m = configVars["Field Mapping"]; const k = configVars.apiBase;`;
  const r = scanCode(code);
  assert.deepEqual(r.steps.sort(), ['Other Step', 'getOrder', 'x', 'y'].sort());
  assert.deepEqual(r.vars.sort(), ['Field Mapping', 'apiBase'].sort());
});

test('load builds flows, nested steps, addresses and line ranges', () => {
  const m = load(SAMPLE);
  assert.equal(m.flows.length, 2);
  const f1 = m.flows[0];
  assert.deepEqual(f1.all.map((s) => s.refId), ['orderCreatedTrigger', 'getOrderLines', 'getAcmeOrder', 'orderExists', 'loopOverLines', 'mapLine', 'reportNotFound']);
  const mapLine = f1.all.find((s) => s.refId === 'mapLine');
  assert.equal(mapLine.addr, '4.Found.1.1');
  assert.equal(mapLine.kind, 'code');
  const src = readFileSync(SAMPLE, 'utf8').split('\n');
  const [start, end] = mapLine.lines;
  assert.match(src.slice(start - 1, end).join('\n'), /name: Map Line/);
});

test('summary reports counts and passes check on a consistent file', () => {
  const s = ivJson('summary', SAMPLE);
  assert.equal(s.name, 'Sample Integration');
  assert.equal(s.flows[0].steps, 7);
  assert.equal(s.flows[0].codeSteps, 2);
  assert.equal(s.check.errors, 0);
});

test('check: clean file exits 0 and flags the unused config var', () => {
  const r = iv('check', SAMPLE);
  assert.equal(r.code, 0);
  assert.match(r.text, /unused-config-var\s+config var "Unused Setting"/);
  // empty configVar inputs are "not set", not an unknown var
  assert.doesNotMatch(r.text, /config var ""/);
  // code false positives must not be reported
  assert.doesNotMatch(r.text, /errorMessage|nodes/);
});

test('check: broken references and unknown flows are errors (exit 1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iview-'));
  const broken = join(dir, 'broken.yaml');
  writeFileSync(
    broken,
    readFileSync(SAMPLE, 'utf8')
      .replace('value: getAcmeOrder.results\n', 'value: getAcmeOrdr.results\n')
      .replace('value: Report Error\n', 'value: Report Errors\n')
      .replace('value: Field Mapping\n    name: Setup', 'value: Missing Var\n    name: Setup'),
  );
  const r = iv('check', broken);
  assert.equal(r.code, 1);
  assert.match(r.text, /unresolved-reference/);
  assert.match(r.text, /unknown-flow/);
  assert.match(r.text, /page-unknown-config-var/);
});

test('tree renders branches with conditions and loops', () => {
  const t = iv('tree', SAMPLE, '--flow', '1').text;
  assert.match(t, /\?4\s+orderExists\s+branch\/branchOnExpression/);
  assert.match(t, /\[Found\] when and\(exists\(ref:getAcmeOrder\.results\.data\)\)/);
  assert.match(t, /4\.Found\.1\.1 mapLine/);
  assert.match(t, /→ flow "Report Error"/);
});

test('step shows inputs compactly, dependencies and users', () => {
  const t = iv('step', SAMPLE, 'getAcmeOrder').text;
  assert.match(t, /connection = cv:"Acme Connection"/);
  assert.match(t, /id = ref:getOrderLines\.results\.data\.id/);
  assert.match(t, /headers = \[Content-Type: "application\/json"\]/);
  assert.match(t, /used by: orderExists \(input:conditions\), reportNotFound \(input:data\)/);
});

test('file argument may appear anywhere; selectors are case-insensitive', () => {
  assert.equal(iv('step', 'GET ACME ORDER', SAMPLE).code, 0);
  assert.match(iv(SAMPLE).text, /^Sample Integration/);
});

test('ambiguous or missing selectors throw usage errors', () => {
  assert.throws(() => iv('step', SAMPLE, 'zzz'), /No step matches/);
  assert.throws(() => iv('tree', SAMPLE, '--flow', '9'), /No flow #9/);
});

test('code prints unescaped JavaScript', () => {
  const t = iv('code', SAMPLE, 'getOrderLines').text;
  assert.match(t, /^\/\/ getOrderLines/);
  assert.match(t, /const mapping = configVars\["Field Mapping"\];/);
  assert.match(iv('code', SAMPLE, '--var', 'field mapping').text, /schema/);
});

test('vars masks connection inputs unless --reveal', () => {
  const masked = iv('vars', SAMPLE, 'Acme Connection').text;
  assert.doesNotMatch(masked, /SUPER_SECRET_VALUE/);
  assert.match(masked, /<masked, 18 chars>/);
  assert.match(iv('vars', SAMPLE, 'Acme Connection', '--reveal').text, /SUPER_SECRET_VALUE/);
  assert.doesNotMatch(iv('find', SAMPLE, 'SUPER_SECRET').text, /SUPER_SECRET_VALUE/);
});

test('find searches names, inputs and code with locations', () => {
  const r = ivJson('find', SAMPLE, 'field mapping');
  assert.ok(r.hits.some((h) => h.step === 'getOrderLines' && h.field === 'code:2'));
  assert.ok(r.hits.some((h) => h.configVar === 'Field Mapping' && h.field === 'key'));
});

test('get prints the original YAML slice for a path', () => {
  const t = iv('get', SAMPLE, 'flows[1].steps.0').text;
  assert.match(t, /^# flows\[1\]\.steps\[0\]\s+L\d+-\d+/);
  assert.match(t, /name: Report Error Trigger/);
});

test('extract-code writes one file per code block plus an index', () => {
  const out = mkdtempSync(join(tmpdir(), 'iview-code-'));
  iv('extract-code', SAMPLE, '--out', out);
  const index = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
  assert.equal(index.files.length, 4); // 3 code steps + 1 jsonForm config var
  for (const f of index.files) assert.ok(existsSync(join(out, f.file)), f.file);
  assert.match(readFileSync(join(out, 'flows/01-order-created/4_Found_1_1-mapLine.js'), 'utf8'), /^\/\/ GENERATED by iview/);
});

// ---------------------------------------------------------------- secrets in output

const PEM_BODY = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7Zq3x';
const pemBlock = (indent) =>
  ['|', ['-----BEGIN ', 'PRIVATE KEY-----'].join(''), PEM_BODY, PEM_BODY, ['-----END ', 'PRIVATE KEY-----'].join('')]
    .map((l, i) => (i ? ' '.repeat(indent) + l : l))
    .join('\n');

function withSecret() {
  const dir = mkdtempSync(join(tmpdir(), 'iview-secret-'));
  const file = join(dir, 'x.yaml');
  writeFileSync(file, readFileSync(SAMPLE, 'utf8').replace('value: SUPER_SECRET_VALUE', `value: ${pemBlock(10)}`));
  return file;
}

test('get masks connection inputs and credential-shaped values unless --reveal (text and JSON)', () => {
  const file = withSecret();
  const masked = iv('get', file, 'requiredConfigVars').text;
  assert.ok(!masked.includes(PEM_BODY));
  assert.match(masked, /<masked, \d+ chars>/);
  assert.ok(!JSON.stringify(ivJson('get', file, 'requiredConfigVars.0')).includes(PEM_BODY));
  assert.ok(iv('get', file, 'requiredConfigVars', '--reveal').text.includes(PEM_BODY));
  // line ranges stay valid after masking (the slice still ends at the next var)
  assert.match(masked, /key: Acme Connection/);
  assert.equal(iv('check', file).code, 1); // possible-secret is an error
});

test('text output strips terminal control sequences from export content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iview-esc-'));
  const file = join(dir, 'x.yaml');
  writeFileSync(file, readFileSync(SAMPLE, 'utf8').replace('name: Report Error\n', 'name: "Report Error\\e]52;c;SGk=\\a"\n'));
  const out = iv('summary', file).text;
  assert.ok(!out.includes('\x1b') && !out.includes('\x07'));
  assert.match(out, /Report Error\\e\]52/);
});
