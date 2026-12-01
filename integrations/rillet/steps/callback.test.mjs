import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep, run } from './_harness.mjs';

const parseCallback = loadStep('parse-callback.cjs');

// What the Subskribe router posts to "Dealhub Callback" (docs/apps/dealhub-billy.md).
const routerBody = (status, payload) => ({
  payload: { customerExternalId: 'TENANT-0001', status, ...payload },
  entityId: 'INV-ID-0001',
  entity: 'INVOICE',
  flowName: 'Invoice Posted',
  status,
  entityType: 'invoice',
});
const trigger = (data) => ({ dealhubCallbackTrigger: { results: { body: { data } } } });

// erpSyncMessage carries the sync message (maintainer, 2026-12-01); on failure the split is NetSuite's.
test('passes a SUCCESS payload through, its message also as erpSyncMessage', async () => {
  const body = routerBody('SUCCESS', { internalId: 'RIN-1', externalId: 'INV-1001', message: 'Invoice Posted run SUCCESSFULLY.' });
  const result = await run(parseCallback, trigger(body));
  assert.deepEqual(result, {
    id: 'INV-ID-0001',
    entity: 'INVOICE',
    customerExternalId: 'TENANT-0001',
    payload: {
      customerExternalId: 'TENANT-0001',
      status: 'SUCCESS',
      internalId: 'RIN-1',
      externalId: 'INV-1001',
      message: 'Invoice Posted run SUCCESSFULLY.',
      erpSyncMessage: 'Invoice Posted run SUCCESSFULLY.',
    },
  });
});

test('a SUCCESS without a message gets no erpSyncMessage', async () => {
  const result = await run(parseCallback, trigger(routerBody('SUCCESS', { internalId: 'RIN-1' })));
  assert.equal('erpSyncMessage' in result.payload, false);
});

test('a FAILURE: the error in message, the flow sentence in erpSyncMessage', async () => {
  const body = routerBody('FAILURE', { message: 'CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer.' });
  const result = await run(parseCallback, trigger(body));
  assert.equal(result.payload.message, 'CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer.');
  assert.equal(
    result.payload.erpSyncMessage,
    'Invoice Posted execution FAILED, message: CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer.',
  );
  assert.equal(result.payload.status, 'FAILURE');
});

test('turns an object error into text', async () => {
  const withMessage = await run(parseCallback, trigger(routerBody('FAILURE', { message: { message: 'HTTP 422' } })));
  assert.equal(withMessage.payload.message, 'HTTP 422');
  assert.equal(withMessage.payload.erpSyncMessage, 'Invoice Posted execution FAILED, message: HTTP 422');
  const other = await run(parseCallback, trigger(routerBody('FAILURE', { message: { code: 7 } })));
  assert.equal(other.payload.erpSyncMessage, 'Invoice Posted execution FAILED, message: {"code":7}');
});

test('fails without an entity id', async () => {
  const body = routerBody('SUCCESS', {});
  delete body.entityId;
  await assert.rejects(run(parseCallback, trigger(body)), /^Error: MAPPING_INCOMPLETE:/);
});
