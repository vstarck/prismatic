import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, loadStep, run } from './_harness.mjs';

const getNewSkus = loadStep('get-new-skus.cjs');
const resolveProducts = loadStep('resolve-products.cjs');

// Product mapping (design 2026-12-08). Check Lines' result: lines 1 and 3 carry SKU A, line 2 SKU B.
const CHECKED = {
  valid: true,
  document: 'invoice INV-1001',
  skus: ['A', 'B'],
  lines: [
    { id: 'L1', lineNo: '1', charge: 'Enterprise Plan', sku: 'A' },
    { id: 'L2', lineNo: '2', charge: 'Support', sku: 'B' },
    { id: 'L3', lineNo: '3', charge: 'Add On', sku: 'A' },
  ],
};
const FIELD = { id: 'F1', name: 'DealHub SKU' };
const product = (id, name, status = 'ACTIVE') => ({ id, name, status });
const result = (value, valueId, products = [], deactivated = false) => ({ value, valueId, deactivated, products });
const found = (results) => ({ fieldFound: true, field: FIELD, results });
const added = ({ added = [], present = [], clashes = [] } = {}) => ({ field: FIELD, added, present, clashes });
const CONFIG = { ...CONFIG_VARS, 'Rillet SKU Field': 'DealHub SKU' };

const newSkus = (findProducts) => run(getNewSkus, { findProducts: { results: findProducts } });
const resolve = (findProducts, addFieldValues, configVars = CONFIG) =>
  run(resolveProducts, {
    getInvoicePayload: { results: { invoice: { invoiceNumber: 'INV-1001' } } },
    checkLines: { results: CHECKED },
    findProducts: { results: findProducts },
    ...(addFieldValues ? { addFieldValues: { results: addFieldValues } } : {}),
  }, configVars);
const failure = (error) => ({ resolved: false, response: { error } });
const onlyB = (reason) => `PRODUCT_NOT_MAPPED: invoice INV-1001: SKU "B" on line 2 (Support): ${reason}.`;
// A mapped, B as given.
const withB = (b) => found([result('A', 'V1', [product('P1', 'Enterprise Platform')]), b]);

test('getNewSkus lists the values the field lacks', async () => {
  assert.deepEqual(await newSkus(withB(result('B', null))), { hasNewSkus: true, newSkus: ['B'] });
  assert.deepEqual(await newSkus(withB(result('B', 'V2'))), { hasNewSkus: false, newSkus: [] });
  assert.deepEqual(await newSkus({ fieldFound: false, field: null, results: [] }), { hasNewSkus: false, newSkus: [] });
});

test('resolves each line to the one active product', async () => {
  const findProducts = found([
    result('A', 'V1', [product('P1', 'Enterprise Platform'), product('P9', 'Old Platform', 'INACTIVE')]),
    result('B', 'V2', [product('P2', 'Support')]),
  ]);
  assert.deepEqual(await resolve(findProducts), { resolved: true, productByLine: { L1: 'P1', L2: 'P2', L3: 'P1' } });
});

test('a missing field stops with MAPPING_INCOMPLETE', async () => {
  assert.deepEqual(
    await resolve({ fieldFound: false, field: null, results: [] }),
    failure('MAPPING_INCOMPLETE: Rillet has no field named "DealHub SKU" (config var "Rillet SKU Field"): create it in Rillet, visible on Product.'),
  );
});

test('lists every unmapped SKU in one PRODUCT_NOT_MAPPED', async () => {
  const findProducts = found([
    result('A', null),
    result('B', 'V2', [product('P2', 'Data Storage'), product('P3', 'API Calls')]),
  ]);
  assert.deepEqual(
    await resolve(findProducts, added({ added: [{ value: 'A', valueId: 'V9' }] })),
    failure(
      'PRODUCT_NOT_MAPPED: invoice INV-1001: SKU "A" on line 1 (Enterprise Plan), line 3 (Add On): added to Rillet\'s ' +
        '"DealHub SKU" field: choose it on a Rillet product, then resync; SKU "B" on line 2 (Support): 2 active Rillet ' +
        'products carry it (Data Storage, API Calls).',
    ),
  );
});

const NO_PRODUCT = 'no Rillet product carries it in "DealHub SKU": choose it on a product, then resync';

test('a known value without products is not mapped', async () => {
  assert.deepEqual(await resolve(withB(result('B', 'V2'))), failure(onlyB(NO_PRODUCT)));
});

test('a value another run just added is not mapped', async () => {
  assert.deepEqual(await resolve(withB(result('B', null)), added({ present: ['B'] })), failure(onlyB(NO_PRODUCT)));
});

test('a clash quotes Rillet and says what to change', async () => {
  const clash = added({ clashes: [{ value: 'B', detail: 'Value "b" already exists.' }] });
  assert.deepEqual(
    await resolve(withB(result('B', null)), clash),
    failure(onlyB('Rillet refused it as a duplicate of an existing value (Value "b" already exists.): change the SKU in DealHub or rename the Rillet value')),
  );
});

test('a deactivated value is not mapped, even with an active product', async () => {
  assert.deepEqual(
    await resolve(withB(result('B', 'V2', [product('P2', 'Support')], true))),
    failure(onlyB('deactivated in Rillet\'s "DealHub SKU" field')),
  );
});

test('a value carried only by an inactive product is not mapped', async () => {
  assert.deepEqual(
    await resolve(withB(result('B', 'V2', [product('P2', 'Old Plan', 'INACTIVE')]))),
    failure(onlyB('its Rillet product Old Plan is inactive')),
  );
});

test('reads the field name from the config var', async () => {
  const outcome = await resolve(withB(result('B', 'V2')), undefined, { ...CONFIG, 'Rillet SKU Field': ' SKU 2 ' });
  assert.equal(outcome.response.error, onlyB('no Rillet product carries it in "SKU 2": choose it on a product, then resync'));
});

// Credit Memo Sync (design 2026-12-09) reuses Resolve Products: the failure names Check Lines' document.
test('resolveProducts names the document Check Lines reports', async () => {
  const run2 = await run(resolveProducts, {
    checkLines: { results: { ...CHECKED, document: 'credit memo CM-0001' } },
    findProducts: { results: withB(result('B', 'V2')) },
  }, CONFIG);
  assert.equal(run2.resolved, false);
  assert.match(run2.response.error, /^PRODUCT_NOT_MAPPED: credit memo CM-0001: SKU "B"/);
});
