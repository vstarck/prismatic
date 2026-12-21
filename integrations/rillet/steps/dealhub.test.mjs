// Flow "Update Invoice Payments": the steps that call DealHub (getPaymentsByInvoiceInternalId, syncPayment).
import { test, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { loadStep, runLoop } from './_harness.mjs';

const getDealhubPayments = loadStep('get-dealhub-payments.cjs');
const syncPayment = loadStep('sync-payment.cjs');

// A fake secret made at runtime (the secret scanner must not see a literal).
const SECRET = randomBytes(24).toString('hex');
const BILLY = { fields: { baseUrl: 'https://dealhub.example.com/', secretKey: SECRET, tenantId: 'T-1' } };

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Replaces fetch: records each request and answers with `respond(request)` ({ status, body }) or throws it. */
const stubFetch = (respond) => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const request = { url, ...init };
    calls.push(request);
    const r = respond(request);
    if (r instanceof Error) throw r;
    return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status });
  };
  return calls;
};

const runLogged = async (step, stepResults, connection = BILLY, configVars = {}) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars: { 'Dealhub Billy Connection': connection, ...configVars } }, stepResults);
  return { data, logs };
};

const getPaymentsResults = { getInput: { results: { invoiceId: 'inv-1' } } };

const expectSigned = (call) => {
  const h = call.headers;
  assert.equal(h['Content-Type'], 'application/json');
  assert.equal(h['X-Prismatic-Tenant-Id'], 'T-1');
  assert.match(h['X-Prismatic-Timestamp'], /^\d+$/);
  assert.ok(Math.abs(Number(h['X-Prismatic-Timestamp']) - Date.now() / 1000) < 5, 'Unix seconds, now');
  const expected = createHmac('sha256', SECRET).update(`${h['X-Prismatic-Timestamp']}.T-1.${call.body}`).digest('hex');
  assert.equal(h['X-Prismatic-Signature'], expected);
};

test('getPayments signs like Xero', async () => {
  const calls = stubFetch(() => ({ status: 200, body: [] }));
  await runLogged(getDealhubPayments, getPaymentsResults);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://dealhub.example.com/prismatic/getPaymentsByInvoiceInternalId?tenantId=T-1');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].body), { invoiceInternalId: 'inv-1' });
  expectSigned(calls[0]);
});

test('getPayments maps paymentInternalId and keeps null', async () => {
  stubFetch(() => ({
    status: 200,
    body: [
      { id: 'dh-1', paymentId: 'x', amount: '100.5', paymentInternalId: 'p1', state: 'PROCESSED' },
      { id: 'dh-2', amount: 20, paymentInternalId: null },
      { id: 'dh-3', amount: 5 },
    ],
  }));
  const { data, logs } = await runLogged(getDealhubPayments, getPaymentsResults);
  assert.deepEqual(logs, ['info Retrieved 3 DealHub payment(s) for invoice inv-1']);
  assert.deepEqual(data, {
    shouldContinue: true,
    reason: null,
    payments: [
      { id: 'dh-1', paymentInternalId: 'p1', amount: 100.5 },
      { id: 'dh-2', paymentInternalId: null, amount: 20 },
      { id: 'dh-3', paymentInternalId: null, amount: 5 },
    ],
  });
});

test('getPayments skips an invoice DealHub refuses with 400, logging its message only', async () => {
  // A Rillet-only invoice, or one whose callback hasn't reached DealHub yet (2026-12-07, instance).
  stubFetch(() => ({ status: 400, body: { code: 'E', message: 'Invoice not found', invoice: { id: 'x' } } }));
  const { data, logs } = await runLogged(getDealhubPayments, getPaymentsResults);
  assert.deepEqual(data, { shouldContinue: false, reason: 'invoice_unknown_to_dealhub', invoiceId: 'inv-1', payments: [] });
  assert.deepEqual(logs, [
    'warn DealHub does not know Rillet invoice inv-1 (HTTP 400: Invoice not found). Skipped: a Rillet-only invoice, ' +
      'or one DealHub has not linked yet (its next payment syncs it).',
  ]);

  stubFetch(() => ({ status: 400, body: 'not json' }));
  const plain = await runLogged(getDealhubPayments, getPaymentsResults);
  assert.equal(plain.data.shouldContinue, false);
  assert.match(plain.logs[0], /^warn DealHub does not know Rillet invoice inv-1 \(HTTP 400\)\. Skipped/);
});

test('getPayments throws on 500 with DealHub message only, and on a non-array', async () => {
  stubFetch(() => ({ status: 500, body: 'boom with tenant data' }));
  await assert.rejects(runLogged(getDealhubPayments, getPaymentsResults), (e) => {
    assert.equal(e.message, 'DealHub getPaymentsByInvoiceInternalId failed: HTTP 500');
    return true;
  });
  stubFetch(() => ({ status: 500, body: { code: 'E', message: 'boom', account: { name: 'tenant data' } } }));
  await assert.rejects(runLogged(getDealhubPayments, getPaymentsResults), {
    message: 'DealHub getPaymentsByInvoiceInternalId failed: HTTP 500: boom',
  });
  stubFetch(() => ({ status: 200, body: { payments: [] } }));
  await assert.rejects(runLogged(getDealhubPayments, getPaymentsResults), {
    message: 'DealHub getPaymentsByInvoiceInternalId failed: unexpected response',
  });
});

test('missing connection field throws naming the field', async () => {
  stubFetch(() => ({ status: 200, body: [] }));
  for (const field of ['baseUrl', 'secretKey', 'tenantId']) {
    const fields = { ...BILLY.fields, [field]: '' };
    await assert.rejects(runLogged(getDealhubPayments, getPaymentsResults, { fields }), {
      message: `Dealhub Billy Connection lacks ${field}`,
    });
  }
});

// What Get Missing Payments hands the loop, and the syncPayment body Sync Payment must build from it.
const MISSING = { id: 'p1', date: '2026-11-19', amount: '100', currency: 'USD' };
const SYNC_BODY = {
  invoiceInternalId: 'inv-1',
  externalId: 'p1',
  internalId: 'p1',
  amount: 100,
  invoice_balance: 1304.25,
  currency: 'USD',
  payment_date: '2026-11-19T12:00:00Z',
  payment_type: 'EXTERNAL',
  note: 'Imported from Rillet payment p1',
};
const loopItem = {
  getInput: { results: { invoiceId: 'inv-1' } },
  checkInvoice: { results: { total: '1304.25' } },
  loopOverItems: { currentItem: MISSING, index: 0 },
};

/** A responder: DealHub's re-read answers `payments`; syncPayment answers `sync(request)` (200 by default). */
const dealhub = (payments, sync = () => ({ status: 200, body: 'dh-payment-9' })) => (request) =>
  request.url.includes('/prismatic/getPaymentsByInvoiceInternalId') ? { status: 200, body: payments } : sync(request);
const syncCall = (calls) => calls.find((c) => c.url.includes('/prismatic/syncPayment'));

test('syncPayment builds the body from the missing payment and signs it', async () => {
  const calls = stubFetch(dealhub([]));
  const { data, logs } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  assert.equal(syncCall(calls).url, 'https://dealhub.example.com/prismatic/syncPayment?tenantId=T-1');
  assert.equal(syncCall(calls).body, JSON.stringify(SYNC_BODY));
  expectSigned(syncCall(calls));
  assert.deepEqual(logs, ['info Synced Rillet payment p1 to DealHub invoice inv-1']);
});

test("syncPayment returns shouldContinue false on 409, a fetch rejection or an incomplete connection, and doesn't throw", async () => {
  stubFetch(dealhub([], () => ({ status: 409, body: 'duplicate' })));
  let r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'dealhub_http_409', paymentId: 'p1' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 409']);

  stubFetch(dealhub([], () => new TypeError('fetch failed')));
  r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'dealhub_unreachable', paymentId: 'p1' });

  const calls = stubFetch(() => ({ status: 200, body: '' }));
  r = await runLogged(syncPayment, loopItem, { fields: { ...BILLY.fields, tenantId: '' } });
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'billy_connection_incomplete', paymentId: 'p1' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: Dealhub Billy Connection lacks tenantId']);
  assert.equal(calls.length, 0);
});

// Temporary (design 2026-12-07): the bank account of the invoice's Rillet subsidiary, from the Subsidiaries rows; else
// none (left out, as Xero). The "DealHub Bank Account Id" setting is gone (2026-12-07): it is ignored if still set.
const ROWS = [
  { 'DealHub Entity': 'ENT-1', 'Rillet Subsidiary': 'sub-us', 'DealHub Bank Account': 'BANK-US' },
  { 'DealHub Entity': 'DHUK', 'Rillet Subsidiary': 'sub-uk', 'DealHub Bank Account': 'BANK-UK' },
];
const ukItem = (subsidiaryId = 'sub-uk') => ({ ...loopItem, checkInvoice: { results: { total: '1304.25', subsidiaryId } } });
const sentBankAccount = (calls) => JSON.parse(syncCall(calls).body).payment_bank_account_id;

test("syncPayment uses the bank account of the invoice's subsidiary", async () => {
  for (const mapping of [ROWS, JSON.stringify(ROWS)]) {
    const calls = stubFetch(dealhub([]));
    const { data } = await runLogged(syncPayment, ukItem(), BILLY, { 'Entity Subsidiary Mapping': mapping });
    assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
    assert.equal(sentBankAccount(calls), 'BANK-UK', typeof mapping);
  }
});

// Notes (design 2026-12-18): a Subsidiaries row with Notes sends the same bank account.
test("syncPayment: a row's Notes changes nothing", async () => {
  const calls = stubFetch(dealhub([]));
  const rows = ROWS.map((row) => ({ ...row, Notes: 'ENT-1 keeps the old invoices; DHUS replaces it' }));
  await runLogged(syncPayment, ukItem(), BILLY, { 'Entity Subsidiary Mapping': rows });
  assert.equal(sentBankAccount(calls), 'BANK-UK');
});

test("syncPayment sends no bank account when the subsidiary's rows have none, ignoring the old setting", async () => {
  const uk = { 'DealHub Entity': 'DHUK', 'Rillet Subsidiary': 'sub-uk' };
  const cases = [
    [[ROWS[0], uk], 'sub-uk'],
    [[ROWS[0], { ...uk, 'DealHub Bank Account': '' }], 'sub-uk'],
    [[ROWS[0], { ...uk, 'DealHub Bank Account': '  ' }], 'sub-uk'],
    [[ROWS[0]], 'sub-uk'],
    [ROWS, null],
    [undefined, 'sub-uk'],
  ];
  for (const [mapping, subsidiaryId] of cases) {
    const calls = stubFetch(dealhub([]));
    const configVars = { 'Entity Subsidiary Mapping': mapping, 'DealHub Bank Account Id': 'BANK-OLD' };
    await runLogged(syncPayment, ukItem(subsidiaryId), BILLY, configVars);
    assert.equal(syncCall(calls).body, JSON.stringify(SYNC_BODY), JSON.stringify([mapping, subsidiaryId]));
  }
});

test('syncPayment uses one account when two rows of the subsidiary agree', async () => {
  const calls = stubFetch(dealhub([]));
  const rows = [...ROWS, { 'DealHub Entity': 'ENT-UK2', 'Rillet Subsidiary': 'sub-uk', 'DealHub Bank Account': ' BANK-UK ' }];
  await runLogged(syncPayment, ukItem(), BILLY, { 'Entity Subsidiary Mapping': rows });
  assert.equal(sentBankAccount(calls), 'BANK-UK');
});

test('syncPayment fails the payment when the subsidiary has two bank accounts', async () => {
  const calls = stubFetch(dealhub([]));
  const rows = [...ROWS, { 'DealHub Entity': 'ENT-UK2', 'Rillet Subsidiary': 'sub-uk', 'DealHub Bank Account': 'BANK-UK2' }];
  const { data, logs } = await runLogged(syncPayment, ukItem(), BILLY, { 'Entity Subsidiary Mapping': rows });
  assert.deepEqual(data, { shouldContinue: false, reason: 'bank_account_ambiguous', paymentId: 'p1' });
  assert.deepEqual(logs, [
    'error syncPayment failed for Rillet payment p1: subsidiary sub-uk has 2 DealHub bank accounts in the Subsidiaries page (BANK-UK, BANK-UK2)',
  ]);
  assert.equal(syncCall(calls), undefined);
});

test('syncPayment fails the payment when the mapping is not a valid table', async () => {
  const calls = stubFetch(dealhub([]));
  const { data, logs } = await runLogged(syncPayment, ukItem(), BILLY, { 'Entity Subsidiary Mapping': '{not json' });
  assert.deepEqual(data, { shouldContinue: false, reason: 'mapping_invalid', paymentId: 'p1' });
  assert.deepEqual(logs, [
    'error syncPayment failed for Rillet payment p1: config var "Entity Subsidiary Mapping" is not a valid table',
  ]);
  assert.equal(syncCall(calls), undefined);
});

// DealHub's error body is { code, message } (observed 2026-11-24): its message is logged, capped; any other body is not.
test("syncPayment logs DealHub's error message, and nothing else of the body", async () => {
  stubFetch(dealhub([], () => ({ status: 400, body: { code: 400, message: 'Payment bank account id cannot be blank.' } })));
  let r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'dealhub_http_400', paymentId: 'p1' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 400: Payment bank account id cannot be blank.']);

  stubFetch(dealhub([], () => ({ status: 400, body: { message: 'x'.repeat(500) } })));
  r = await runLogged(syncPayment, loopItem);
  assert.equal(r.logs[0], `error syncPayment failed for Rillet payment p1: HTTP 400: ${'x'.repeat(200)}`);

  for (const body of [{ message: 42 }, { error: 'tenant data' }, '<html>tenant data</html>']) {
    stubFetch(dealhub([], () => ({ status: 500, body })));
    r = await runLogged(syncPayment, loopItem);
    assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 500']);
  }
});

test('syncPayment re-reads DealHub first and sends total minus its payments', async () => {
  const calls = stubFetch(dealhub([{ id: 'dh-1', paymentInternalId: null, amount: 100 }, { id: 'dh-2', paymentInternalId: 'x', amount: 0.25 }]));
  const { data } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  assert.deepEqual(calls.map((c) => c.url.split('?')[0].split('/').pop()), ['getPaymentsByInvoiceInternalId', 'syncPayment']);
  assert.equal(calls[0].method, 'POST');
  expectSigned(calls[0]);
  assert.deepEqual(JSON.parse(calls[0].body), { invoiceInternalId: 'inv-1' });
  assert.equal(JSON.parse(calls[1].body).invoice_balance, 1204);
});

test('syncPayment ignores an invoiceBalance left on the loop item', async () => {
  const calls = stubFetch(dealhub([]));
  const item = { ...loopItem, loopOverItems: { currentItem: { ...MISSING, invoiceBalance: 1 }, index: 0 } };
  await runLogged(syncPayment, item);
  assert.equal(JSON.parse(syncCall(calls).body).invoice_balance, 1304.25);
});

test('syncPayment skips a payment DealHub already has', async () => {
  const calls = stubFetch(dealhub([{ id: 'dh-1', paymentInternalId: 'p1', amount: 100 }]));
  const { data, logs } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  assert.equal(calls.length, 1);
  assert.deepEqual(logs, ['info Rillet payment p1 is already in DealHub (dh-1): not sent again']);
});

test('syncPayment fails the payment, without throwing, when the re-read fails', async () => {
  const cases = [
    [() => new TypeError('fetch failed'), 'dealhub_unreachable', 'getPaymentsByInvoiceInternalId: network error'],
    [() => ({ status: 503, body: 'down' }), 'dealhub_http_503', 'getPaymentsByInvoiceInternalId: HTTP 503'],
    [() => ({ status: 200, body: {} }), 'dealhub_bad_payments', 'getPaymentsByInvoiceInternalId: unexpected response'],
    [() => ({ status: 200, body: [{ id: 'dh-1', paymentInternalId: null, amount: 'abc' }] }), 'dealhub_bad_payments', 'DealHub payment dh-1 has a malformed amount'],
    [() => ({ status: 200, body: [{ id: 'dh-1', paymentInternalId: null }] }), 'dealhub_bad_payments', 'DealHub payment dh-1 has a malformed amount'],
    [() => ({ status: 200, body: [null] }), 'dealhub_bad_payments', 'DealHub payment undefined has a malformed amount'],
  ];
  for (const [respond, reason, detail] of cases) {
    const calls = stubFetch(respond);
    const { data, logs } = await runLogged(syncPayment, loopItem);
    assert.deepEqual(data, { shouldContinue: false, reason, paymentId: 'p1' });
    assert.deepEqual(logs, [`error syncPayment failed for Rillet payment p1: ${detail}`]);
    assert.equal(syncCall(calls), undefined, reason);
  }
});

test('syncPayment sums DealHub amounts exactly', async () => {
  const calls = stubFetch(dealhub([{ id: 'dh-1', paymentInternalId: null, amount: 0.1 }, { id: 'dh-2', paymentInternalId: null, amount: 0.1 }]));
  await runLogged(syncPayment, { ...loopItem, checkInvoice: { results: { total: '0.30' } } });
  assert.equal(JSON.parse(syncCall(calls).body).invoice_balance, 0.1);
});

// 2026-11-30, INV-000001: DealHub $1.00 due; a refused $5 sent the next payment's balance to 1 − 5 = −4.
test('a refused payment does not change the balance sent for the next one (loop)', async () => {
  const held = [{ id: 'dh-0', paymentInternalId: null, amount: 999 }];
  const sent = [];
  stubFetch((request) => {
    if (request.url.includes('getPaymentsByInvoiceInternalId')) return { status: 200, body: held };
    const body = JSON.parse(request.body);
    sent.push([body.internalId, body.invoice_balance]);
    const balance = Math.round((1000 - held.reduce((sum, p) => sum + p.amount, 0)) * 100) / 100;
    if (body.invoice_balance !== balance) return { status: 409, body: { message: 'refresh first' } };
    if (body.amount > balance) return { status: 400, body: { message: 'amount exceeds remaining balance' } };
    held.push({ id: `dh-${body.internalId}`, paymentInternalId: body.internalId, amount: body.amount });
    return { status: 200, body: 'ok' };
  });
  const item = (id, amount) => ({ ...MISSING, id, amount });
  const results = await runLoop([item('a', '5'), item('b', '0.50'), item('c', '5')], async (loopOverItems) =>
    (await runLogged(syncPayment, { ...loopItem, checkInvoice: { results: { total: '1000' } }, loopOverItems })).data);
  assert.deepEqual(results.map((r) => [r.paymentId, r.reason]), [['a', 'dealhub_http_400'], ['b', null], ['c', 'dealhub_http_400']]);
  assert.deepEqual(sent, [['a', 1], ['b', 1], ['c', 0.5]]);
});

test('no log line holds the secret or a signature', async () => {
  // Every path that logs: syncPayment refused (DealHub's message is logged), the re-read failing, Get DealHub Payments.
  const refused = stubFetch(dealhub([], () => ({ status: 500, body: { code: 'E', message: 'boom' } })));
  const logs = (await runLogged(syncPayment, loopItem)).logs;
  assert.deepEqual(logs, ['error syncPayment failed for Rillet payment p1: HTTP 500: boom']);
  assert.ok(syncCall(refused), 'the syncPayment POST was made');

  const failing = stubFetch(() => ({ status: 500, body: 'x' }));
  logs.push(...(await runLogged(syncPayment, loopItem)).logs);
  logs.push(...(await runLogged(getDealhubPayments, getPaymentsResults).catch(() => ({ logs: [] }))).logs);
  const listing = stubFetch(() => ({ status: 200, body: [] }));
  logs.push(...(await runLogged(getDealhubPayments, getPaymentsResults)).logs);

  const signatures = [...refused, ...failing, ...listing].map((c) => c.headers['X-Prismatic-Signature']);
  for (const line of logs) {
    assert.ok(!line.includes(SECRET), line);
    for (const s of signatures) assert.ok(!line.includes(s), line);
  }
});

// The payment date (TODO 2026-12-17): noon UTC of Rillet's date, but never in the future. A same-day payment synced
// before 12:00 UTC goes with the current time (Campfire clamps likewise; DealHub's rule "date must be in the past").
const sentDate = async (now, date = '2026-11-19') => {
  mock.timers.enable({ apis: ['Date'], now: new Date(now) });
  try {
    const calls = stubFetch(dealhub([]));
    await runLogged(syncPayment, { ...loopItem, loopOverItems: { currentItem: { ...MISSING, date }, index: 0 } }, BILLY);
    return JSON.parse(syncCall(calls).body).payment_date;
  } finally {
    mock.timers.reset();
  }
};

test('syncPayment: payment_date is noon UTC of the payment day, never in the future', async () => {
  assert.equal(await sentDate('2026-11-20T08:00:00Z'), '2026-11-19T12:00:00Z');
  assert.equal(await sentDate('2026-11-19T12:00:00Z'), '2026-11-19T12:00:00Z');
  assert.equal(await sentDate('2026-11-19T09:30:00Z'), '2026-11-19T09:30:00Z');
  assert.equal(await sentDate('2026-11-18T23:00:00Z'), '2026-11-18T23:00:00Z');
});
