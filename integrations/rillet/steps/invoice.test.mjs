import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, loadStep, run } from './_harness.mjs';

const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const buildInvoice = loadStep('build-invoice.cjs');
const buildInvoiceResponse = loadStep('build-invoice-response.cjs');

const trigger = (data) => ({ invoicePostedTrigger: { results: { body: { data } } } });
const payload = async (change = (b) => b) =>
  run(getInvoicePayload, trigger(change(fixture('invoice-posted'))));

test('getInvoicePayload builds the account flow input', async () => {
  const p = await payload();
  assert.equal(p.invoiceId, 'INV-ID-0001');
  assert.equal(p.customerExternalId, 'TENANT-0001');
  assert.equal(p.invoice.invoiceNumber, 'INV-1001');
  assert.equal(p.charges['CHRG-1'], 'Enterprise Plan');
  assert.equal(p.accountFlowInput.id, 'ACCT-0001');
  assert.equal(p.accountFlowInput.encodedId, 'ACCT-0001');
  assert.equal(p.accountFlowInput.customerExternalId, 'TENANT-0001');
  assert.equal(p.accountFlowInput.billingContact.email, 'billing@example.com');
  assert.equal(p.accountFlowInput.account.name, 'Acme Test Inc.');
});

// Rillet's idempotency_key must be a UUID (400 "Invalid UUID string: INV-ID-1", designer run 3, 2026-11-17).
const UUID_V5 = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('uuidV5 matches the RFC 4122 test vector', () => {
  assert.equal(getInvoicePayload.uuidV5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'), '2ed6657d-e927-568b-95e1-2665a8aea6a2');
});

test('getInvoicePayload derives a stable UUID idempotency key from the invoice id', async () => {
  const a = await payload();
  const again = await payload();
  const other = await payload((b) => ({ ...b, entityId: 'INV-ID-0002' }));
  assert.match(a.idempotencyKey, UUID_V5);
  assert.equal(a.idempotencyKey, again.idempotencyKey);
  assert.notEqual(a.idempotencyKey, other.idempotencyKey);
  assert.equal(a.idempotencyKey, getInvoicePayload.uuidV5('INV-ID-0001', '73619983-8d91-407e-a934-1e43713d6253'));
});

test('getInvoicePayload fails without an invoice', async () => {
  await assert.rejects(
    payload((b) => {
      delete b.dataPayload.invoice;
      return b;
    }),
    /^Error: MAPPING_INCOMPLETE:/,
  );
});

const build = async ({ change, syncAccount = { id: 'CUS-1', tranId: 'ACCT-0001' } } = {}) =>
  run(buildInvoice, {
    getInvoicePayload: { results: await payload(change) },
    syncAccount: { results: syncAccount },
  });

test('buildInvoice maps the fixture', async () => {
  const body = await build();
  assert.equal(body.scope, 'REVENUE_RECOGNITION_ONLY');
  assert.equal(body.customer_id, 'CUS-1');
  assert.equal(body.subsidiary_id, 'SUB-1');
  assert.equal(body.invoice_number, 'INV-1001');
  assert.equal(body.invoice_date, '2026-11-06');
  assert.equal(body.due_date, '2026-12-06');
  assert.deepEqual(body.external_references, [{ type: 'CUSTOMER_CUSTOM', id: 'INV-ID-0001' }]);
  assert.equal('tax_amount' in body, false);
  assert.equal(body.items.length, 2);
  assert.deepEqual(body.items[0], {
    product_id: 'PROD-1',
    description: 'Enterprise Plan',
    quantity: 1,
    total_amount: { amount: '1200.00', currency: 'USD' },
    tax_amount: { amount: '103.95', currency: 'USD' },
    revenue: { period: { start: '2026-11-06', end: '2027-11-05' } },
    external_references: [{ type: 'CUSTOMER_CUSTOM', id: 'LINE-1' }],
  });
  assert.equal(body.items[1].description, 'Line 2');
  assert.equal(body.items[1].total_amount.amount, '0.30');
  assert.equal(body.items[1].tax_amount.amount, '0.00');
  assert.equal('revenue' in body.items[1], false);
});

// Subskribe dates are tenant-local midnights: 08:00 UTC in US winter, 07:00 in US summer (the fixture's period end),
// 22:00 UTC the day before for UTC+2.
test('buildInvoice keeps tenant-local dates east of UTC', async () => {
  const localMidnight = (y, m, d, offsetHours) => Date.UTC(y, m - 1, d) / 1000 - offsetHours * 3600;
  const body = await build({
    change: (b) => {
      const inv = b.dataPayload.invoice;
      inv.invoiceDate = localMidnight(2026, 12, 1, 2);
      inv.dueDate = localMidnight(2026, 12, 31, 2);
      inv.invoiceItems[0].periodStartDate = localMidnight(2026, 12, 1, 2);
      inv.invoiceItems[0].periodEndDate = localMidnight(2027, 12, 1, 2);
      return b;
    },
  });
  assert.equal(body.invoice_date, '2026-12-01');
  assert.equal(body.due_date, '2026-12-31');
  assert.deepEqual(body.items[0].revenue, { period: { start: '2026-12-01', end: '2027-11-30' } });
});

test('buildInvoice keeps a period that starts and ends on the same day', async () => {
  const body = await build({
    change: (b) => {
      const line = b.dataPayload.invoice.invoiceItems[0];
      line.periodEndDate = line.periodStartDate;
      return b;
    },
  });
  assert.deepEqual(body.items[0].revenue, { period: { start: '2026-11-06', end: '2026-11-06' } });
});

test('buildInvoice rounds per currency', async () => {
  const body = await build({
    change: (b) => {
      b.dataPayload.invoice.currency = 'JPY';
      b.dataPayload.invoice.invoiceItems[0].amount = 1234.6;
      b.dataPayload.invoice.invoiceItems[1].amount = 0.1 + 0.2;
      return b;
    },
  });
  assert.deepEqual(body.items[0].total_amount, { amount: '1235', currency: 'JPY' });
  assert.equal(body.items[1].total_amount.amount, '0');
});

test('buildInvoice rounds float noise in USD', async () => {
  const body = await build({
    change: (b) => {
      b.dataPayload.invoice.invoiceItems[1].amount = 0.1 + 0.2;
      return b;
    },
  });
  assert.equal(body.items[1].total_amount.amount, '0.30');
});

// The shape Invoke Flow returns is UNVERIFIED (plan Review Focus 4).
test('buildInvoice reads the customer id from a wrapped invoke result', async () => {
  const body = await build({ syncAccount: { data: { id: 'CUS-1', tranId: 'ACCT-0001' } } });
  assert.equal(body.customer_id, 'CUS-1');
});

test('buildInvoice fails without a customer id', async () => {
  await assert.rejects(build({ syncAccount: {} }), /^Error: CUSTOMER_NOT_FOUND_IN_ERP:/);
  await assert.rejects(build({ syncAccount: null }), /^Error: CUSTOMER_NOT_FOUND_IN_ERP:/);
});

test('buildInvoice fails on an empty config var', async () => {
  await assert.rejects(
    run(
      buildInvoice,
      { getInvoicePayload: { results: await payload() }, syncAccount: { results: { id: 'CUS-1' } } },
      { 'Rillet Subsidiary Id': ' ', 'Rillet Product Id': 'PROD-1' },
    ),
    /^Error: MAPPING_INCOMPLETE:.*Rillet Subsidiary Id/,
  );
});

const respond = async (found, created) =>
  run(buildInvoiceResponse, {
    getInvoicePayload: { results: await payload() },
    findInvoice: { results: found },
    ...(created ? { createInvoice: { results: created } } : {}),
  });

test('buildInvoiceResponse uses the found invoice', async () => {
  const result = await respond({ found: true, invoice: { id: 'RIN-1' } });
  assert.deepEqual(result, { id: 'RIN-1', tranId: 'INV-1001' });
});

test('buildInvoiceResponse uses the created invoice', async () => {
  const result = await respond({ found: false, invoice: null }, { held: false, invoice: { id: 'RIN-1' } });
  assert.deepEqual(result, { id: 'RIN-1', tranId: 'INV-1001' });
});

test('buildInvoiceResponse refuses a held invoice', async () => {
  await assert.rejects(
    respond({ found: false, invoice: null }, { held: true, proposal: { invoice_id: 'RIN-1', status: 'PENDING' } }),
    /^Error: INVOICE_PENDING_APPROVAL_IN_ERP:/,
  );
});

test('buildInvoiceResponse fails when there is no invoice id', async () => {
  await assert.rejects(respond({ found: false, invoice: null }), /^Error: INVOICE_CREATE_FAILED:/);
});
