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

const runLogged = async (step, stepResults, connection = BILLY) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars: { 'Dealhub Billy Connection': connection } }, stepResults);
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
  const { data } = await runLogged(getDealhubPayments, getPaymentsResults);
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

const SYNC_BODY = {
  invoiceInternalId: 'inv-1',
  externalId: 'p1',
  internalId: 'p1',
  amount: 100,
  invoice_balance: 1304.25,
  currency: 'USD',
  payment_date: '2026-11-19T00:00:00Z',
  payment_type: 'EXTERNAL',
  note: 'Imported from Rillet payment p1',
};
const loopItem = { loopOverItems: { currentItem: SYNC_BODY, index: 0 } };

test('syncPayment sends the item verbatim', async () => {
  const calls = stubFetch(() => ({ status: 200, body: 'dh-payment-9' }));
  const { data } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { ok: true, paymentId: 'p1', error: null });
  assert.equal(calls[0].url, 'https://dealhub.example.com/prismatic/syncPayment?tenantId=T-1');
  assert.equal(calls[0].body, JSON.stringify(SYNC_BODY));
  expectSigned(calls[0]);
});

test("syncPayment returns ok false on 409 and on a fetch rejection, and doesn't throw", async () => {
  stubFetch(() => ({ status: 409, body: 'duplicate' }));
  let r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { ok: false, paymentId: 'p1', error: 'HTTP 409' });
  assert.deepEqual(r.logs, ['error syncPayment failed for Rillet payment p1: HTTP 409']);

  stubFetch(() => new TypeError('fetch failed'));
  r = await runLogged(syncPayment, loopItem);
  assert.deepEqual(r.data, { ok: false, paymentId: 'p1', error: 'network error' });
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
