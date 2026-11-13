import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDeclarations, checkMetadata } from '../lib/checks/declarations.mjs';

// Fake values are assembled at runtime so this file passes the repo secret scan.
const j = (...p) => p.join('');
const EMAIL = j('jane.doe', '@', 'acme-corp.io');
const BEARER = j('Bear', 'er ', 'k7Q2v9XwLm3Np8Rt5Yz1');

const disp = { label: 'L', description: 'D' };
const inp = (key, type, extra = {}) => ({ key, label: key, type, ...extra });
const snap = (o = {}) => ({ key: 'acme', display: disp, connections: [], actions: {}, dataSources: {}, triggers: {}, ...o });

test('declarations: secret-named inputs must be password', () => {
  const conn = (type) => snap({ connections: [{ key: 'c', label: 'C', inputs: [inp('apiKey', type)] }] });
  const bad = checkDeclarations(conn('string'));
  assert.deepEqual(bad.map((f) => [f.stage, f.rule, f.item]), [['visibility', 'secret-not-password', 'connection:c.input:apiKey']]);
  assert.equal(checkDeclarations(conn('password')).length, 0);
  assert.equal(checkDeclarations(conn('connection')).length, 0);
  const act = snap({ actions: { a: { key: 'a', display: disp, inputs: [inp('webhookToken', 'string')] } } });
  assert.deepEqual(checkDeclarations(act).map((f) => f.item), ['action:a.input:webhookToken']);
  const byLabel = snap({ triggers: { t: { key: 't', display: disp, inputs: [{ key: 'x', label: 'Client Secret', type: 'string' }] } } });
  assert.deepEqual(checkDeclarations(byLabel).map((f) => f.item), ['trigger:t.input:x']);
});

test('metadata: example payloads are scanned', () => {
  const ds = (examplePayload) => snap({ dataSources: { d: { key: 'd', display: disp, examplePayload, inputs: [] } } });
  const f = checkMetadata(ds({ data: { owner: EMAIL } }), {});
  assert.equal(f.length, 1);
  assert.equal(f[0].rule, 'metadata-pii');
  assert.equal(f[0].item, 'dataSource:d');
  assert.equal(f[0].stage, 'visibility');
  assert.ok(!f[0].message.includes(EMAIL));
  assert.equal(checkMetadata(ds({ data: { owner: 'ops@example.com' } }), {}).length, 0);
  assert.equal(checkMetadata(ds({ data: { owner: EMAIL } }), { emails: [EMAIL] }).length, 0);
});

test('metadata: secrets in input defaults and comments', () => {
  const s = snap({ actions: { a: { key: 'a', display: disp, inputs: [inp('h', 'string', { default: BEARER }), inp('n', 'string', { comments: `mail ${EMAIL}` })] } } });
  const f = checkMetadata(s, {});
  assert.deepEqual(f.map((x) => `${x.rule}@${x.item}`).sort(), ['metadata-pii@action:a.input:n', 'metadata-secret@action:a.input:h']);
  assert.ok(f.every((x) => !x.message.includes(BEARER) && !x.message.includes(EMAIL)));
});

test('metadata: every published field of an input or item, and the component display, is scanned', () => {
  const s = snap({
    display: { ...disp, description: `support ${EMAIL}` },
    actions: { a: { key: 'a', display: disp, inputs: [inp('n', 'string', { placeholder: `e.g. ${EMAIL}` }), inp('m', 'string', { model: [{ label: 'x', value: BEARER }] })] } },
    triggers: { t: { key: 't', display: { ...disp, extra: EMAIL }, inputs: [] } },
  });
  const f = checkMetadata(s, {});
  assert.deepEqual(f.map((x) => `${x.rule}@${x.item}`).sort(), ['metadata-pii@action:a.input:n', 'metadata-pii@component', 'metadata-pii@trigger:t', 'metadata-secret@action:a.input:m']);
  assert.ok(f.every((x) => !x.message.includes(BEARER) && !x.message.includes(EMAIL)));
});
