import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run } from './_harness.mjs';

const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const mapCustomFields = loadStep('map-custom-fields.cjs');

// DealHub invoice standard fields → Rillet invoice metadata (design 2026-12-18): rows the admin adds on the Custom
// Fields page ("Invoice Standard Field Map"), read from the trigger body's dataPayload.invoice, after the custom rows.
const STD = 'Invoice Standard Field Map';
const PO_ROW = { 'DealHub Field': 'purchaseOrderNumber', 'Rillet Field': 'metadata.po' };

/** The custom-fields fixture with standard fields set (INV-000016's shape), changed by `change(invoice)`. */
const body = (change = () => {}) => {
  const data = fixture('invoice-posted-custom-fields');
  Object.assign(data.dataPayload.invoice, { purchaseOrderNumber: '123456', note: 'notes', total: 10 });
  change(data.dataPayload.invoice);
  return data;
};

/** Runs Map Custom Fields as Invoice Posted does: the trigger and Get Invoice Payload's results. */
const map = async (options = {}) => {
  const { custom = [], change, logger } = options;
  const standard = 'standard' in options ? options.standard : [PO_ROW];
  const data = body(change);
  const trigger = { invoicePostedTrigger: { results: { body: { data } } } };
  const payload = await run(getInvoicePayload, trigger);
  const stepResults = { ...trigger, getInvoicePayload: { results: payload } };
  const configVars = { ...CONFIG_VARS, 'Invoice Custom Field Map': custom, [STD]: standard };
  if (!logger) return run(mapCustomFields, stepResults, configVars);
  return (await mapCustomFields({ logger, configVars }, stepResults)).data;
};

const recorder = () => {
  const lines = [];
  const log = (level) => (text) => lines.push(`${level}: ${text}`);
  return { lines, logger: { info: log('info'), warn: log('warn'), error: log('error'), debug: log('debug') } };
};

test('a standard field goes to its Rillet key', async () => {
  assert.deepEqual(await map(), { hasMetadata: true, metadata: { 'metadata.po': '123456' }, warnings: [] });
});

test('an invoice without the field writes nothing and warns nothing', async () => {
  for (const value of [undefined, null, '', '   ']) {
    const result = await map({
      change: (invoice) => {
        if (value === undefined) delete invoice.purchaseOrderNumber;
        else invoice.purchaseOrderNumber = value;
      },
    });
    assert.deepEqual(result, { hasMetadata: false, metadata: {}, warnings: [] }, String(value));
  }
});

test('numbers go as text, 0 included', async () => {
  const result = await map({
    standard: [
      { 'DealHub Field': 'totalDiscount', 'Rillet Field': 'metadata.discount' },
      { 'DealHub Field': 'exchangeRate', 'Rillet Field': 'metadata.rate' },
    ],
    change: (invoice) => Object.assign(invoice, { totalDiscount: 0, exchangeRate: 1.25 }),
  });
  assert.deepEqual(result.metadata, { 'metadata.discount': '0', 'metadata.rate': '1.25' });
  assert.deepEqual(result.warnings, []);
});

test('objects, arrays and booleans are skipped silently', async () => {
  const result = await map({
    standard: ['billingContact', 'invoiceItems', 'purchaseOrderRequired', 'total'].map((name) => ({
      'DealHub Field': name,
      'Rillet Field': `metadata.${name}`,
    })),
    change: (invoice) => Object.assign(invoice, { purchaseOrderRequired: true, total: Number.NaN }),
  });
  assert.deepEqual(result, { hasMetadata: false, metadata: {}, warnings: [] });
});

test('Notes never reach Rillet or the logs', async () => {
  const { lines, logger } = recorder();
  const result = await map({ standard: [{ ...PO_ROW, Notes: 'secret text' }], logger });
  assert.deepEqual(result.metadata, { 'metadata.po': '123456' });
  assert.equal(JSON.stringify(result).includes('secret text'), false);
  assert.equal(lines.some((line) => line.includes('secret text')), false);
});

test('inherited names write nothing', async () => {
  const result = await map({
    standard: ['constructor', '__proto__', 'toString', 'hasOwnProperty'].map((name) => ({
      'DealHub Field': name,
      'Rillet Field': `metadata.${name}`,
    })),
  });
  assert.deepEqual(result, { hasMetadata: false, metadata: {}, warnings: [] });
});

test('inherited names as Rillet keys: no false conflict', async () => {
  const custom = { custom_field_1: 'toString' };
  const result = await map({ custom, standard: [{ 'DealHub Field': 'note', 'Rillet Field': '__proto__' }] });
  assert.equal(Object.hasOwn(result.metadata, 'toString'), true);
  assert.equal(result.metadata.toString, 'wrtitten value');
  assert.equal(Object.hasOwn(result.metadata, '__proto__'), true);
  assert.equal(Object.getOwnPropertyDescriptor(result.metadata, '__proto__').value, 'notes');
  assert.deepEqual(result.warnings, []);
});

test('a note: line breaks become spaces; over 256 characters is warned by name', async () => {
  const row = { 'DealHub Field': 'note', 'Rillet Field': 'metadata.note' };
  const multi = await map({ standard: [row], change: (invoice) => (invoice.note = 'line 1\r\n  line 2\nline 3') });
  assert.deepEqual(multi.metadata, { 'metadata.note': 'line 1 line 2 line 3' });
  const long = await map({ standard: [row], change: (invoice) => (invoice.note = 'y'.repeat(257)) });
  assert.deepEqual(long.metadata, {});
  assert.deepEqual(long.warnings, ['note is longer than 256 characters']);
});

test('custom rows first: a Rillet key taken by a custom field → the standard one warned', async () => {
  const result = await map({
    custom: { custom_field_1: 'metadata.po' },
    standard: [PO_ROW],
  });
  assert.deepEqual(result.metadata, { 'metadata.po': 'wrtitten value' });
  assert.deepEqual(result.warnings, ['purchaseOrderNumber not sent: metadata.po already takes custom_field_1']);
});

test('rows with an empty side, an empty var, JSON text or malformed JSON', async () => {
  const halves = [{ 'DealHub Field': 'purchaseOrderNumber' }, { 'Rillet Field': 'metadata.po' }, { 'DealHub Field': ' ', 'Rillet Field': 'metadata.x' }];
  assert.deepEqual(await map({ standard: halves }), { hasMetadata: false, metadata: {}, warnings: [] });
  for (const standard of [undefined, null, '', [], {}]) {
    assert.deepEqual(await map({ standard }), { hasMetadata: false, metadata: {}, warnings: [] }, String(standard));
  }
  assert.deepEqual((await map({ standard: JSON.stringify([PO_ROW]) })).metadata, { 'metadata.po': '123456' });
  assert.deepEqual(await map({ standard: '[not json' }), {
    hasMetadata: false,
    metadata: {},
    warnings: ['the Invoice Standard Field Map is not valid JSON'],
  });
});

test('the log names what is written', async () => {
  const { lines, logger } = recorder();
  await map({
    custom: { custom_field_1: 'metadata.cf1' },
    standard: [PO_ROW, { 'DealHub Field': 'note', 'Rillet Field': 'metadata.note' }],
    logger,
  });
  const info = lines.filter((line) => line.startsWith('info: '));
  assert.equal(info.length, 1);
  for (const key of ['metadata.cf1', 'metadata.po', 'metadata.note']) assert.ok(info[0].includes(key), key);
  assert.equal(info[0].includes('123456'), false);
});

// Follow-ups of the final review (2026-12-18): personal data never leaves, even typed; the warnings say "Invoice fields".
test('personal data is never sent, even typed', async () => {
  const { lines, logger } = recorder();
  const result = await map({
    standard: [{ 'DealHub Field': 'generatedBy', 'Rillet Field': 'metadata.by' }],
    change: (invoice) => (invoice.generatedBy = 'someone@example.com'),
    logger,
  });
  assert.deepEqual(result.metadata, {});
  assert.deepEqual(result.warnings, ['generatedBy not sent: personal data']);
  assert.equal(lines.some((line) => line.includes('example.com')), false);
});

test('warnings say Invoice fields', async () => {
  const { lines, logger } = recorder();
  await map({ standard: [{ 'DealHub Field': 'note', 'Rillet Field': 'metadata.note' }], change: (i) => (i.note = 'z'.repeat(300)), logger });
  const warns = lines.filter((line) => line.startsWith('warn: '));
  assert.equal(warns.length, 1);
  assert.ok(warns[0].startsWith('warn: Invoice fields: '), warns[0]);
});
