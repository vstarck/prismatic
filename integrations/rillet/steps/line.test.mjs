import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run } from './_harness.mjs';

const validateLine = loadStep('validate-line.cjs');
const buildLine = loadStep('build-line.cjs');

// Runs Validate Line on line `index` of the fixture, as the loop's current item, after `change(line)`.
const check = async (change = () => {}, index = 0) => {
  const line = fixture('invoice-posted').dataPayload.invoice.invoiceItems[index];
  change(line);
  return run(validateLine, {
    getInvoicePayload: { results: { invoice: { invoiceNumber: 'INV-1001' } } },
    loopOverItems: { currentItem: line, index },
  });
};
const stopped = (error) => ({ valid: false, response: { error } });

test('validateLine accepts the fixture lines, including one without a period', async () => {
  assert.deepEqual(await check(), { valid: true });
  assert.deepEqual(await check(() => {}, 1), { valid: true });
});

test('validateLine accepts a free line', async () => {
  assert.deepEqual(await check((l) => Object.assign(l, { amount: 0, taxAmount: 0 })), { valid: true });
});

test('validateLine accepts a line without taxAmount', async () => {
  assert.deepEqual(await check((l) => delete l.taxAmount), { valid: true });
});

for (const field of ['id', 'amount', 'quantity']) {
  test(`validateLine stops a line without ${field}`, async () => {
    assert.deepEqual(
      await check((l) => delete l[field]),
      stopped(`MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid ${field}.`),
    );
  });
}

test('validateLine stops a non-numeric amount', async () => {
  assert.deepEqual(
    await check((l) => (l.amount = '100.00')),
    stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid amount.'),
  );
});

for (const field of ['taxAmount', 'periodStartDate', 'periodEndDate']) {
  test(`validateLine stops a present but non-numeric ${field}`, async () => {
    assert.deepEqual(
      await check((l) => (l[field] = 'x')),
      stopped(`MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid ${field}.`),
    );
  });
}

test('validateLine names a line by its position when it has no number', async () => {
  const result = await check((l) => {
    delete l.invoiceLineNumber;
    delete l.id;
  }, 1);
  assert.deepEqual(result, stopped('MAPPING_INCOMPLETE: line 2 of invoice INV-1001 has no valid id.'));
});

// Build Line's mapping is tested through the loop in invoice.test.mjs; these are its own failures.
const lineInput = (invoice = { invoiceNumber: 'INV-1001', currency: 'USD' }) => ({
  getInvoicePayload: { results: { invoice, charges: {} } },
  loopOverItems: { currentItem: fixture('invoice-posted').dataPayload.invoice.invoiceItems[0], index: 0 },
});

test('buildLine fails on an empty product config var', async () => {
  await assert.rejects(
    run(buildLine, lineInput(), { ...CONFIG_VARS, 'Rillet Product Id': ' ' }),
    /^Error: MAPPING_INCOMPLETE:.*Rillet Product Id/,
  );
});

test('buildLine fails without a currency', async () => {
  await assert.rejects(run(buildLine, lineInput({ invoiceNumber: 'INV-1001' })), /^Error: MAPPING_INCOMPLETE:.*currency/);
});

// Rillet's spec (2026-12): quantity minimum 0, "Zero is accepted for a usage line whose metric saw no usage"; the PRD's
// "above zero" is out of date. A negative quantity is refused by Rillet: we say so, with the value.
test('validateLine accepts a zero quantity', async () => {
  assert.deepEqual(await check((l) => (l.quantity = 0)), { valid: true });
});

test('validateLine stops a negative quantity with VALIDATION_ERROR and the value', async () => {
  assert.deepEqual(
    await check((l) => (l.quantity = -3)),
    stopped('VALIDATION_ERROR: line 1 of invoice INV-1001 has a negative quantity (-3); Rillet needs zero or more.'),
  );
});

// Half a period would be sent without one, booking the whole line on the invoice date.
test('validateLine stops a line with only one period date', async () => {
  for (const field of ['periodStartDate', 'periodEndDate']) {
    assert.deepEqual(
      await check((l) => delete l[field]),
      stopped('MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no valid period.'),
      field,
    );
  }
});
