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

// Temporary (design 2026-12-07): payments on a subsidiary's invoices use its row's DealHub bank account.
test('subsidiary-form: each row has an optional DealHub Bank Account', async () => {
  for (const respond of [() => ({ status: 200, body: { subsidiaries: SUBSIDIARIES } }), () => ({ status: 401, body: {} })]) {
    stubFetch(respond);
    const { schema } = await subsidiaryForm({}, { connection: connection(), contextValue: '' });
    assert.deepEqual(schema.items.properties['DealHub Bank Account'], {
      type: 'string',
      title: 'DealHub Bank Account',
      description: "BANK-…: the DealHub bank account for payments on this subsidiary's invoices. Empty: the DealHub Bank Account Id setting.",
    });
    assert.deepEqual(schema.items.required, ['DealHub Entity', 'Rillet Subsidiary']);
  }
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

// Demo/dev (design 2026-12-03): with the DealHub API Key, the entity column lists the tenant's DealHub entities.
const DEALHUB = 'https://service-eu3-billy.dealhub.io/entities';
const ENTITIES = [
  { entityId: 'ENT-A', displayId: 'DHUS', name: 'DH US', companyContact: { email: 'x@example.com' } },
  { entityId: 'ENT-B', displayId: 'DHUK', name: null },
  { displayId: 'NOID' },
];
const TYPED = 'The DealHub entity id (ENT-…) or display id (ENT-1).';
const both = (dealhub) => (url) =>
  url.startsWith('https://service-eu3-billy') ? dealhub() : { status: 200, body: { subsidiaries: SUBSIDIARIES } };

test('subsidiary-form: with the DealHub API Key, the entity column lists the DealHub entities', async () => {
  const calls = stubFetch(both(() => ({ status: 200, body: ENTITIES })));
  const { schema } = await subsidiaryForm({}, { connection: connection(), contextValue: 'k1' });

  const dealhubCalls = calls.filter((c) => c.url === DEALHUB);
  assert.equal(dealhubCalls.length, 1);
  assert.equal(dealhubCalls[0].headers['X-API-Key'], 'k1');
  assert.deepEqual(schema.items.properties['DealHub Entity'], {
    type: 'string',
    title: 'DealHub Entity',
    oneOf: [
      { title: 'DH US (DHUS)', const: 'ENT-A' },
      { title: 'DHUK', const: 'ENT-B' },
    ],
  });
  assert.equal(schema.items.properties['Rillet Subsidiary'].oneOf.length, 2);
  assert.ok(!JSON.stringify(schema).includes('x@example.com'));
});

test('subsidiary-form: without the DealHub API Key, the entity is typed and DealHub is not called', async () => {
  for (const contextValue of ['', '  ', undefined]) {
    const calls = stubFetch(both(() => ({ status: 200, body: ENTITIES })));
    const { schema } = await subsidiaryForm({}, { connection: connection(), contextValue });
    assert.equal(calls.filter((c) => c.url === DEALHUB).length, 0);
    const typed = { type: 'string', title: 'DealHub Entity', description: TYPED };
    assert.deepEqual(schema.items.properties['DealHub Entity'], typed);
  }
});

test('subsidiary-form: when DealHub cannot be read, the entity is typed and the reason shown', async () => {
  const cases = [
    [() => ({ status: 401, body: {} }), "Couldn't list DealHub entities (HTTP 401)."],
    [() => new TypeError('fetch failed'), "Couldn't list DealHub entities (network error)."],
    [() => ({ status: 200, body: [] }), 'DealHub has no entity to pick from.'],
  ];
  for (const [respond, reason] of cases) {
    stubFetch(both(respond));
    const { schema } = await subsidiaryForm({}, { connection: connection(), contextValue: 'k1' });
    const field = schema.items.properties['DealHub Entity'];
    assert.equal(field.oneOf, undefined);
    assert.equal(field.description, `${TYPED} ${reason}`);
    assert.ok(!JSON.stringify(schema).includes('k1'));
    assert.equal(schema.items.properties['Rillet Subsidiary'].oneOf.length, 2, 'the Rillet column still a dropdown');
  }
});

test('subsidiary-form: when Rillet cannot be read, the DealHub entities still list', async () => {
  stubFetch((url) => (url === DEALHUB ? { status: 200, body: ENTITIES } : { status: 500, body: {} }));
  const { schema } = await subsidiaryForm({}, { connection: connection(), contextValue: 'k1' });
  assert.equal(schema.items.properties['DealHub Entity'].oneOf.length, 2);
  assert.equal(schema.items.properties['Rillet Subsidiary'].oneOf, undefined);
});
