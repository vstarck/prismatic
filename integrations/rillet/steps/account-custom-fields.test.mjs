// Account custom fields → Rillet customer metadata (design 2026-12-15): the account's customFields reach Account
// Sync, Map Account Custom Fields applies the rules (clears only from account events), Note logs what wasn't written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, loadStep, run } from './_harness.mjs';

const accountSyncInput = loadStep('account-sync-input.cjs');
const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const creditMemoPayload = loadStep('credit-memo-payload.cjs');

const FIELDS = { 'CF-1': { type: 'STRING', name: 'segment', label: 'Segment', value: 'Enterprise' } };
const OTHER = { 'CF-2': { type: 'STRING', name: 'region', label: 'Region', value: 'EMEA' } };

// --- Task 1: the account's customFields travel with it ---

const syncInput = (change) => {
  const body = fixture('order-executed');
  change(body);
  return run(accountSyncInput, { accountSyncTrigger: { results: { body: { data: body } } } });
};

test('account-sync-input: carries dataPayload.account.customFields, else data.account.customFields, else null', async () => {
  assert.deepEqual((await syncInput((b) => { b.dataPayload.account.customFields = FIELDS; })).customFields, FIELDS);
  assert.deepEqual((await syncInput((b) => { b.account.customFields = FIELDS; })).customFields, FIELDS);
  assert.equal((await syncInput(() => {})).customFields, null);
  const both = await syncInput((b) => {
    b.dataPayload.account.customFields = FIELDS;
    b.account.customFields = OTHER;
  });
  assert.deepEqual(both.customFields, FIELDS);
});

test('get-invoice-payload: accountSyncRequest carries the account customFields', async () => {
  const payload = async (change) => {
    const body = fixture('invoice-posted');
    change(body);
    return run(getInvoicePayload, { invoicePostedTrigger: { results: { body: { data: body } } } });
  };
  const withFields = await payload((b) => { b.dataPayload.account.customFields = FIELDS; });
  assert.deepEqual(withFields.accountSyncRequest.dataPayload.account.customFields, FIELDS);
  const onEnvelope = await payload((b) => { b.account.customFields = FIELDS; });
  assert.deepEqual(onEnvelope.accountSyncRequest.dataPayload.account.customFields, FIELDS);
  assert.equal((await payload(() => {})).accountSyncRequest.dataPayload.account.customFields, null);
});

test('credit-memo-payload: accountSyncRequest carries the account customFields', async () => {
  const payload = async (change) => {
    const body = fixture('credit-memo-sync');
    change(body);
    return run(creditMemoPayload, { creditMemoSyncTrigger: { results: { body: { data: body } } } });
  };
  const withFields = await payload((b) => { b.dataPayload.account.customFields = FIELDS; });
  assert.deepEqual(withFields.accountSyncRequest.dataPayload.account.customFields, FIELDS);
  assert.equal((await payload(() => {})).accountSyncRequest.dataPayload.account.customFields, null);
});

// --- Task 2: Map Account Custom Fields ---

const mapAccountCustomFields = loadStep('map-account-custom-fields.cjs');

const MAP = { segment: 'metadata.segment', tier: 'metadata.tier', products: 'metadata.products' };
const fields = (list) =>
  Object.fromEntries(list.map((f, i) => [`CF-${i + 1}`, { type: 'STRING', label: f.name, selections: [], ...f }]));
const mapRun = async ({ customFields, map = MAP, carried = false, customerId = 'cus-1' } = {}) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await mapAccountCustomFields({ logger, configVars: { 'Account Custom Field Map': map } }, {
    getAccountInput: { results: { accountId: 'acc-1', customFields, calledFromInvoicePosted: carried } },
    buildAccountResponse: { results: { customerId } },
  });
  return { data, logs };
};
const ALL = fields([
  { name: 'segment', value: 'Enterprise' },
  { name: 'tier', type: 'PICKLIST', value: 'Gold', selections: ['Gold'] },
  { name: 'products', type: 'MULTISELECT_PICKLIST', value: '', selections: ['Platform', 'Support'] },
]);

test('mapAccountCustomFields: STRING, PICKLIST, MULTISELECT values are set', async () => {
  const { data } = await mapRun({ customFields: ALL });
  assert.deepEqual(data, {
    hasMetadata: true,
    metadata: { 'metadata.products': 'Platform; Support', 'metadata.segment': 'Enterprise', 'metadata.tier': 'Gold' },
    cleared: [],
    warnings: [],
  });
});

test('mapAccountCustomFields: a present empty field is cleared on an account event', async () => {
  const { data, logs } = await mapRun({ customFields: fields([{ name: 'segment', value: '' }]), map: { segment: 'metadata.segment' } });
  assert.deepEqual(data, { hasMetadata: true, metadata: { 'metadata.segment': null }, cleared: ['metadata.segment'], warnings: [] });
  assert.ok(logs.some((l) => l === 'info Account custom fields cleared: metadata.segment'));
});

test('mapAccountCustomFields: a carried copy never clears', async () => {
  const { data, logs } = await mapRun({ customFields: fields([{ name: 'segment' }]), map: { segment: 'metadata.segment' }, carried: true });
  assert.deepEqual(data, { hasMetadata: false, metadata: {}, cleared: [], warnings: [] });
  assert.ok(!logs.some((l) => /cleared/.test(l)));
});

test('mapAccountCustomFields: a field absent from the event, or no customFields at all, touches nothing and only logs info', async () => {
  for (const customFields of [fields([{ name: 'other', value: 'x' }]), null, undefined, 'text']) {
    const { data, logs } = await mapRun({ customFields, map: { segment: 'metadata.segment' } });
    assert.deepEqual(data, { hasMetadata: false, metadata: {}, cleared: [], warnings: [] }, String(customFields));
    assert.ok(logs.some((l) => l.startsWith('info ')), String(customFields));
    assert.ok(!logs.some((l) => l.startsWith('warn ')), String(customFields));
  }
});

test('mapAccountCustomFields: no customerId → nothing, silently', async () => {
  const { data, logs } = await mapRun({ customFields: ALL, customerId: null });
  assert.deepEqual(data, { hasMetadata: false, metadata: {}, cleared: [], warnings: [] });
  assert.deepEqual(logs, []);
});

test('mapAccountCustomFields: two fields to one key — a value wins over an empty one; both empty clear once', async () => {
  const map = { a_first: 'metadata.segment', b_second: 'metadata.segment' };
  const one = await mapRun({ map, customFields: fields([{ name: 'a_first', value: '' }, { name: 'b_second', value: 'Mid' }]) });
  assert.deepEqual(one.data.metadata, { 'metadata.segment': 'Mid' });
  assert.deepEqual(one.data.cleared, []);
  const both = await mapRun({ map, customFields: fields([{ name: 'a_first' }, { name: 'b_second', value: ' ' }]) });
  assert.deepEqual(both.data.metadata, { 'metadata.segment': null });
  assert.deepEqual(both.data.cleared, ['metadata.segment']);
  const twoValues = await mapRun({ map, customFields: fields([{ name: 'a_first', value: 'A' }, { name: 'b_second', value: 'B' }]) });
  assert.deepEqual(twoValues.data.metadata, { 'metadata.segment': 'A' });
  assert.deepEqual(twoValues.data.warnings, ['b_second not sent: metadata.segment already takes a_first']);
  const oneMissing = await mapRun({ map, customFields: fields([{ name: 'a_first' }]) });
  assert.deepEqual(oneMissing.data.metadata, {}, 'a field absent from the event blocks the clear');
});

test('mapAccountCustomFields: over 256 characters is warned and not sent; line breaks become spaces', async () => {
  const map = { segment: 'metadata.segment', tier: 'metadata.tier' };
  const { data } = await mapRun({ map, customFields: fields([{ name: 'segment', value: 'x'.repeat(257) }, { name: 'tier', value: 'a\r\n b' }]) });
  assert.deepEqual(data.metadata, { 'metadata.tier': 'a b' });
  assert.deepEqual(data.warnings, ['segment is longer than 256 characters']);
});

test('mapAccountCustomFields: the config var empty, "", JSON text, malformed (warned), unmapped rows ignored', async () => {
  const customFields = fields([{ name: 'segment', value: 'E' }]);
  for (const map of [null, '', {}, { segment: '' }, { segment: null }]) {
    assert.deepEqual((await mapRun({ map, customFields })).data.metadata, {}, String(JSON.stringify(map)));
  }
  assert.deepEqual((await mapRun({ map: JSON.stringify({ segment: 'metadata.segment' }), customFields })).data.metadata, { 'metadata.segment': 'E' });
  assert.deepEqual((await mapRun({ map: '{bad', customFields })).data.warnings, ['the Account Custom Field Map is not valid JSON']);
});

test('mapAccountCustomFields: values never appear in logs or warnings', async () => {
  const marker = 'SECRET-VALUE-42';
  const map = { segment: 'metadata.segment', tier: 'metadata.tier' };
  const { data, logs } = await mapRun({ map, customFields: fields([{ name: 'segment', value: marker }, { name: 'tier', value: marker + 'x'.repeat(300) }]) });
  assert.ok(![...logs, ...data.warnings].some((l) => l.includes(marker)));
});

test('mapAccountCustomFields: findField and valueOf are verbatim copies of map-custom-fields.cjs', async () => {
  const { readFileSync } = await import('node:fs');
  const text = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const block = (src, name) => src.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`))?.[0];
  for (const name of ['findField', 'valueOf']) {
    const original = block(text('./map-custom-fields.cjs'), name);
    assert.ok(original, name);
    assert.equal(block(text('./map-account-custom-fields.cjs'), name), original, name);
  }
});

// --- Task 3: Note Account Custom Fields ---

const noteAccountCustomFields = loadStep('note-account-custom-fields.cjs');

const noteRun = async (mapped, update) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const stepResults = { mapAccountCustomFields: { results: mapped } };
  if (update !== undefined) stepResults.updateCustomerMetadata = update;
  const { data } = await noteAccountCustomFields({ logger, configVars: {} }, stepResults);
  return { data, logs };
};
const MAPPED = { hasMetadata: true, metadata: { 'metadata.segment': 'E' }, cleared: [], warnings: [] };

test('noteAccountCustomFields: all written or nothing mapped → no reasons, no log', async () => {
  const written = await noteRun(MAPPED, { results: { metadata: { 'metadata.segment': 'E' } } });
  assert.deepEqual(written, { data: { reasons: [] }, logs: [] });
  const nothing = await noteRun({ hasMetadata: false, metadata: {}, cleared: [], warnings: [] });
  assert.deepEqual(nothing, { data: { reasons: [] }, logs: [] });
});

test('noteAccountCustomFields: Rillet refused (ignored step error) → one warn naming the error text only', async () => {
  const error = { message: 'Rillet VALIDATION_ERROR: PATCH /customers/x/metadata failed: HTTP 400', response: { data: 'SECRET-BODY' } };
  for (const update of [{ error }, { results: { error } }]) {
    const { data, logs } = await noteRun(MAPPED, update);
    assert.deepEqual(data.reasons, [`Rillet refused them (${error.message})`]);
    assert.deepEqual(logs, [`warn Account custom fields not written: Rillet refused them (${error.message}).`]);
    assert.ok(!logs.join('').includes('SECRET-BODY'));
  }
  const { data } = await noteRun(MAPPED, {});
  assert.deepEqual(data.reasons, ['Rillet gave no answer']);
});

test('noteAccountCustomFields: the map\'s warnings are joined with "; "', async () => {
  const mapped = { ...MAPPED, warnings: ['a is longer than 256 characters', 'b not sent: k already takes a'] };
  const { logs } = await noteRun(mapped, { results: { metadata: {} } });
  assert.deepEqual(logs, ['warn Account custom fields not written: a is longer than 256 characters; b not sent: k already takes a.']);
});

test('noteAccountCustomFields: errorText is a verbatim copy of note-custom-fields.cjs', async () => {
  const { readFileSync } = await import('node:fs');
  const text = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const block = (src) => src.match(/function errorText\([\s\S]*?\n}\n/)?.[0];
  const original = block(text('./note-custom-fields.cjs'));
  assert.ok(original);
  assert.equal(block(text('./note-account-custom-fields.cjs')), original);
});
