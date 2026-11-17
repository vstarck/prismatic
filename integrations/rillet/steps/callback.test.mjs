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

test('passes a SUCCESS payload through', async () => {
  const body = routerBody('SUCCESS', { internalId: 'RIN-1', externalId: 'INV-1001' });
  const result = await run(parseCallback, trigger(body));
  assert.deepEqual(result, {
    id: 'INV-ID-0001',
    entity: 'INVOICE',
    customerExternalId: 'TENANT-0001',
    payload: { customerExternalId: 'TENANT-0001', status: 'SUCCESS', internalId: 'RIN-1', externalId: 'INV-1001' },
  });
});

test('prefixes a FAILURE message with the flow name', async () => {
  const body = routerBody('FAILURE', { message: 'CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer.' });
  const result = await run(parseCallback, trigger(body));
  assert.equal(
    result.payload.message,
    'Invoice Posted execution FAILED, message: CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer.',
  );
  assert.equal(result.payload.status, 'FAILURE');
});

test('turns an object error into text', async () => {
  const withMessage = await run(parseCallback, trigger(routerBody('FAILURE', { message: { message: 'HTTP 422' } })));
  assert.equal(withMessage.payload.message, 'Invoice Posted execution FAILED, message: HTTP 422');
  const other = await run(parseCallback, trigger(routerBody('FAILURE', { message: { code: 7 } })));
  assert.equal(other.payload.message, 'Invoice Posted execution FAILED, message: {"code":7}');
});

test('fails without an entity id', async () => {
  const body = routerBody('SUCCESS', {});
  delete body.entityId;
  await assert.rejects(run(parseCallback, trigger(body)), /^Error: MAPPING_INCOMPLETE:/);
});
