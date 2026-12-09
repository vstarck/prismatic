import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run } from './_harness.mjs';

const creditMemoPayload = loadStep('credit-memo-payload.cjs');
const creditMemoLines = loadStep('credit-memo-lines.cjs');
const buildCreditMemo = loadStep('build-credit-memo.cjs');
const creditMemoResponse = loadStep('credit-memo-response.cjs');

// DealHub → Rillet credit memos (design 2026-12-09). The fixture has the shape of the real event of 2026-12-08, with
// invented values. Its dates are timestamps (12:41 UTC), not local midnights.
const trigger = (data) => ({ creditMemoSyncTrigger: { results: { body: { data } } } });
const event = (change = () => {}) => {
  const body = fixture('credit-memo-sync');
  change(body);
  return body;
};
const memo = (change) => (b) => change(b.dataPayload.creditMemo);
const payload = async (change) => run(creditMemoPayload, trigger(event(change)));
const lines = async (change) => {
  const p = await payload(change);
  assert.equal(p.valid, true, JSON.stringify(p));
  return run(creditMemoLines, { getCreditMemoPayload: { results: p } });
};
const stopped = (error) => ({ valid: false, response: { error } });

// --- Get Credit Memo Payload ---

test('creditMemoPayload reads the event', async () => {
  const p = await payload();
  assert.equal(p.valid, true);
  assert.equal(p.number, 'CM-0001');
  assert.equal(p.document, 'credit memo CM-0001');
  assert.equal(p.date, '2026-12-08'); // 12:41 UTC: its UTC day, not rounded to the next midnight
  assert.equal(p.currency, 'USD');
  assert.deepEqual(p.entity, { entityId: 'ENT-0001', displayId: 'ENT-1', name: 'Test Selling Entity' });
  assert.equal(p.idempotencyKey, 'dealhub:credit-memo:CM-0001');
  assert.equal(p.accountSyncRequest.eventType, 'Credit Memo Sync');
  assert.equal(p.accountSyncRequest.syncSourceId, 'CM-0001');
  assert.equal(p.accountSyncRequest.syncSourceDocument, 'credit memo CM-0001'); // Account Sync's failure names the memo
  assert.equal(p.accountSyncRequest.calledFromInvoicePosted, true);
  assert.equal(p.accountSyncRequest.entityId, 'ACCT-0001');
  assert.deepEqual(p.accountSyncRequest.dataPayload.accountSyncData, { objectType: 'ACCOUNT', erpInternalId: 'RCU-1' });
  assert.equal(p.accountSyncRequest.dataPayload.billingAddress, null);
});

test('creditMemoPayload: a whole-hour date is a local midnight, rounded as invoice dates', async () => {
  // 2026-12-08T03:00Z = midnight in UTC−3; 2026-12-07T23:00Z = midnight in UTC+1: both the 8th.
  for (const seconds of [1796698800, 1796684400]) {
    assert.equal((await payload(memo((m) => (m.creditMemoDate = seconds)))).date, '2026-12-08');
  }
});

test('creditMemoPayload falls back to postedDate, and never dates the memo in the future', async () => {
  assert.equal((await payload(memo((m) => delete m.creditMemoDate))).date, '2026-12-08');
  const future = Math.floor(Date.now() / 1000) + 3 * 86400 + 600;
  const today = new Date().toISOString().slice(0, 10);
  assert.equal((await payload(memo((m) => (m.creditMemoDate = future)))).date, today);
});

test('creditMemoPayload refuses what it can not sync', async () => {
  assert.deepEqual(
    await payload(memo((m) => (m.status = 'DRAFT'))),
    stopped('VALIDATION_ERROR: credit memo CM-0001 is DRAFT, not POSTED.'),
  );
  assert.deepEqual(
    await payload(memo((m) => (m.lineItems = []))),
    stopped('MAPPING_INCOMPLETE: credit memo CM-0001 has no lines.'),
  );
  assert.deepEqual(
    await payload(memo((m) => delete m.currencyCode)),
    stopped('MAPPING_INCOMPLETE: credit memo CM-0001 has no currency.'),
  );
  assert.deepEqual(
    await payload((b) => {
      delete b.account;
      delete b.dataPayload.account;
    }),
    stopped('MAPPING_INCOMPLETE: credit memo CM-0001 has no account id.'),
  );
  assert.deepEqual(
    await run(creditMemoPayload, trigger(undefined)),
    stopped('MAPPING_INCOMPLETE: the credit memo event has no body.'),
  );
});

// --- Check Lines (credit-memo-lines.cjs) ---

test('creditMemoLines returns each line with its SKU, amount and period', async () => {
  assert.deepEqual(await lines(), {
    valid: true,
    document: 'credit memo CM-0001',
    skus: ['RH-SUPPORT'],
    lines: [
      { id: '1', lineNo: '1', charge: 'Support', sku: 'RH-SUPPORT', amount: '80.00', start: '2026-12-08', end: '2026-12-08' },
    ],
  });
});

test('creditMemoLines: a period end is exclusive, but never before its start', async () => {
  const day = 86400;
  const result = await lines(memo((m) => {
    m.lineItems[0].startDate = 1796698800; // 2026-12-08, local midnight
    m.lineItems[0].endDate = 1796698800 + 31 * day; // 2027-01-08, exclusive
  }));
  assert.deepEqual([result.lines[0].start, result.lines[0].end], ['2026-12-08', '2027-01-07']);
});

test('creditMemoLines: a line without a period has none', async () => {
  const result = await lines(memo((m) => {
    delete m.lineItems[0].startDate;
    delete m.lineItems[0].endDate;
  }));
  assert.deepEqual([result.lines[0].start, result.lines[0].end], [null, null]);
});

const secondLine = (change) => memo((m) => m.lineItems.push({ ...m.lineItems[0], ...change }));

test('creditMemoLines refuses a line with tax', async () => {
  assert.deepEqual(
    await lines(secondLine({ taxAmount: 5 })),
    stopped("TAX_NOT_SUPPORTED: credit memo CM-0001 line 2 has tax (5); Rillet credit memos need a tax rate DealHub doesn't send."),
  );
});

test('creditMemoLines refuses negative amounts and a zero total', async () => {
  assert.deepEqual(
    await lines(memo((m) => (m.lineItems[0].amount = -1))),
    stopped('VALIDATION_ERROR: credit memo CM-0001 line 1 has a negative amount (-1).'),
  );
  assert.deepEqual(
    await lines(memo((m) => (m.lineItems[0].amount = 'x'))),
    stopped('MAPPING_INCOMPLETE: credit memo CM-0001 line 1 has no valid amount.'),
  );
  assert.deepEqual(
    await lines(memo((m) => (m.lineItems[0].amount = 0))),
    stopped('VALIDATION_ERROR: credit memo CM-0001 has a zero total.'),
  );
});

test('creditMemoLines refuses a charge in no plan, by own keys only', async () => {
  for (const chargeId of ['CHRG-UNKNOWN', '__proto__', 'constructor']) {
    assert.deepEqual(
      await lines(memo((m) => (m.lineItems[0].chargeId = chargeId))),
      stopped('MAPPING_INCOMPLETE: credit memo CM-0001 line 1 has no plan for its charge.'),
      chargeId,
    );
  }
});

test('creditMemoLines refuses a plan without product, and a product without SKU', async () => {
  assert.deepEqual(
    await lines((b) => (b.dataPayload.plans['PLAN-0001'].productId = 'PRODUCT-MISSING')),
    stopped('MAPPING_INCOMPLETE: credit memo CM-0001 line 1 (Support) has no product SKU.'),
  );
  assert.deepEqual(
    await lines((b) => delete b.dataPayload.products['PRODUCT-0001'].sku),
    stopped('MAPPING_INCOMPLETE: credit memo CM-0001 line 1 (Support) has no product SKU.'),
  );
});

test('creditMemoLines refuses more than 100 distinct SKUs', async () => {
  const result = await lines((b) => {
    const { plans, products, creditMemo } = b.dataPayload;
    for (let i = 0; i < 101; i++) {
      plans[`PLAN-${i}`] = { id: `PLAN-${i}`, productId: `PRODUCT-${i}`, charges: [{ id: `CHRG-${i}`, name: `C${i}` }] };
      products[`PRODUCT-${i}`] = { id: `PRODUCT-${i}`, sku: `SKU-${i}` };
      creditMemo.lineItems.push({ ...creditMemo.lineItems[0], chargeId: `CHRG-${i}` });
    }
  });
  assert.equal(result.valid, false);
  assert.match(result.response.error, /^VALIDATION_ERROR: credit memo CM-0001 has 102 distinct SKUs/);
});

// --- Build Credit Memo ---

test('buildCreditMemo builds Rillet\'s body', async () => {
  const p = await payload();
  const checked = await run(creditMemoLines, { getCreditMemoPayload: { results: p } });
  const body = await run(buildCreditMemo, {
    getCreditMemoPayload: { results: p },
    checkLines: { results: checked },
    syncAccount: { results: { id: 'RCU-1' } },
    getSubsidiary: { results: { subsidiaryId: 'SUB-1' } },
    resolveProducts: { results: { resolved: true, productByLine: { 1: 'RP-1' } } },
  }, CONFIG_VARS);
  assert.deepEqual(body, {
    credit_memo_number: 'CM-0001',
    customer_id: 'RCU-1',
    subsidiary_id: 'SUB-1',
    credit_memo_date: '2026-12-08',
    external_references: [{ type: 'dealhub', id: 'CM-0001' }],
    items: [
      {
        description: 'Support',
        price: { product_id: 'RP-1', quantity: 1, amount_per_unit: { amount: '80.00', currency: 'USD' } },
        revenue: { period: { start: '2026-12-08', end: '2026-12-08' } },
      },
    ],
  });
});

// --- Build Credit Memo Response ---

test('creditMemoResponse answers the router with the Rillet id and the DealHub number', async () => {
  const getCreditMemoPayload = { results: { number: 'CM-0001' } };
  assert.deepEqual(
    await run(creditMemoResponse, {
      getCreditMemoPayload,
      findCreditMemo: { results: { found: false, creditMemo: null } },
      createCreditMemo: { results: { creditMemo: { id: 'RCM-1' } } },
    }),
    { response: { id: 'RCM-1', tranId: 'CM-0001', message: 'Success. Rillet created credit memo CM-0001.' } },
  );
  assert.deepEqual(
    await run(creditMemoResponse, {
      getCreditMemoPayload,
      findCreditMemo: { results: { found: true, creditMemo: { id: 'RCM-9' } } },
    }),
    { response: { id: 'RCM-9', tranId: 'CM-0001', message: 'Success. Rillet already had credit memo CM-0001.' } },
  );
});
