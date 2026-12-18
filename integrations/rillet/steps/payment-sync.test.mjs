import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, loadStep, run } from './_harness.mjs';

const paymentSyncInput = loadStep('payment-sync-input.cjs');
const checkPayment = loadStep('check-payment.cjs');
const paymentSyncResponse = loadStep('payment-sync-response.cjs');

// DealHub → Rillet payments (design 2026-12-08). The fixture is the real event of 2026-12-08, ids replaced.
const OUTBOUND = 'Outbound (DealHub -> Rillet)';
const ROWS = [{ 'DealHub Entity': 'ENT-0001', 'Rillet Subsidiary': 'SUB-1', 'Rillet Bank Account': '11111' }];
const CONFIG = { 'Payment Sync': OUTBOUND, 'Entity Subsidiary Mapping': ROWS };
const APPLICATION_ID = '00000000-0000-4000-8000-000000000003';

const trigger = (data) => ({ paymentSyncTrigger: { results: { body: { data } } } });
const event = (change = () => {}) => {
  const body = fixture('payment-sync');
  change(body.dataPayload);
  return body;
};
const input = (change, config = CONFIG) => run(paymentSyncInput, trigger(event(change)), config);
const refused = (error) => ({ valid: false, response: { error } });

const VALID = {
  valid: true,
  invoiceId: 'RIN-1',
  invoiceNumber: 'INV-1001',
  amount: '110.00',
  currency: 'USD',
  date: '2026-12-08',
  entityId: 'ENT-0001',
  paymentNumber: 'PAY-0001',
  idempotencyKey: `dealhub:payment:${APPLICATION_ID}`,
};

// --- Get Payment Input ---

test('paymentSyncInput reads the real event', async () => {
  assert.deepEqual(await input(), VALID);
});

test('paymentSyncInput books the amount applied to this invoice, not the whole payment', async () => {
  const result = await input((p) => (p.settlementApplication.amount = 60));
  assert.equal(result.amount, '60.00');
});

test('paymentSyncInput refuses when this instance does not run Outbound', async () => {
  for (const value of ['None', 'Inbound (Rillet -> DealHub)', '', undefined]) {
    assert.deepEqual(
      await input(undefined, { ...CONFIG, 'Payment Sync': value }),
      refused(`PAYMENT_SYNC_OFF: DealHub → Rillet payments are off in this instance (Payment Sync = ${value || 'None'}).`),
      String(value),
    );
  }
});

test('paymentSyncInput names the expected values for an unknown Payment Sync value', async () => {
  assert.deepEqual(
    await input(undefined, { ...CONFIG, 'Payment Sync': 'As DealHub' }),
    refused('PAYMENT_SYNC_OFF: Payment Sync has an unknown value (As DealHub): expected None, Outbound (DealHub -> Rillet) or Inbound (Rillet -> DealHub).'),
  );
});

test('paymentSyncInput refuses other application types and unsuccessful payments', async () => {
  assert.deepEqual(
    await input((p) => (p.settlementApplication.applicationType = 'VOID_PAYMENT')),
    refused('VALIDATION_ERROR: payment PAY-0001: application type VOID_PAYMENT is not supported.'),
  );
  assert.deepEqual(
    await input((p) => (p.payment.state = 'FAILED')),
    refused('VALIDATION_ERROR: payment PAY-0001 is FAILED, not SUCCEED.'),
  );
});

test('paymentSyncInput waits for the invoice to be in Rillet', async () => {
  assert.deepEqual(
    await input((p) => delete p.invoiceSyncData.erpInternalId),
    refused('INVOICE_NOT_FOUND_IN_ERP: invoice INV-1001 is not in Rillet yet: sync the invoice, then resync the payment.'),
  );
});

test('paymentSyncInput names a missing or invalid field', async () => {
  const cases = [
    [(p) => (p.settlementApplication.amount = 0), 'amount'],
    [(p) => delete p.payment.currencyCode, 'currency'],
    [(p) => delete p.settlementApplication.appliedOn, 'date'],
    [(p) => delete p.settlementApplication.entityId, 'entity'],
    [(p) => delete p.settlementApplication.id, 'application id'],
  ];
  for (const [change, field] of cases) {
    assert.deepEqual(await input(change), refused(`VALIDATION_ERROR: payment PAY-0001 has no valid ${field}.`), field);
  }
});

// --- Check Payment ---

const INVOICE = {
  id: 'RIN-1',
  subsidiary_id: 'SUB-1',
  status: 'UNPAID',
  amount_due: { amount: '1000', currency: 'USD' },
  external_references: [{ type: 'Customer_Custom', id: 'INV-1001' }],
};
const ACCOUNTS = [{ account_code: '11111', subsidiary_id: 'SUB-1', currency: 'USD', status: 'ACTIVE' }];

const check = ({ invoice = INVOICE, found = true, accounts = ACCOUNTS, payments = [], rows = ROWS, valid = VALID } = {}) =>
  run(checkPayment, {
    getPaymentInput: { results: valid },
    getInvoice: { results: { found, invoice: found ? invoice : null } },
    listBanks: { results: { accounts } },
    listInvoicePayments: { results: { payments } },
  }, { ...CONFIG, 'Entity Subsidiary Mapping': rows });
const stopped = (error) => ({ ok: false, response: { error } });

const CREATE = {
  invoiceId: 'RIN-1',
  amount: '110.00',
  currency: 'USD',
  date: '2026-12-08',
  accountCode: '11111',
  idempotencyKey: `dealhub:payment:${APPLICATION_ID}`,
};

test('checkPayment passes a payment that fits the amount due', async () => {
  assert.deepEqual(await check(), {
    ok: true, alreadyRecorded: false, create: CREATE, invoiceNumber: 'INV-1001', status: 'PARTIALLY_PAID',
  });
});

test('checkPayment calls an exact payment of the amount due PAID; one cent over is refused', async () => {
  const exact = await check({ invoice: { ...INVOICE, amount_due: { amount: '110', currency: 'USD' } } });
  assert.equal(exact.status, 'PAID');
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, amount_due: { amount: '109.99', currency: 'USD' } } }),
    stopped("AMOUNT_MISMATCH: payment PAY-0001 (110.00 USD) is more than Rillet's amount due on INV-1001 (109.99 USD)."),
  );
});

test('checkPayment refuses an invoice that is gone or not ours', async () => {
  const notOurs = stopped('INVOICE_NOT_FOUND_IN_ERP: Rillet invoice RIN-1 is not invoice INV-1001 of this integration.');
  assert.deepEqual(await check({ found: false }), notOurs);
  assert.deepEqual(await check({ invoice: { ...INVOICE, external_references: [{ type: 'Customer_Custom', id: 'INV-9' }] } }), notOurs);
  assert.deepEqual(await check({ invoice: { ...INVOICE, external_references: [] } }), notOurs);
});

test('checkPayment refuses another currency', async () => {
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, amount_due: { amount: '1000', currency: 'EUR' } } }),
    stopped('CURRENCY_MISMATCH: payment PAY-0001 is in USD, Rillet invoice INV-1001 in EUR.'),
  );
});

// A re-sent event for a payment that settled the invoice: Rillet already has it (design, builder check).
test('checkPayment answers already recorded when the payment no longer fits but Rillet has it', async () => {
  const existing = { id: 'RP-9', amount: { amount: '110', currency: 'USD' }, date: '2026-12-08', status: 'UNCLEARED' };
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, status: 'PAID', amount_due: { amount: '0', currency: 'USD' } }, payments: [existing] }),
    { ok: true, alreadyRecorded: true, payment: existing, invoiceNumber: 'INV-1001' },
  );
  const otherDay = { ...existing, date: '2026-12-07' };
  assert.equal((await check({ invoice: { ...INVOICE, amount_due: { amount: '0', currency: 'USD' } }, payments: [otherDay] })).ok, false);
});

// Final review: a FAILED Rillet payment is no payment; "already recorded" means a live one.
test('checkPayment does not count a FAILED Rillet payment as already recorded', async () => {
  const failed = { id: 'RP-8', amount: { amount: '110', currency: 'USD' }, date: '2026-12-08', status: 'FAILED' };
  const result = await check({ invoice: { ...INVOICE, amount_due: { amount: '0', currency: 'USD' } }, payments: [failed] });
  assert.equal(result.ok, false);
  assert.match(result.response.error, /^AMOUNT_MISMATCH:/);
});

// Final review: an invoice read without a usable amount due must refuse, never pass the amount check.
test('checkPayment refuses when Rillet gives no usable amount due', async () => {
  for (const amountDue of [{ currency: 'USD' }, { amount: 'n/a', currency: 'USD' }]) {
    const result = await check({ invoice: { ...INVOICE, amount_due: amountDue } });
    assert.deepEqual(result, stopped("AMOUNT_MISMATCH: Rillet invoice INV-1001 has no readable amount due."), JSON.stringify(amountDue));
  }
});

test('checkPayment finds a row typed by display id through the invoice subsidiary', async () => {
  const rows = [{ 'DealHub Entity': 'ENT-1', 'Rillet Subsidiary': 'SUB-1', 'Rillet Bank Account': ' 11111 ' }];
  assert.equal((await check({ rows })).create.accountCode, '11111');
});

test('checkPayment refuses a missing, foreign or inactive cash account', async () => {
  const error = stopped("CASH_ACCOUNT_NOT_MAPPED: no active Rillet bank account of the invoice's subsidiary is set for entity ENT-0001 (Subsidiaries page, column Rillet Bank Account).");
  const cases = {
    'no row': [],
    'no bank code': [{ 'DealHub Entity': 'ENT-0001', 'Rillet Subsidiary': 'SUB-1' }],
    'another subsidiary': [{ ...ROWS[0], 'Rillet Bank Account': '22222' }],
  };
  for (const [name, rows] of Object.entries(cases)) {
    const accounts = [...ACCOUNTS, { account_code: '22222', subsidiary_id: 'SUB-2', currency: 'USD', status: 'ACTIVE' }];
    assert.deepEqual(await check({ rows, accounts }), error, name);
  }
  assert.deepEqual(await check({ accounts: [{ ...ACCOUNTS[0], status: 'INACTIVE' }] }), error, 'inactive');
});

// --- Build Payment Response ---

const respond = (checked, created) =>
  run(paymentSyncResponse, {
    checkPayment: { results: checked },
    ...(created ? { createInvoicePayment: { results: created } } : {}),
  });

test('paymentSyncResponse answers the router with the Rillet payment id', async () => {
  assert.deepEqual(
    await respond({ ok: true, alreadyRecorded: false, invoiceNumber: 'INV-1001', status: 'PARTIALLY_PAID' }, { payment: { id: 'RP-1' } }),
    { response: { id: 'RP-1', tranId: 'RP-1', message: 'Success. Rillet recorded the payment on INV-1001. Rillet invoice status: PARTIALLY_PAID.' } },
  );
  assert.deepEqual(
    await respond({ ok: true, alreadyRecorded: true, invoiceNumber: 'INV-1001', payment: { id: 'RP-9' } }),
    { response: { id: 'RP-9', tranId: 'RP-9', message: 'Success. Rillet already had this payment on INV-1001.' } },
  );
});

test('paymentSyncResponse fails without a Rillet payment id', async () => {
  await assert.rejects(respond({ ok: true, alreadyRecorded: false, invoiceNumber: 'INV-1001', status: 'PAID' }, { payment: {} }), /PAYMENT_CREATE_FAILED/);
});

// Notes (design 2026-12-18): a Subsidiaries row with Notes checks exactly as without.
test("checkPayment: a row's Notes changes nothing", async () => {
  const withNotes = ROWS.map((row) => ({ ...row, Notes: 'ENT-1 keeps the old invoices; DHUS replaces it' }));
  assert.deepEqual(await check({ rows: withNotes }), await check());
});
