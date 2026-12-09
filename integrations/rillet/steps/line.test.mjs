import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run } from './_harness.mjs';

const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const checkLines = loadStep('check-lines.cjs');
const buildLine = loadStep('build-line.cjs');

// Runs Check Lines on the fixture's payload after `change(line)` on line `index` (and `changeBody(body)`).
const check = async (change = () => {}, index = 0, changeBody = () => {}) => {
  const body = fixture('invoice-posted');
  change(body.dataPayload.invoice.invoiceItems[index]);
  changeBody(body);
  const p = await run(getInvoicePayload, { invoicePostedTrigger: { results: { body: { data: body } } } });
  return run(checkLines, { getInvoicePayload: { results: p } });
};
const stopped = (error) => ({ valid: false, response: { error } });
const ok = (result) => assert.equal(result.valid, true, JSON.stringify(result));

test('checkLines accepts the fixture lines, including one without a period', async () => {
  ok(await check());
});

test('checkLines names its document for Resolve Products', async () => {
  assert.equal((await check()).document, 'invoice INV-1001');
});

test('checkLines accepts a free line', async () => {
  ok(await check((l) => Object.assign(l, { amount: 0, taxAmount: 0 })));
});

test('checkLines accepts a line without taxAmount', async () => {
  ok(await check((l) => delete l.taxAmount));
});

for (const field of ['id', 'amount', 'quantity']) {
  test(`checkLines stops a line without ${field}`, async () => {
    assert.deepEqual(
      await check((l) => delete l[field]),
      stopped(`MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid ${field}.`),
    );
  });
}

test('checkLines stops a non-numeric amount', async () => {
  assert.deepEqual(
    await check((l) => (l.amount = '100.00')),
    stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid amount.'),
  );
});

for (const field of ['taxAmount', 'periodStartDate', 'periodEndDate']) {
  test(`checkLines stops a present but non-numeric ${field}`, async () => {
    assert.deepEqual(
      await check((l) => (l[field] = 'x')),
      stopped(`MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid ${field}.`),
    );
  });
}

test('checkLines names a line by its position when it has no number', async () => {
  const result = await check((l) => {
    delete l.invoiceLineNumber;
    delete l.id;
  }, 1);
  assert.deepEqual(result, stopped('MAPPING_INCOMPLETE: line 2 of invoice INV-1001 has no valid id.'));
});

// Rillet's spec (2026-12): quantity minimum 0, "Zero is accepted for a usage line whose metric saw no usage"; the PRD's
// "above zero" is out of date. A negative quantity is refused by Rillet: we say so, with the value.
test('checkLines accepts a zero quantity', async () => {
  ok(await check((l) => (l.quantity = 0)));
});

test('checkLines stops a negative quantity with VALIDATION_ERROR and the value', async () => {
  assert.deepEqual(
    await check((l) => (l.quantity = -3)),
    stopped('VALIDATION_ERROR: line 1 of invoice INV-1001 has a negative quantity (-3); Rillet needs zero or more.'),
  );
});

// Half a period would be sent without one, booking the whole line on the invoice date.
test('checkLines stops a line with only one period date', async () => {
  for (const field of ['periodStartDate', 'periodEndDate']) {
    assert.deepEqual(
      await check((l) => delete l[field]),
      stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid period.'),
      field,
    );
  }
});

// Product mapping (design 2026-12-08): line → plan → product `sku`, checked before any Rillet call.
test('checkLines returns each line\'s SKU and the distinct SKUs', async () => {
  assert.deepEqual(await check(), {
    valid: true,
    document: 'invoice INV-1001',
    skus: ['RH-ENTERPISE'],
    lines: [
      { id: 'LINE-1', lineNo: '1', charge: 'Enterprise Plan', sku: 'RH-ENTERPISE' },
      { id: 'LINE-2', lineNo: '2', charge: 'CHRG-UNKNOWN', sku: 'RH-ENTERPISE' },
    ],
  });
});

const setSku = (sku) => (b) => (b.dataPayload.products['PRODUCT-0001'].sku = sku);

test('checkLines trims the SKU', async () => {
  const result = await check(() => {}, 0, setSku('  RH-ENTERPISE '));
  assert.deepEqual(result.skus, ['RH-ENTERPISE']);
  assert.equal(result.lines[0].sku, 'RH-ENTERPISE');
});

for (const planId of [undefined, 'PLAN-NONE', '__proto__', 'constructor']) {
  test(`checkLines stops a line whose plan ${JSON.stringify(planId)} is not in the event`, async () => {
    assert.deepEqual(
      await check((l) => (l.planId = planId)),
      stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no plan in the event.'),
    );
  });
}

test("checkLines stops a line whose plan's product is not in the event", async () => {
  assert.deepEqual(
    await check(() => {}, 0, (b) => delete b.dataPayload.products['PRODUCT-0001']),
    stopped("MAPPING_INCOMPLETE: line 1 of invoice INV-1001: its plan's product is not in the event."),
  );
});

for (const sku of [null, '', '   ', 'A'.repeat(101), 'AB\nC', 42]) {
  test(`checkLines stops a product SKU ${JSON.stringify(sku).slice(0, 20)}`, async () => {
    assert.deepEqual(
      await check(() => {}, 0, setSku(sku)),
      stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001: its DealHub product has no valid SKU.'),
    );
  });
}

test('checkLines reports the first failing line in line order', async () => {
  const both = await check((l) => (l.planId = 'PLAN-NONE'), 0, (b) => delete b.dataPayload.invoice.invoiceItems[1].amount);
  assert.deepEqual(both, stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no plan in the event.'));
  assert.deepEqual(
    await check((l) => delete l.amount, 1),
    stopped('MAPPING_INCOMPLETE: line 2 of invoice INV-1001 has no valid amount.'),
  );
});

// Find Products takes 1 to 100 SKUs (rillet v22): say so with a code here, not with the component's input error.
test('checkLines stops an invoice without lines', async () => {
  assert.deepEqual(
    await check(() => {}, 0, (b) => (b.dataPayload.invoice.invoiceItems = [])),
    stopped('MAPPING_INCOMPLETE: invoice INV-1001 has no lines.'),
  );
});

test('checkLines stops an invoice with more than 100 distinct SKUs', async () => {
  const manySkus = (b) => {
    const [line] = b.dataPayload.invoice.invoiceItems;
    b.dataPayload.invoice.invoiceItems = Array.from({ length: 101 }, (_, i) => ({
      ...line, id: `LINE-${i}`, invoiceLineNumber: String(i + 1), planId: `PLAN-${i}`,
    }));
    for (let i = 0; i < 101; i++) {
      b.dataPayload.plans[`PLAN-${i}`] = { id: `PLAN-${i}`, productId: `PRODUCT-${i}`, charges: [] };
      b.dataPayload.products[`PRODUCT-${i}`] = { id: `PRODUCT-${i}`, sku: `SKU-${i}` };
    }
  };
  assert.deepEqual(
    await check(() => {}, 0, manySkus),
    stopped('VALIDATION_ERROR: invoice INV-1001 has 101 distinct SKUs; Rillet product lookups take at most 100 per invoice.'),
  );
});

// Build Line's mapping is tested through the loop in invoice.test.mjs; these are its own failures.
const lineInput = (invoice = { invoiceNumber: 'INV-1001', currency: 'USD' }, productByLine = { 'LINE-1': 'RP-1' }) => ({
  getInvoicePayload: { results: { invoice, charges: {} } },
  resolveProducts: { results: { resolved: true, productByLine } },
  loopOverItems: { currentItem: fixture('invoice-posted').dataPayload.invoice.invoiceItems[0], index: 0 },
});

test('buildLine takes its product from Resolve Products', async () => {
  assert.equal((await run(buildLine, lineInput())).product_id, 'RP-1');
});

test('buildLine fails without a resolved product', async () => {
  await assert.rejects(
    run(buildLine, lineInput(undefined, {})),
    /^Error: MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no resolved product\./,
  );
});

test('buildLine fails without a currency', async () => {
  await assert.rejects(run(buildLine, lineInput({ invoiceNumber: 'INV-1001' })), /^Error: MAPPING_INCOMPLETE:.*currency/);
});
