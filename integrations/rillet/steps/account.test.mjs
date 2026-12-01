import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, loadStep, run } from './_harness.mjs';

const getAccountInput = loadStep('get-account-input.cjs');
const buildCustomer = loadStep('build-customer.cjs');
const buildAccountResponse = loadStep('build-account-response.cjs');

// The body Invoice Posted sends through Invoke Flow (get-invoice-payload.cjs → accountFlowInput).
const invokeBody = () => {
  const { dataPayload, customerExternalId } = fixture('invoice-posted');
  const { account, invoice } = dataPayload;
  return {
    id: account.id,
    encodedId: account.id,
    account,
    billingContact: invoice.billingContact,
    shippingContact: invoice.shippingContact,
    customerExternalId,
  };
};
const trigger = (data) => ({ createAccountRilletTrigger: { results: { body: { data } } } });

test('getAccountInput reads the invoke shape', async () => {
  const input = await run(getAccountInput, trigger(invokeBody()));
  assert.equal(input.accountId, 'ACCT-0001');
  assert.equal(input.name, 'Acme Test Inc.');
  assert.equal(input.customerExternalId, 'TENANT-0001');
  assert.equal(input.billingContact.email, 'billing@example.com');
  assert.equal(input.idempotencyKey, 'dealhub:account:ACCT-0001');
});

// NetSuite Subskribe's account flow is also reached directly: no `id`, plus `entity` (docs/apps/dealhub-billy.md).
test('getAccountInput reads the direct shape', async () => {
  const { id, ...direct } = invokeBody();
  const input = await run(getAccountInput, trigger({ ...direct, entity: { entityId: 'ENT-0001' } }));
  assert.equal(input.accountId, 'ACCT-0001');
  assert.equal(input.customerExternalId, 'TENANT-0001');
  assert.equal(input.idempotencyKey, 'dealhub:account:ACCT-0001');
});

test('getAccountInput fails without an account id', async () => {
  const body = invokeBody();
  delete body.account.id;
  await assert.rejects(run(getAccountInput, trigger(body)), /^Error: MAPPING_INCOMPLETE:/);
});

const accountInput = async (change = (b) => b) =>
  run(getAccountInput, trigger(change(invokeBody())));

test('buildCustomer maps name, reference, address and email', async () => {
  const body = await run(buildCustomer, { getAccountInput: { results: await accountInput() } });
  assert.deepEqual(body, {
    name: 'Acme Test Inc.',
    external_references: [{ type: 'dealhub', id: 'ACCT-0001' }],
    billing_addresses: [
      { line1: '100 Test Avenue', city: 'Testville', state: 'CA', zip_code: '90000', country: 'US' },
    ],
    emails: [{ email: 'billing@example.com', type: 'MAIN_SENDER' }],
    send_invoices_automatically: false,
    send_payment_reminders: false,
  });
});

test('buildCustomer omits an incomplete address', async () => {
  const input = await accountInput((b) => {
    delete b.billingContact.address.zipcode;
    return b;
  });
  const body = await run(buildCustomer, { getAccountInput: { results: input } });
  assert.equal(body.billing_addresses, undefined);
  assert.equal(body.name, 'Acme Test Inc.');
});

test('buildCustomer omits a blank email', async () => {
  const input = await accountInput((b) => {
    b.billingContact.email = '  ';
    return b;
  });
  const body = await run(buildCustomer, { getAccountInput: { results: input } });
  assert.equal(body.emails, undefined);
});

test('buildCustomer fails on a blank name without quoting data', async () => {
  const input = await accountInput((b) => {
    b.account.name = '   ';
    return b;
  });
  await assert.rejects(
    run(buildCustomer, { getAccountInput: { results: input } }),
    (error) => /^MAPPING_INCOMPLETE:/.test(error.message) && !error.message.includes('billing@example.com'),
  );
});

const responseFrom = async (found, created) =>
  run(buildAccountResponse, {
    getAccountInput: { results: await accountInput() },
    findCustomer: { results: found },
    ...(created ? { createCustomer: { results: created } } : {}),
  });

test('buildAccountResponse uses the found customer', async () => {
  const result = await responseFrom({ found: true, customer: { id: 'CUS-1' } });
  assert.equal(result.found, true);
  assert.deepEqual(result.response, { id: 'CUS-1', tranId: 'ACCT-0001' });
  assert.deepEqual(result.callback, {
    customerExternalId: 'TENANT-0001',
    status: 'SUCCESS',
    internalId: 'CUS-1',
    externalId: 'ACCT-0001',
    message: 'Rillet customer found.',
  });
});

test('buildAccountResponse uses the created customer', async () => {
  const result = await responseFrom({ found: false, customer: null }, { id: 'CUS-1' });
  assert.equal(result.found, true);
  assert.deepEqual(result.response, { id: 'CUS-1', tranId: 'ACCT-0001' });
  assert.equal(result.callback.status, 'SUCCESS');
  assert.equal(result.callback.message, 'Rillet customer created.');
});

test('buildAccountResponse returns an early-return error when there is no customer id', async () => {
  const result = await responseFrom({ found: false, customer: null });
  assert.equal(result.found, false);
  assert.match(result.response.error, /^CUSTOMER_CREATE_FAILED: .*ACCT-0001/);
});
