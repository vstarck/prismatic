import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run } from './_harness.mjs';

const applicationInput = loadStep('application-input.cjs');
const checkApplication = loadStep('check-application.cjs');
const applicationResponse = loadStep('application-response.cjs');

// DealHub → Rillet credit memo applications (design 2026-12-09, Campfire's rules on Rillet's full-set endpoint). The
// fixture has the shape of the real event of 2026-12-08, with invented values.
const trigger = (data) => ({ creditMemoApplicationSyncTrigger: { results: { body: { data } } } });
const event = (change = () => {}) => {
  const body = fixture('credit-memo-application');
  change(body.dataPayload, body);
  return body;
};
const input = async (change) => run(applicationInput, trigger(event(change)));
const stopped = (error) => ({ valid: false, response: { error } });
const usd = (amount) => ({ amount, currency: 'USD' });

// --- Get Application Input ---

test('applicationInput reads the event', async () => {
  assert.deepEqual(await input(), {
    valid: true,
    settlementId: 'APP-0001',
    creditMemoId: 'RCM-1',
    invoiceId: 'RIN-1',
    creditMemoNumber: 'CM-0001',
    invoiceNumber: 'INV-1001',
    amount: '50.00',
    date: '2026-12-08', // 14:10 UTC: its UTC day
    expectedInvoiceBalance: null,
    expectedCreditMemoBalance: null,
  });
});

test('applicationInput keeps expected balances when DealHub sends them', async () => {
  const result = await input((p) => {
    p.expectedInvoiceBalance = 1000;
    p.expectedCreditMemoBalance = '80';
  });
  assert.deepEqual([result.expectedInvoiceBalance, result.expectedCreditMemoBalance], ['1000.00', '80.00']);
});

test('applicationInput rounds amounts to cents', async () => {
  assert.equal((await input((p) => (p.settlementApplication.amount = 0.1 + 0.2))).amount, '0.30');
  assert.equal((await input((p) => (p.settlementApplication.amount = '50'))).amount, '50.00');
});

test('applicationInput refuses what it can not apply', async () => {
  assert.deepEqual(
    await input((p) => (p.settlementApplication.applicationType = 'UNAPPLY_CREDIT')),
    stopped('VALIDATION_ERROR: credit memo application APP-0001: application type UNAPPLY_CREDIT is not supported.'),
  );
  assert.deepEqual(
    await input((p) => delete p.creditMemoSyncData.erpInternalId),
    stopped('CREDIT_MEMO_NOT_FOUND_IN_ERP: credit memo CM-0001 is not in Rillet yet: sync it, then resync the application.'),
  );
  assert.deepEqual(
    await input((p) => delete p.invoiceSyncData),
    stopped('INVOICE_NOT_FOUND_IN_ERP: invoice INV-1001 is not in Rillet yet: sync it, then resync the application.'),
  );
  for (const amount of [0, -5, 'x']) {
    const result = await input((p) => (p.settlementApplication.amount = amount));
    assert.equal(result.valid, false, String(amount));
    assert.match(result.response.error, /^VALIDATION_ERROR: credit memo application APP-0001 has no positive amount/);
  }
  assert.deepEqual(
    await run(applicationInput, trigger(undefined)),
    stopped('MAPPING_INCOMPLETE: the credit memo application event has no body.'),
  );
});

// --- Check Application ---

const MEMO = {
  id: 'RCM-1',
  customer_id: 'RCU-1',
  remaining_amount: usd('80.00'),
  applications: [{ id: 'RA-9', invoice_id: 'RIN-7', amount: usd('10.00'), application_date: '2026-12-01' }],
  external_references: [{ type: 'dealhub', id: 'CM-0001' }],
};
const INVOICE = {
  id: 'RIN-1',
  customer_id: 'RCU-1',
  amount_due: usd('1000.00'),
  external_references: [{ type: 'Customer_Custom', id: 'INV-1001' }],
};
const check = async ({ memo = MEMO, invoice = INVOICE, change } = {}) =>
  run(checkApplication, {
    getApplicationInput: { results: await input(change) },
    getCreditMemo: { results: memo ? { found: true, creditMemo: memo } : { found: false, creditMemo: null } },
    getInvoice: { results: invoice ? { found: true, invoice } : { found: false, invoice: null } },
  }, CONFIG_VARS);
const refused = (error) => ({ ok: false, response: { error } });
// The memo's other application as Rillet takes it back: request fields only (no id).
const OTHER = { invoice_id: 'RIN-7', amount: usd('10.00'), application_date: '2026-12-01' };
const LABEL = { creditMemoNumber: 'CM-0001', invoiceNumber: 'INV-1001', settlementId: 'APP-0001', amount: '50.00', currency: 'USD', dueAfter: '950.00' };

test('checkApplication adds the application and keeps the memo\'s others', async () => {
  assert.deepEqual(await check(), {
    ok: true,
    alreadyApplied: false,
    creditMemoId: 'RCM-1',
    applications: [OTHER, { invoice_id: 'RIN-1', amount: usd('50.00'), application_date: '2026-12-08' }],
    label: LABEL,
  });
});

test('checkApplication adds to an existing application on the invoice, keeping its date', async () => {
  const memo = { ...MEMO, applications: [...MEMO.applications, { id: 'RA-1', invoice_id: 'RIN-1', amount: usd('20'), application_date: '2026-12-02' }] };
  const result = await check({ memo });
  assert.deepEqual(result.applications, [OTHER, { invoice_id: 'RIN-1', amount: usd('70.00'), application_date: '2026-12-02' }]);
});

test('checkApplication: the same amount already on the invoice is a re-send (Campfire\'s rule)', async () => {
  const memo = { ...MEMO, applications: [{ id: 'RA-1', invoice_id: 'RIN-1', amount: usd('50'), application_date: '2026-12-08' }] };
  assert.deepEqual(await check({ memo }), { ok: true, alreadyApplied: true, applicationId: 'RA-1', label: LABEL });
});

test('checkApplication with expected balances: already applied, or a mismatch naming both', async () => {
  const expecting = (p) => {
    p.expectedInvoiceBalance = 1000;
    p.expectedCreditMemoBalance = 80;
  };
  const applied = { ...MEMO, remaining_amount: usd('30'), applications: [{ id: 'RA-1', invoice_id: 'RIN-1', amount: usd('50'), application_date: '2026-12-08' }] };
  const result = await check({ memo: applied, invoice: { ...INVOICE, amount_due: usd('950') }, change: expecting });
  assert.equal(result.alreadyApplied, true);
  assert.equal(result.applicationId, 'RA-1');
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, amount_due: usd('999') }, change: expecting }),
    refused('BALANCE_MISMATCH: DealHub expected invoice INV-1001 at 1000.00 USD and credit memo CM-0001 at 80.00 USD; Rillet has 999.00 USD and 80.00 USD.'),
  );
});

test('checkApplication refuses more than the memo or the invoice can take', async () => {
  assert.deepEqual(
    await check({ memo: { ...MEMO, remaining_amount: usd('0') } }),
    refused('BALANCE_MISMATCH: credit memo CM-0001 has 0.00 USD left; the application is 50.00 USD.'),
  );
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, amount_due: usd('49.99') } }),
    refused('BALANCE_MISMATCH: invoice INV-1001 has 49.99 USD due; the application is 50.00 USD.'),
  );
});

test('checkApplication refuses a memo or invoice that is missing or not ours', async () => {
  const memoMissing = 'CREDIT_MEMO_NOT_FOUND_IN_ERP: Rillet credit memo RCM-1 is not credit memo CM-0001 of this integration.';
  const invoiceMissing = 'INVOICE_NOT_FOUND_IN_ERP: Rillet invoice RIN-1 is not invoice INV-1001 of this integration.';
  assert.deepEqual(await check({ memo: null }), refused(memoMissing));
  assert.deepEqual(await check({ memo: { ...MEMO, external_references: [{ type: 'dealhub', id: 'CM-9' }] } }), refused(memoMissing));
  assert.deepEqual(await check({ invoice: null }), refused(invoiceMissing));
  assert.deepEqual(await check({ invoice: { ...INVOICE, external_references: [] } }), refused(invoiceMissing));
  // The memo's reference type in any case, as stored.
  const mixed = { ...MEMO, external_references: [{ type: 'DealHub', id: 'CM-0001' }] };
  assert.equal((await check({ memo: mixed })).ok, true);
});

test('checkApplication refuses another customer\'s invoice and another currency', async () => {
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, customer_id: 'RCU-2' } }),
    refused('VALIDATION_ERROR: credit memo CM-0001 and invoice INV-1001 belong to different Rillet customers.'),
  );
  assert.deepEqual(
    await check({ invoice: { ...INVOICE, amount_due: { amount: '1000', currency: 'EUR' } } }),
    refused('CURRENCY_MISMATCH: credit memo CM-0001 is in USD, Rillet invoice INV-1001 in EUR.'),
  );
});

// --- Build Application Response ---

test('applicationResponse answers with the Rillet application id and the settlement id', async () => {
  const checked = { ok: true, alreadyApplied: false, creditMemoId: 'RCM-1', applications: [], label: LABEL };
  const getApplicationInput = { results: { invoiceId: 'RIN-1' } };
  assert.deepEqual(
    await run(applicationResponse, {
      getApplicationInput,
      checkApplication: { results: checked },
      applyCreditMemo: { results: { creditMemo: { applications: [{ id: 'RA-9', invoice_id: 'RIN-7' }, { id: 'RA-1', invoice_id: 'RIN-1' }] } } },
    }),
    { response: { id: 'RA-1', tranId: 'APP-0001', message: 'Success. Rillet applied CM-0001 to INV-1001 (50.00 USD). Amount due now 950.00 USD.' } },
  );
  assert.deepEqual(
    await run(applicationResponse, {
      getApplicationInput,
      checkApplication: { results: { ok: true, alreadyApplied: true, applicationId: 'RA-1', label: LABEL } },
    }),
    { response: { id: 'RA-1', tranId: 'APP-0001', message: 'Success. Rillet already had this application of CM-0001 on INV-1001.' } },
  );
  await assert.rejects(
    run(applicationResponse, {
      getApplicationInput,
      checkApplication: { results: checked },
      applyCreditMemo: { results: { creditMemo: { applications: [{ id: 'RA-9', invoice_id: 'RIN-7' }] } } },
    }),
    { message: 'CREDIT_MEMO_APPLY_FAILED: Rillet kept no application of CM-0001 on INV-1001.' },
  );
});
