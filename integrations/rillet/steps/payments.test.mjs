// Flows "Rillet Webhook" and "Update Invoice Payments": the steps that don't call DealHub (dealhub.test.mjs has those).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

const getEvent = loadStep('get-event.cjs');
const getPaymentsInput = loadStep('get-payments-input.cjs');
const checkInvoice = loadStep('check-invoice.cjs');

/** Runs a step with a logger that records every line as "<level> <message>". Returns { data, logs }. */
const runLogged = async (step, stepResults) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars: {} }, stepResults);
  return { data, logs };
};

// --- Get Event (flow "Rillet Webhook") ---

const event = (over = {}) => ({
  rilletWebhookTrigger: {
    results: {
      body: {
        data: { entity: 'INVOICE', event: 'PAYMENT_UPDATED', eventId: 'evt-1', timestamp: '2026-11-23T10:00:00Z', id: 'inv-1', ...over },
      },
    },
  },
});

test('get-event: payment update yields the invoice id', async () => {
  const { data } = await runLogged(getEvent, event());
  assert.deepEqual(data, { paymentsChanged: true, flowInput: { invoiceId: 'inv-1' } });
});

test('get-event: other entity or event is ignored and logged', async () => {
  for (const over of [{ entity: 'CUSTOMER' }, { event: 'UPDATED' }]) {
    const { data, logs } = await runLogged(getEvent, event(over));
    assert.deepEqual(data, { paymentsChanged: false, flowInput: null });
    const e = { entity: 'INVOICE', event: 'PAYMENT_UPDATED', ...over };
    assert.deepEqual(logs, [`info Ignored Rillet event ${e.entity}/${e.event} (evt-1)`]);
  }
});

test('get-event: payment update without id throws', async () => {
  await assert.rejects(runLogged(getEvent, event({ id: null })), { message: 'PAYMENT_UPDATED without an invoice id (event evt-1)' });
});

// --- Get Input (flow "Update Invoice Payments") ---

const input = (data) => ({ updateInvoicePaymentsTrigger: { results: { body: { data } } } });
const INPUT_ERROR = { message: 'Update Invoice Payments expects { invoiceId }' };

test('get-payments-input: accepts { invoiceId } and trims', async () => {
  const { data } = await runLogged(getPaymentsInput, input({ invoiceId: '  inv-1\n' }));
  assert.deepEqual(data, { invoiceId: 'inv-1' });
});

test('get-payments-input: rejects missing, empty, non-string, extra keys, array, string body', async () => {
  await assert.rejects(runLogged(getPaymentsInput, input({})), INPUT_ERROR, 'missing');
  await assert.rejects(runLogged(getPaymentsInput, input({ invoiceId: '  ' })), INPUT_ERROR, 'empty');
  await assert.rejects(runLogged(getPaymentsInput, input({ invoiceId: 42 })), INPUT_ERROR, 'non-string');
  await assert.rejects(runLogged(getPaymentsInput, input({ invoiceId: 'inv-1', amount: 1 })), INPUT_ERROR, 'extra key');
  await assert.rejects(runLogged(getPaymentsInput, input(['inv-1'])), INPUT_ERROR, 'array');
  await assert.rejects(runLogged(getPaymentsInput, input('{"invoiceId":"inv-1"}')), INPUT_ERROR, 'string body');
  await assert.rejects(runLogged(getPaymentsInput, input(null)), INPUT_ERROR, 'no body');
});

// --- Check Invoice (flow "Update Invoice Payments") ---

const INVOICE = {
  id: 'inv-1',
  invoice_number: 'INV-1001',
  amount_due: { amount: '1304.25', currency: 'USD' },
  external_references: [{ type: 'Customer_Custom', id: 'INV-ID-0001' }],
};
const invoiceStep = (getInvoice) => ({ getInput: { results: { invoiceId: 'inv-1' } }, getInvoice: { results: getInvoice } });

test('check-invoice: not found', async () => {
  const { data, logs } = await runLogged(checkInvoice, invoiceStep({ found: false, invoice: null }));
  assert.deepEqual(data, { ours: false, invoiceNumber: null, amountDue: null, response: { invoiceId: 'inv-1', skipped: 'NOT_FOUND' } });
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^info .*NOT_FOUND.*inv-1/);
});

test('check-invoice: not ours (no reference, other type)', async () => {
  for (const external_references of [[], undefined, [{ type: 'dealhub', id: 'X' }]]) {
    const { data, logs } = await runLogged(checkInvoice, invoiceStep({ found: true, invoice: { ...INVOICE, external_references } }));
    assert.deepEqual(data, { ours: false, invoiceNumber: null, amountDue: null, response: { invoiceId: 'inv-1', skipped: 'NOT_OURS' } });
    assert.match(logs[0], /^info .*NOT_OURS.*inv-1/);
  }
});

test('check-invoice: ours with Customer_Custom and CUSTOMER_CUSTOM', async () => {
  for (const type of ['Customer_Custom', 'CUSTOMER_CUSTOM']) {
    const invoice = { ...INVOICE, external_references: [{ type, id: 'INV-ID-0001' }] };
    const { data } = await runLogged(checkInvoice, invoiceStep({ found: true, invoice }));
    assert.deepEqual(data, { ours: true, invoiceNumber: 'INV-1001', amountDue: '1304.25', response: null });
  }
});
