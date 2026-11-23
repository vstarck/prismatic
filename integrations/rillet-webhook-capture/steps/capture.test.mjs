import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { loadStep } from '../../rillet/steps/_harness.mjs';

const capture = loadStep('../../rillet-webhook-capture/steps/capture.cjs');

// A fake token built at runtime (the secret scanner must not see a literal).
const TOKEN = randomBytes(24).toString('base64');
const BODY = '{"id":"inv-1","status":"PARTIALLY_PAID","amount_due":"1204.25"}';
const HEAD = { entity: 'INVOICE_PAYMENT', event: 'UPDATED', id: 'evt-1', timestamp: String(Math.floor(Date.now() / 1000)) };

const sign = (key, body, encoding = 'base64') =>
  createHmac('sha256', key).update(`${HEAD.timestamp}.${HEAD.id}.${HEAD.entity}.${HEAD.event}.${body}`).digest(encoding);

const delivery = ({ signature, rawData = Buffer.from(BODY), body = JSON.parse(BODY) } = {}) => ({
  rilletWebhookTrigger: {
    results: {
      headers: {
        'X-Rillet-Entity': HEAD.entity,
        'X-Rillet-Event': HEAD.event,
        'X-Rillet-Id': HEAD.id,
        'X-Rillet-Timestamp': HEAD.timestamp,
        'X-Rillet-Signature': signature ?? sign(TOKEN, BODY),
      },
      rawBody: rawData === null ? undefined : { data: rawData },
      body: { data: body, contentType: 'application/json' },
    },
  },
});

const silent = { info() {}, warn() {}, error() {}, debug() {} };
const run = async (stepResults, token = TOKEN, extra = {}) =>
  (await capture({ logger: silent, configVars: { 'Rillet Webhook Token': token }, ...extra }, stepResults)).data;

test('the guide recipe (token as is, raw body, Base64) matches', async () => {
  const out = await run(delivery());
  assert.deepEqual(out.verification, { tokenSet: true, matches: ['token/raw/base64', 'token/reserialized/base64'] });
  assert.equal(out.rawBody.kind, 'buffer');
  assert.equal(out.rawBody.equalsReserialized, true);
});

test('a Base64-decoded token is found too', async () => {
  const out = await run(delivery({ signature: sign(Buffer.from(TOKEN, 'base64'), BODY) }));
  assert.deepEqual(out.verification.matches, ['base64Decoded/raw/base64', 'base64Decoded/reserialized/base64']);
});

test('only the raw body matches when Prismatic re-serializes differently', async () => {
  const spaced = '{ "id": "inv-1", "status": "PARTIALLY_PAID", "amount_due": "1204.25" }';
  const out = await run(delivery({ rawData: Buffer.from(spaced), signature: sign(TOKEN, spaced) }));
  assert.deepEqual(out.verification.matches, ['token/raw/base64']);
  assert.equal(out.rawBody.equalsReserialized, false);
});

test('any of several comma-separated signatures counts (rotation), and hex is detected', async () => {
  const out = await run(delivery({ signature: `${sign('old-token', BODY)}, ${sign(TOKEN, BODY, 'hex')}` }));
  assert.equal(out.signature.count, 2);
  assert.ok(out.verification.matches.includes('token/raw/hex'));
});

test('serialized-Buffer and string raw bodies are read; a missing one falls back to the parsed body', async () => {
  assert.equal((await run(delivery({ rawData: { type: 'Buffer', data: [...Buffer.from(BODY)] } }))).rawBody.kind, 'serialized-buffer');
  assert.equal((await run(delivery({ rawData: BODY }))).rawBody.kind, 'string');
  const missing = await run(delivery({ rawData: null }));
  assert.equal(missing.rawBody.kind, 'missing');
  assert.deepEqual(missing.verification.matches, ['token/reserialized/base64']);
});

test('a wrong or empty token matches nothing and the output never holds the token or a signature', async () => {
  assert.deepEqual((await run(delivery(), 'wrong')).verification.matches, []);
  const empty = await run(delivery(), '');
  assert.deepEqual(empty.verification, { tokenSet: false, matches: [] });
  const text = JSON.stringify(await run(delivery()));
  assert.ok(!text.includes(TOKEN));
  assert.ok(!text.includes(sign(TOKEN, BODY)));
});

test('records the Rillet headers, timestamp age, a body summary and the flow URL', async () => {
  const out = await run(delivery(), TOKEN, {
    flow: { name: 'Capture Rillet Webhook' },
    webhookUrls: { 'Capture Rillet Webhook': 'https://hooks.example.com/trigger/X' },
    instance: { id: 'SW5zdGFuY2U6MQ==' },
  });
  assert.equal(out.rillet['x-rillet-id'], 'evt-1');
  assert.ok(Math.abs(out.timestamp.ageIfSeconds) < 5);
  assert.deepEqual(out.body.keys, ['amount_due', 'id', 'status']);
  assert.equal(out.body.amountDue, '1204.25');
  assert.equal(out.webhookUrl, 'https://hooks.example.com/trigger/X');
  assert.equal(out.instanceId, 'SW5zdGFuY2U6MQ==');
});
