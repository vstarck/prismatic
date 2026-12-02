// The wizard form of "Entity Subsidiary Mapping" (a jsonForm data source): runs when the wizard shows the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

const subsidiaryForm = loadStep('subsidiary-form.cjs');

const connection = (fields = {}) => ({ fields: { environment: 'sandbox', apiKey: 'sandbox_k', ...fields } });
const SUBSIDIARIES = [
  { id: 'sub-us', legal_name: 'Dealhub Sandbox', trade_name: 'Dealhub Sandbox', currency: 'USD', type: 'LEGAL_ENTITY' },
  { id: 'sub-el', legal_name: null, trade_name: 'Elimination Dealhub Sandbox', currency: 'USD', type: 'ELIMINATION' },
  { id: 'sub-uk', legal_name: 'Dealhub Sandbox UK', trade_name: null, currency: 'GBP', type: 'LEGAL_ENTITY' },
];

const stubFetch = (respond) => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, ...init });
    const r = respond(url);
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body), { status: r.status });
  };
  return calls;
};

test('subsidiary-form: a table of DealHub entity → Rillet legal entity, read with the connection', async () => {
  const calls = stubFetch(() => ({ status: 200, body: { subsidiaries: SUBSIDIARIES } }));
  const { schema, uiSchema, data } = await subsidiaryForm({}, { connection: connection(), contextValue: '' });

  assert.equal(calls[0].url, 'https://sandbox.api.rillet.com/subsidiaries');
  assert.equal(calls[0].headers.Authorization, 'Bearer sandbox_k');
  assert.equal(calls[0].headers['X-Rillet-API-Version'], '4');
  assert.equal(schema.type, 'array');
  assert.deepEqual(schema.items.required, ['DealHub Entity', 'Rillet Subsidiary']);
  assert.equal(schema.items.properties['DealHub Entity'].type, 'string');
  assert.deepEqual(schema.items.properties['Rillet Subsidiary'].oneOf, [
    { title: 'Dealhub Sandbox (USD)', const: 'sub-us' },
    { title: 'Dealhub Sandbox UK (GBP)', const: 'sub-uk' },
  ]);
  assert.ok(uiSchema);
  assert.deepEqual(data, []);
});

test('subsidiary-form: production uses the production host', async () => {
  const calls = stubFetch(() => ({ status: 200, body: { subsidiaries: SUBSIDIARIES } }));
  await subsidiaryForm({}, { connection: connection({ environment: 'production', apiKey: 'k' }), contextValue: '' });
  assert.match(calls[0].url, /^https:\/\/api\.rillet\.com\//);
});

// The wizard must still open: the subsidiary column becomes free text and says why, without the key.
test('subsidiary-form: when Rillet cannot be read, the subsidiary is typed and the reason shown', async () => {
  const cases = [
    [() => ({ status: 401, body: {} }), 'HTTP 401'],
    [() => new TypeError('fetch failed'), 'network error'],
    [() => new DOMException('timed out', 'TimeoutError'), 'network error'],
    [() => ({ status: 200, body: { subsidiaries: [] } }), 'no legal entity'],
  ];
  for (const [respond, reason] of cases) {
    stubFetch(respond);
    const { schema } = await subsidiaryForm({}, { connection: connection(), contextValue: '' });
    const field = schema.items.properties['Rillet Subsidiary'];
    assert.equal(field.type, 'string');
    assert.equal(field.oneOf, undefined);
    assert.match(field.description, new RegExp(reason));
    assert.doesNotMatch(field.description, /sandbox_k/);
  }
});

test('subsidiary-form: no connection key, no call', async () => {
  const calls = stubFetch(() => ({ status: 200, body: {} }));
  const { schema } = await subsidiaryForm({}, { connection: connection({ apiKey: '' }), contextValue: '' });
  assert.equal(calls.length, 0);
  assert.match(schema.items.properties['Rillet Subsidiary'].description, /Rillet Connection/);
});
