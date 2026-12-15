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
