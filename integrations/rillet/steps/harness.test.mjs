import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './_harness.mjs';

test('fixture has the router shape', () => {
  const body = fixture('invoice-posted');
  for (const key of ['dataPayload', 'account', 'entityId', 'entity', 'customerExternalId']) {
    assert.ok(key in body, `missing ${key}`);
  }
  assert.equal(body.dataPayload.invoice.invoiceItems.length, 2);
  assert.equal(body.account.id, body.dataPayload.account.id);
});

test('fixture() returns a fresh copy each time', () => {
  fixture('invoice-posted').entityId = 'changed';
  assert.equal(fixture('invoice-posted').entityId, 'INV-ID-0001');
});
