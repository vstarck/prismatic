// Flow "Update Invoice Payments": the steps that call DealHub (getPaymentsByInvoiceInternalId, syncPayment).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { loadStep } from './_harness.mjs';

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
    payments: [
      { id: 'dh-1', paymentInternalId: 'p1', amount: 100.5 },
      { id: 'dh-2', paymentInternalId: null, amount: 20 },
      { id: 'dh-3', paymentInternalId: null, amount: 5 },
    ],
  });
});

test('getPayments throws on 500 without the body, and on a non-array', async () => {
  stubFetch(() => ({ status: 500, body: 'boom with tenant data' }));
  await assert.rejects(runLogged(getDealhubPayments, getPaymentsResults), (e) => {
    assert.equal(e.message, 'DealHub getPaymentsByInvoiceInternalId failed: HTTP 500');
    return true;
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
const MISSING = { id: 'p1', date: '2026-11-19', amount: '100', currency: 'USD', invoiceBalance: 1304.25 };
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
const loopItem = { getInput: { results: { invoiceId: 'inv-1' } }, loopOverItems: { currentItem: MISSING, index: 0 } };

test('syncPayment builds the body from the missing payment and signs it', async () => {
  const calls = stubFetch(() => ({ status: 200, body: 'dh-payment-9' }));
  const { data, logs } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  assert.equal(calls[0].url, 'https://dealhub.example.com/prismatic/syncPayment?tenantId=T-1');
  assert.equal(calls[0].body, JSON.stringify(SYNC_BODY));
  expectSigned(calls[0]);
  assert.deepEqual(logs, ['info Synced Rillet payment p1 to DealHub invoice inv-1']);
});

test("syncPayment returns shouldContinue false on 409, a fetch rejection or an incomplete connection, and doesn't throw", async () => {
  stubFetch(() => ({ status: 409, body: 'duplicate' }));
  let r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'dealhub_http_409', paymentId: 'p1' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 409']);

  stubFetch(() => new TypeError('fetch failed'));
  r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'dealhub_unreachable', paymentId: 'p1' });

  const calls = stubFetch(() => ({ status: 200, body: '' }));
  r = await runLogged(syncPayment, loopItem, { fields: { ...BILLY.fields, tenantId: '' } });
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'billy_connection_incomplete', paymentId: 'p1' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: Dealhub Billy Connection lacks tenantId']);
  assert.equal(calls.length, 0);
});

// TARGET Q22 (interim): one DealHub bank account for every payment, from the "DealHub Bank Account Id" config var.
test('syncPayment sends the configured DealHub bank account id, trimmed', async () => {
  const calls = stubFetch(() => ({ status: 200, body: '' }));
  const { data } = await runLogged(syncPayment, loopItem, BILLY, { 'DealHub Bank Account Id': ' BANK-9FYFPGN ' });
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  const { invoiceInternalId, ...rest } = SYNC_BODY;
  assert.equal(calls[0].body, JSON.stringify({ invoiceInternalId, payment_bank_account_id: 'BANK-9FYFPGN', ...rest }));
  expectSigned(calls[0]);
});

test('syncPayment sends no bank account when the config var is empty or absent, as Xero', async () => {
  for (const configVars of [{ 'DealHub Bank Account Id': '' }, { 'DealHub Bank Account Id': '   ' }, {}]) {
    const calls = stubFetch(() => ({ status: 200, body: '' }));
    await runLogged(syncPayment, loopItem, BILLY, configVars);
    assert.equal(calls[0].body, JSON.stringify(SYNC_BODY), JSON.stringify(configVars));
  }
});

// DealHub's error body is { code, message } (observed 2026-11-24): its message is logged, capped; any other body is not.
test("syncPayment logs DealHub's error message, and nothing else of the body", async () => {
  stubFetch(() => ({ status: 400, body: { code: 400, message: 'Payment bank account id cannot be blank.' } }));
  let r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { shouldContinue: false, reason: 'dealhub_http_400', paymentId: 'p1' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 400: Payment bank account id cannot be blank.']);

  stubFetch(() => ({ status: 400, body: { message: 'x'.repeat(500) } }));
  r = await runLogged(syncPayment, loopItem);
  assert.equal(r.logs[0], `error syncPayment failed for Rillet payment p1: HTTP 400: ${'x'.repeat(200)}`);

  for (const body of [{ message: 42 }, { error: 'tenant data' }, '<html>tenant data</html>']) {
    stubFetch(() => ({ status: 500, body }));
    r = await runLogged(syncPayment, loopItem);
    assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 500']);
  }
});

test('no log line holds the secret or a signature', async () => {
  const calls = stubFetch(() => ({ status: 500, body: 'x' }));
  const logs = [
    ...(await runLogged(syncPayment, loopItem)).logs,
    ...(await runLogged(getDealhubPayments, getPaymentsResults).catch(() => ({ logs: [] }))).logs,
  ];
  stubFetch(() => ({ status: 200, body: [] }));
  logs.push(...(await runLogged(getDealhubPayments, getPaymentsResults)).logs);
  const signatures = calls.map((c) => c.headers['X-Prismatic-Signature']);
  for (const line of logs) {
    assert.ok(!line.includes(SECRET), line);
    for (const s of signatures) assert.ok(!line.includes(s), line);
  }
});
