// Flows "Rillet Webhook" and "Update Invoice Payments": the steps that don't call DealHub (dealhub.test.mjs has those).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

const getEvent = loadStep('get-event.cjs');
const getPaymentsInput = loadStep('get-payments-input.cjs');
const checkInvoice = loadStep('check-invoice.cjs');

/** Runs a step with a logger that records every line as "<level> <message>". Returns { data, logs }. */
const runLogged = async (step, stepResults, configVars = {}) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars }, stepResults);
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
  assert.deepEqual(data, { shouldContinue: true, reason: null, flowInput: { invoiceId: 'inv-1' } });
});

test('get-event: other entity or event is ignored and logged', async () => {
  for (const over of [{ entity: 'CUSTOMER' }, { event: 'UPDATED' }]) {
    const { data, logs } = await runLogged(getEvent, event(over));
    assert.deepEqual(data, { shouldContinue: false, reason: 'event_not_handled', flowInput: null });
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
  assert.deepEqual(data, { invoiceId: 'inv-1', shouldContinue: true });
});

// The instance's lever ("Payment Sync", org-only): it can switch Rillet → DealHub off, never on.
test('get-payments-input: Payment Sync lets the run go on by default, empty, As DealHub and Inbound only', async () => {
  for (const value of [undefined, '', 'As DealHub', 'Inbound only (Rillet -> DealHub)']) {
    const { data, logs } = await runLogged(getPaymentsInput, input({ invoiceId: 'inv-1' }), { 'Payment Sync': value });
    assert.deepEqual(data, { invoiceId: 'inv-1', shouldContinue: true }, String(value));
    assert.deepEqual(logs, [], String(value));
  }
});

test('get-payments-input: Payment Sync Outbound only or Off stops the run, with a log line naming the invoice', async () => {
  for (const value of ['Outbound only (DealHub -> Rillet)', 'Off']) {
    const { data, logs } = await runLogged(getPaymentsInput, input({ invoiceId: 'inv-1' }), { 'Payment Sync': value });
    assert.deepEqual(data, { invoiceId: 'inv-1', shouldContinue: false, reason: 'inbound_switched_off' }, value);
    assert.deepEqual(logs, [`info Rillet → DealHub payments are switched off in this instance (Payment Sync = ${value}): invoice inv-1 not synced.`]);
  }
});

test('get-payments-input: an unknown Payment Sync value throws, and bad input still throws first', async () => {
  await assert.rejects(runLogged(getPaymentsInput, input({ invoiceId: 'inv-1' }), { 'Payment Sync': 'inbound' }), {
    message: 'Payment Sync has an unknown value: expected As DealHub, Inbound only (Rillet -> DealHub), Outbound only (DealHub -> Rillet) or Off',
  });
  await assert.rejects(runLogged(getPaymentsInput, input({}), { 'Payment Sync': 'Off' }), INPUT_ERROR);
});

// v10's labels (before the arrows): an instance still set to one fails loudly instead of guessing.
test('get-payments-input: the old labels Inbound only and Outbound only are unknown values', async () => {
  for (const value of ['Inbound only', 'Outbound only']) {
    await assert.rejects(runLogged(getPaymentsInput, input({ invoiceId: 'inv-1' }), { 'Payment Sync': value }), /unknown value/, value);
  }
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
  total: { amount: '1500', currency: 'USD' },
  external_references: [{ type: 'Customer_Custom', id: 'INV-ID-0001' }],
};
const invoiceStep = (getInvoice) => ({ getInput: { results: { invoiceId: 'inv-1' } }, getInvoice: { results: getInvoice } });

// A signed event named this invoice, so Rillet has it: a connection that can't see it points at another Rillet org or
// environment than the webhook. Fail loudly instead of stopping quietly (maintainer, 2026-11-23).
test('check-invoice: not found fails the run, naming the likely misconfiguration', async () => {
  await assert.rejects(runLogged(checkInvoice, invoiceStep({ found: false, invoice: null })), {
    message: 'Rillet invoice inv-1 not found: the Rillet Connection may point at another Rillet org or environment than the webhook',
  });
});

test('check-invoice: not ours (no reference, other type)', async () => {
  for (const external_references of [[], undefined, [{ type: 'dealhub', id: 'X' }]]) {
    const { data, logs } = await runLogged(checkInvoice, invoiceStep({ found: true, invoice: { ...INVOICE, external_references } }));
    assert.deepEqual(data, { shouldContinue: false, reason: 'invoice_not_ours', invoiceId: 'inv-1', invoiceNumber: null, amountDue: null, total: null });
    assert.deepEqual(logs, ['info Rillet invoice inv-1 was not created by this integration (no CUSTOMER_CUSTOM reference). Skipping.']);
  }
});

test('check-invoice: ours with Customer_Custom and CUSTOMER_CUSTOM', async () => {
  for (const type of ['Customer_Custom', 'CUSTOMER_CUSTOM']) {
    const invoice = { ...INVOICE, external_references: [{ type, id: 'INV-ID-0001' }] };
    const { data } = await runLogged(checkInvoice, invoiceStep({ found: true, invoice }));
    assert.deepEqual(data, { shouldContinue: true, reason: null, invoiceId: 'inv-1', invoiceNumber: 'INV-1001', amountDue: '1304.25', total: '1500' });
  }
});

// --- Get Missing Payments (flow "Update Invoice Payments") ---

const getMissingPayments = loadStep('get-missing-payments.cjs');
const buildPaymentsResponse = loadStep('build-payments-response.cjs');

const rp = (id, status, amount, date = '2026-11-19', currency = 'USD') => ({ id, status, amount: { amount, currency }, date, account_code: '11111', invoice_id: 'inv-1' });
const missingFor = ({ total = '1000', rillet = [], dealhub = [] }) => ({
  getInput: { results: { invoiceId: 'inv-1' } },
  checkInvoice: { results: { ours: true, invoiceNumber: 'INV-1001', total, response: null } },
  listInvoicePayments: { results: { payments: rillet } },
  getDealhubPayments: { results: { payments: dealhub } },
});
const ids = (data) => data.missingPayments.map((m) => m.id);

test('get-missing-payments: only SUCCESSFUL and UNCLEARED payments DealHub lacks, oldest first', async () => {
  const rillet = [
    rp('p4', 'SUCCESSFUL', '10', '2026-11-20'),
    rp('p1', 'SUCCESSFUL', '10', '2026-11-18'),
    rp('p3', 'UNCLEARED', '10', '2026-11-19'),
    rp('p2', 'SUCCESSFUL', '10', '2026-11-19'),
    rp('p5', 'FAILED', '10', '2026-11-17'),
    rp('p6', 'SUCCESSFUL', '10', '2026-11-17'),
  ];
  const dealhub = [{ id: 'dh-6', paymentInternalId: 'p6', amount: 10 }];
  const { data } = await runLogged(getMissingPayments, missingFor({ rillet, dealhub }));
  assert.deepEqual(ids(data), ['p1', 'p2', 'p3', 'p4']);
});

test('get-missing-payments: each missing payment carries its Rillet facts and the balance before it', async () => {
  const { data, logs } = await runLogged(getMissingPayments, missingFor({ total: '1304.25', rillet: [rp('p1', 'SUCCESSFUL', '100')] }));
  assert.deepEqual(data.missingPayments, [
    { id: 'p1', date: '2026-11-19', amount: '100', currency: 'USD', invoiceBalance: 1304.25 },
  ]);
  assert.deepEqual(logs, ['info Found 1 Rillet payment(s) missing in DealHub for invoice inv-1']);
});

// DealHub checks invoice_balance against its own balance (409 "Invoice balance amount has been updated, please refresh first.").
test('get-missing-payments: invoice_balance is DealHub\'s balance before each payment: total minus DealHub\'s payments and earlier missing ones', async () => {
  const rillet = [rp('p2', 'SUCCESSFUL', '50', '2026-11-19'), rp('p1', 'SUCCESSFUL', '100', '2026-11-18'), rp('p0', 'SUCCESSFUL', '25', '2026-11-17')];
  const dealhub = [{ id: 'dh-0', paymentInternalId: 'p0', amount: 25 }];
  const { data } = await runLogged(getMissingPayments, missingFor({ total: '1000', rillet, dealhub }));
  assert.deepEqual(data.missingPayments.map((m) => [m.id, m.invoiceBalance]), [['p1', 975], ['p2', 875]]);
});

test('get-missing-payments: a payment deleted in Rillet still counts in DealHub\'s balance (2026-11-26, INV-000001)', async () => {
  const one = (id) => rp(id, 'UNCLEARED', '1', '2026-11-18');
  const rillet = ['a', 'b', 'c', 'd', 'e', 'f'].map(one);
  const dealhub = [
    ...['a', 'b', 'c', 'd'].map((id) => ({ id: `dh-${id}`, paymentInternalId: id, amount: 1 })),
    { id: 'dh-992', paymentInternalId: 'deleted-in-rillet', amount: 992 },
  ];
  const { data } = await runLogged(getMissingPayments, missingFor({ total: '1000', rillet, dealhub }));
  assert.deepEqual(data.missingPayments.map((m) => [m.id, m.invoiceBalance]), [['e', 4], ['f', 3]]);
});

test('get-missing-payments: payments recorded in DealHub itself count in the balance too', async () => {
  const dealhub = [{ id: 'dh-1', paymentInternalId: null, amount: 100 }];
  const { data } = await runLogged(getMissingPayments, missingFor({ total: '1000', rillet: [rp('p1', 'SUCCESSFUL', '10')], dealhub }));
  assert.equal(data.missingPayments[0].invoiceBalance, 900);
});

test('get-missing-payments: a malformed invoice total or DealHub amount throws, so no wrong balance is sent', async () => {
  const rillet = [rp('p1', 'SUCCESSFUL', '10')];
  await assert.rejects(runLogged(getMissingPayments, missingFor({ total: null, rillet })), /total/);
  for (const amount of [Number.NaN, undefined]) {
    await assert.rejects(runLogged(getMissingPayments, missingFor({ rillet, dealhub: [{ id: 'dh-1', paymentInternalId: null, amount }] })), /dh-1/);
  }
});

test('get-missing-payments: invoice_balance sums decimals exactly', async () => {
  const rillet = [rp('p1', 'SUCCESSFUL', '0.10', '2026-11-18'), rp('p2', 'SUCCESSFUL', '0.20', '2026-11-19')];
  let { data } = await runLogged(getMissingPayments, missingFor({ total: '0.30', rillet }));
  assert.deepEqual(data.missingPayments.map((m) => m.invoiceBalance), [0.3, 0.2]);
  ({ data } = await runLogged(getMissingPayments, missingFor({ total: '1500', rillet: [rp('p1', 'SUCCESSFUL', '1000', '2026-11-18', 'JPY')] })));
  assert.deepEqual([data.missingPayments[0].invoiceBalance, data.missingPayments[0].currency], [1500, 'JPY']);
  ({ data } = await runLogged(getMissingPayments, missingFor({ total: '3.105', rillet: [rp('p1', 'SUCCESSFUL', '2.1', '2026-11-18')] })));
  assert.equal(data.missingPayments[0].invoiceBalance, 3.105);
});

test('get-missing-payments: DealHub payments without paymentInternalId are ignored', async () => {
  const dealhub = [{ id: 'dh-1', paymentInternalId: null, amount: 100 }, { id: 'dh-2', paymentInternalId: null, amount: 5 }];
  const { data, logs } = await runLogged(getMissingPayments, missingFor({ rillet: [rp('p1', 'SUCCESSFUL', '100')], dealhub }));
  assert.deepEqual(ids(data), ['p1']);
  assert.ok(!logs.some((l) => /no longer exists/.test(l)), logs.join('\n'));
});

test('get-missing-payments: FAILED, synced-then-FAILED and deleted are logged, not acted on', async () => {
  const rillet = [rp('p1', 'FAILED', '10'), rp('p2', 'FAILED', '10')];
  const dealhub = [
    { id: 'dh-2', paymentInternalId: 'p2', amount: 10 },
    { id: 'dh-9', paymentInternalId: 'p9', amount: 10 },
  ];
  const { data, logs } = await runLogged(getMissingPayments, missingFor({ rillet, dealhub }));
  assert.deepEqual(data.missingPayments, []);
  assert.deepEqual(logs.sort(), [
    'info Skipped FAILED Rillet payment p1',
    'info Found 0 Rillet payment(s) missing in DealHub for invoice inv-1',
    'warn Rillet payment p2 is FAILED but synced to DealHub',
    'warn Rillet payment p9 synced to DealHub no longer exists in Rillet',
  ].sort());
});

test('get-missing-payments: malformed payment throws', async () => {
  const bad = [
    [{ ...rp('p1', 'SUCCESSFUL', '10'), date: '19/11/2026' }, /p1/],
    [{ ...rp('p1', 'SUCCESSFUL', '1e3') }, /p1/],
    [{ ...rp('p1', 'SUCCESSFUL', '10'), amount: undefined }, /p1/],
    [{ ...rp('', 'SUCCESSFUL', '10') }, /#0/],
  ];
  for (const [payment, names] of bad) {
    await assert.rejects(runLogged(getMissingPayments, missingFor({ rillet: [payment] })), names);
  }
});

// --- Build Response (flow "Update Invoice Payments") ---

const responseFor = (loopResults) => ({
  getInput: { results: { invoiceId: 'inv-1' } },
  checkInvoice: { results: { ours: true, invoiceNumber: 'INV-1001', amountDue: '0', response: null } },
  loopOverItems: { results: loopResults },
});

test('build-payments-response: all ok → { id, tranId }; one failure → throws naming it; no loop results → { id, tranId }', async () => {
  const ok = (id) => ({ shouldContinue: true, reason: null, paymentId: id });
  const failed = (id) => ({ shouldContinue: false, reason: 'dealhub_http_500', paymentId: id });
  assert.deepEqual((await runLogged(buildPaymentsResponse, responseFor([ok('p1'), ok('p2')]))).data, { id: 'inv-1', tranId: 'INV-1001' });
  await assert.rejects(runLogged(buildPaymentsResponse, responseFor([ok('p1'), failed('p2'), failed('p3')])), {
    message: 'syncPayment failed for Rillet payment(s): p2, p3',
  });
  for (const none of [undefined, null, []]) {
    assert.deepEqual((await runLogged(buildPaymentsResponse, responseFor(none))).data, { id: 'inv-1', tranId: 'INV-1001' });
  }
});

// Rillet lets an UNCLEARED payment be edited after we synced it: DealHub would keep the old amount (maintainer, 2026-11-23).
test('get-missing-payments: a synced payment whose amount changed in Rillet is logged, not synced again', async () => {
  const rillet = [rp('p1', 'UNCLEARED', '120.50'), rp('p2', 'SUCCESSFUL', '100.10'), rp('p3', 'SUCCESSFUL', '5')];
  const dealhub = [
    { id: 'dh-1', paymentInternalId: 'p1', amount: 100 },
    { id: 'dh-2', paymentInternalId: 'p2', amount: 100.1 },
    { id: 'dh-3', paymentInternalId: 'p3', amount: Number.NaN },
  ];
  const { data, logs } = await runLogged(getMissingPayments, missingFor({ rillet, dealhub }));
  assert.deepEqual(data.missingPayments, []);
  assert.deepEqual(logs, [
    'warn Rillet payment p1 is 120.50 USD in Rillet but 100 in DealHub',
    'info Found 0 Rillet payment(s) missing in DealHub for invoice inv-1',
  ]);
});
