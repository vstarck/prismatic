import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

const placeholder = loadStep('payment-sync-placeholder.cjs');

// Phase 2 capture (design 2026-12-08): DealHub's "Payment Sync" event is answered with a FAILURE until the flow is
// built; the trigger body stays on the run for us to read.
const runWith = async (data) => {
  const logs = [];
  const logger = { info: (m) => logs.push(m), warn: (m) => logs.push(m), error() {}, debug() {} };
  const result = await placeholder({ logger, configVars: {} }, { paymentSyncTrigger: { results: { body: { data } } } });
  return { data: result.data, logs };
};

test('the placeholder answers the router with PAYMENT_SYNC_NOT_BUILT', async () => {
  const { data } = await runWith({ eventType: 'Payment Sync', dataPayload: { payment: { id: 'PAY-1' } } });
  assert.deepEqual(data, {
    response: {
      error: 'PAYMENT_SYNC_NOT_BUILT: DealHub → Rillet payments are not supported yet; nothing was recorded in Rillet.',
    },
  });
});

test('the placeholder logs the body shape, never its values', async () => {
  const { logs } = await runWith({
    entityId: 'PAY-SECRET-1',
    customerExternalId: 'TENANT-1',
    dataPayload: { payment: { amount: 12.34, email: 'payer@example.com' }, invoiceSyncData: {} },
  });
  const text = logs.join('\n');
  assert.match(text, /customerExternalId, dataPayload, entityId/);
  assert.match(text, /invoiceSyncData, payment/);
  for (const value of ['PAY-SECRET-1', 'TENANT-1', '12.34', 'payer@example.com']) assert.doesNotMatch(text, new RegExp(value));
});

test('the placeholder survives a body that is not an object', async () => {
  for (const data of [undefined, null, 'text', [1, 2]]) {
    const { data: result } = await runWith(data);
    assert.match(result.response.error, /^PAYMENT_SYNC_NOT_BUILT:/);
  }
});
