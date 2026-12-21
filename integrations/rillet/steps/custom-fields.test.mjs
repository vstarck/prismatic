import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run } from './_harness.mjs';

const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const mapCustomFields = loadStep('map-custom-fields.cjs');

// DealHub invoice custom fields → Rillet invoice metadata (design 2026-12-11). The fixture carries INV-000013's three
// custom fields as the DEV event sent them (STRING, MULTISELECT_PICKLIST, PICKLIST; odd characters on purpose).
const ROWS = [
  { 'DealHub Custom Field': 'custom_field_1', 'Rillet Field': 'metadata.cf1' },
  { 'DealHub Custom Field': 'multifield_1', 'Rillet Field': 'metadata.multi' },
  { 'DealHub Custom Field': 'pickfield_1', 'Rillet Field': 'metadata.pick' },
];
const payload = async (change = () => {}) => {
  const body = fixture('invoice-posted-custom-fields');
  change(body.dataPayload.invoice.customFields, body);
  return run(getInvoicePayload, { invoicePostedTrigger: { results: { body: { data: body } } } });
};
const map = async (rows = ROWS, change) =>
  run(mapCustomFields, { getInvoicePayload: { results: await payload(change) } }, { ...CONFIG_VARS, 'Invoice Custom Field Map': rows });
const field = (fields, name) => Object.values(fields).find((f) => f.name === name);

test('getInvoicePayload keeps invoice.customFields', async () => {
  assert.equal(Object.keys((await payload()).invoice.customFields).length, 3);
});

test("mapCustomFields: STRING, PICKLIST and MULTISELECT go as DealHub's value, verbatim", async () => {
  assert.deepEqual(await map(), {
    hasMetadata: true,
    metadata: {
      'metadata.cf1': 'wrtitten value',
      'metadata.multi': 'Value "3"; Value >2<; Value \'4\'',
      'metadata.pick': ">Weird Value',;><",
    },
    warnings: [],
  });
});

test('mapCustomFields matches by name, then by label, case-insensitively', async () => {
  const result = await map([
    { 'DealHub Custom Field': 'CF1', 'Rillet Field': 'metadata.a' },
    { 'DealHub Custom Field': 'CUSTOM_FIELD_1', 'Rillet Field': 'metadata.b' },
    { 'DealHub Custom Field': 'customFields.pickfield_1', 'Rillet Field': 'metadata.c' },
  ]);
  assert.deepEqual(result.metadata, {
    'metadata.a': 'wrtitten value',
    'metadata.b': 'wrtitten value',
    'metadata.c': ">Weird Value',;><",
  });
});

test('mapCustomFields joins the selections with "; " when value is empty', async () => {
  const result = await map(ROWS.slice(1, 2), (fields) => {
    field(fields, 'multifield_1').value = '';
  });
  assert.equal(result.metadata['metadata.multi'], 'Value "3"; Value >2<; Value \'4\'');
});

test('mapCustomFields skips empty or absent values, and rows without a Rillet field, without a warning', async () => {
  const result = await map(
    [...ROWS, { 'DealHub Custom Field': 'pickfield_1', 'Rillet Field': '' }],
    (fields) => {
      delete field(fields, 'custom_field_1').value;
      field(fields, 'pickfield_1').value = '   ';
      field(fields, 'pickfield_1').selections = [];
    },
  );
  assert.deepEqual(result, { hasMetadata: true, metadata: { 'metadata.multi': 'Value "3"; Value >2<; Value \'4\'' }, warnings: [] });
});

test('mapCustomFields: line breaks become single spaces; over 256 characters is not sent and is warned', async () => {
  const result = await map(ROWS.slice(0, 1), (fields) => {
    field(fields, 'custom_field_1').value = 'a\r\n b\nc';
  });
  assert.equal(result.metadata['metadata.cf1'], 'a b c');
  const long = await map(ROWS.slice(0, 1), (fields) => {
    field(fields, 'custom_field_1').value = 'x'.repeat(257);
  });
  assert.deepEqual(long.metadata, {});
  assert.equal(long.hasMetadata, false);
  assert.deepEqual(long.warnings, ['custom_field_1 is longer than 256 characters']);
  assert.equal(long.warnings.join('').includes('xxx'), false);
});

// Option C (2026-12-15): a mapped name the event didn't carry is info, not a warning (a stale saved key can't be removed
// from the page; an invoice without the field is normal). Not in warnings, so not in the response's message.
test('mapCustomFields logs a mapped field DealHub did not send as info, naming the ones it sent', async () => {
  const lines = [];
  const logger = { info: (t) => lines.push(`info: ${t}`), warn: (t) => lines.push(`warn: ${t}`) };
  const stepResults = { getInvoicePayload: { results: await payload() } };
  const configVars = { ...CONFIG_VARS, 'Invoice Custom Field Map': [{ 'DealHub Custom Field': 'gone_field', 'Rillet Field': 'metadata.g' }, ...ROWS.slice(0, 1)] };
  const { data } = await mapCustomFields({ logger, configVars }, stepResults);
  assert.deepEqual(data.metadata, { 'metadata.cf1': 'wrtitten value' });
  assert.deepEqual(data.warnings, []);
  assert.ok(lines.includes('info: Invoice fields not on this invoice: gone_field (DealHub sent custom_field_1, multifield_1, pickfield_1)'), lines.join('\n'));
  assert.equal(lines.some((l) => l.startsWith('warn: ')), false);
});

test('mapCustomFields: two rows to the same Rillet field, the first value wins and the other is warned', async () => {
  const result = await map([
    { 'DealHub Custom Field': 'custom_field_1', 'Rillet Field': 'metadata.x' },
    { 'DealHub Custom Field': 'pickfield_1', 'Rillet Field': 'metadata.x' },
  ]);
  assert.deepEqual(result.metadata, { 'metadata.x': 'wrtitten value' });
  assert.deepEqual(result.warnings, ['pickfield_1 not sent: metadata.x already takes custom_field_1']);
});

test('mapCustomFields: the config var empty, "", JSON text or malformed', async () => {
  for (const rows of [null, '', []]) {
    assert.deepEqual(await map(rows), { hasMetadata: false, metadata: {}, warnings: [] }, String(rows));
  }
  const absent = await run(mapCustomFields, { getInvoicePayload: { results: await payload() } }, { 'Rillet SKU Field': 'DealHub SKU' });
  assert.deepEqual(absent, { hasMetadata: false, metadata: {}, warnings: [] });
  assert.equal((await map(JSON.stringify(ROWS))).hasMetadata, true);
  assert.deepEqual(await map('{not json'), { hasMetadata: false, metadata: {}, warnings: ['the Invoice Custom Field Map is not valid JSON'] });
});

test('mapCustomFields: an invoice without custom fields is silent, mapped or not', async () => {
  const strip = (_fields, body) => {
    delete body.dataPayload.invoice.customFields;
  };
  assert.deepEqual(await map([], strip), { hasMetadata: false, metadata: {}, warnings: [] });
  assert.deepEqual((await map(ROWS.slice(0, 1), strip)).warnings, []);
});

test('mapCustomFields ignores the old "Invoice Custom Fields" key (v36)', async () => {
  const result = await run(mapCustomFields, { getInvoicePayload: { results: await payload() } }, { ...CONFIG_VARS, 'Invoice Custom Fields': ROWS });
  assert.deepEqual(result, { hasMetadata: false, metadata: {}, warnings: [] });
});

// The page's layout B (rillet v29, 2026-12-14) saves { <DealHub name>: <Rillet key> }; v36's rows above still work.
const MAPPING = { custom_field_1: 'metadata.cf1', pickfield_1: 'metadata.pick', multifield_1: 'metadata.multi' };

test("mapCustomFields reads the page's object: STRING, PICKLIST, MULTISELECT", async () => {
  const expected = {
    hasMetadata: true,
    metadata: {
      'metadata.cf1': 'wrtitten value',
      'metadata.multi': 'Value "3"; Value >2<; Value \'4\'',
      'metadata.pick': ">Weird Value',;><",
    },
    warnings: [],
  };
  assert.deepEqual(await map(MAPPING), expected);
  assert.deepEqual(await map(JSON.stringify(MAPPING)), expected);
});

test('mapCustomFields: None stored as absent, "" or null maps nothing, silently', async () => {
  assert.deepEqual(await map({ custom_field_1: '', pickfield_1: null }), { hasMetadata: false, metadata: {}, warnings: [] });
  assert.deepEqual(await map({}), { hasMetadata: false, metadata: {}, warnings: [] });
});

test('mapCustomFields: two names to one Rillet key, the first by name wins whatever the key order', async () => {
  const result = await map({ pickfield_1: 'metadata.x', custom_field_1: 'metadata.x' });
  assert.deepEqual(result.metadata, { 'metadata.x': 'wrtitten value' });
  assert.deepEqual(result.warnings, ['pickfield_1 not sent: metadata.x already takes custom_field_1']);
});

test("mapCustomFields: an object name DealHub didn't send is not a warning", async () => {
  const result = await map({ renamed_field: 'metadata.g', custom_field_1: 'metadata.cf1' });
  assert.deepEqual(result.metadata, { 'metadata.cf1': 'wrtitten value' });
  assert.deepEqual(result.warnings, []);
});

// --- Note Custom Fields: what wasn't written, in the run's log and the response's message (DealHub shows the router's
// success text, TARGET Q24); the response the router reads ({ id, tranId }) never changes. ---
const noteCustomFields = loadStep('note-custom-fields.cjs');
const RESPONSE = { id: 'RINV-1', tranId: 'INV-1001' };
const note = (mapped, update) => {
  const warnings = [];
  const logger = { info() {}, warn: (m) => warnings.push(m), error() {}, debug() {} };
  const stepResults = {
    buildInvoiceResponse: { results: { held: false, response: RESPONSE } },
    mapCustomFields: { results: { hasMetadata: true, metadata: { 'metadata.cf1': 'x' }, warnings: [], ...mapped } },
    ...(update === undefined ? {} : { updateInvoiceMetadata: update }),
  };
  return noteCustomFields({ logger, configVars: {} }, stepResults).then((r) => ({ ...r.data, logged: warnings }));
};

test('noteCustomFields: nothing mapped, or everything written → the response unchanged', async () => {
  assert.deepEqual(await note({ hasMetadata: false, metadata: {} }), { response: RESPONSE, logged: [] });
  assert.deepEqual(await note({}, { results: { held: false, metadata: {} } }), { response: RESPONSE, logged: [] });
});

test("noteCustomFields: the map's warnings → one sentence, logged and in the message", async () => {
  const result = await note({ warnings: ['custom_field_1 is longer than 256 characters'] }, { results: { held: false } });
  const sentence = 'Invoice fields not written: custom_field_1 is longer than 256 characters.';
  assert.deepEqual(result, { response: { ...RESPONSE, message: sentence }, logged: [sentence] });
});

test("noteCustomFields: Rillet refused the write (ignored step error) → the sentence names Rillet's error", async () => {
  for (const update of [
    { error: { message: 'VALIDATION_ERROR: Rillet answered 400.' } },
    { results: { error: { message: 'VALIDATION_ERROR: Rillet answered 400.' } } },
    { error: 'VALIDATION_ERROR: Rillet answered 400.' },
  ]) {
    const { response } = await note({}, update);
    assert.equal(response.message, 'Invoice fields not written: Rillet refused them (VALIDATION_ERROR: Rillet answered 400.).');
    assert.deepEqual([response.id, response.tranId], [RESPONSE.id, RESPONSE.tranId]);
  }
});

test('noteCustomFields: held for approval, or no result at all after a mapped write', async () => {
  assert.equal((await note({}, { results: { held: true } })).response.message, 'Invoice fields not written: they wait for approval in Rillet.');
  assert.equal((await note({}, {})).response.message, 'Invoice fields not written: Rillet gave no answer.');
});

test('noteCustomFields joins several reasons with "; "', async () => {
  const { response } = await note({ warnings: ['a is longer than 256 characters'] }, { error: { message: 'X' } });
  assert.equal(response.message, 'Invoice fields not written: a is longer than 256 characters; Rillet refused them (X).');
});

test('noteCustomFields never forwards a whole error object, only its message or status', async () => {
  const leaky = { status: 400, config: { headers: { Authorization: 'Bearer SECRET' } }, response: { data: 'Jane Doe' } };
  const { response, logged } = await note({}, { results: { error: leaky } });
  assert.equal(response.message, 'Invoice fields not written: Rillet refused them (HTTP 400).');
  assert.equal(JSON.stringify([response, logged]).includes('SECRET'), false);
  assert.equal(JSON.stringify([response, logged]).includes('Jane Doe'), false);
  assert.equal((await note({}, { error: {} })).response.message, 'Invoice fields not written: Rillet refused them (no reason given).');
});
