import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, loadStep, run } from './_harness.mjs';

const getAccountInput = loadStep('get-account-input.cjs');
const buildCustomer = loadStep('build-customer.cjs');
const buildAccountResponse = loadStep('build-account-response.cjs');

const checkAccountCallback = loadStep('check-account-callback.cjs');

// The body Invoice Posted sends through Invoke Flow (get-invoice-payload.cjs → accountFlowInput).
const invokeBody = () => {
  const { dataPayload, customerExternalId } = fixture('invoice-posted');
  const { account, invoice } = dataPayload;
  const { email, address } = invoice.billingContact;
  return {
    id: account.id,
    encodedId: account.id,
    account: { id: account.id, name: account.name },
    billingContact: { email, address },
    customerExternalId,
  };
};
const trigger = (data) => ({ createAccountRilletTrigger: { results: { body: { data } } } });

/** Runs a step with a logger that records every line as "<level> <message>". Returns { data, logs }. */
const runLogged = async (step, stepResults, configVars = {}) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars }, stepResults);
  return { data, logs };
};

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

// Only what Build Customer reads (the billing email and address): a direct caller may send whole contacts.
test('getAccountInput keeps only the billing email and address', async () => {
  const { dataPayload, customerExternalId } = fixture('invoice-posted');
  const { account, invoice } = dataPayload;
  const { billingContact, shippingContact } = invoice;
  const input = await run(getAccountInput, trigger({ account, billingContact, shippingContact, customerExternalId }));
  assert.deepEqual(input.billingContact, {
    email: 'billing@example.com',
    address: { streetAddressLine1: '100 Test Avenue', city: 'Testville', state: 'CA', zipcode: '90000', country: 'US' },
  });
  assert.equal('shippingContact' in input, false);
});

test('getAccountInput passes no billing contact on when there is none', async () => {
  const { billingContact, ...body } = invokeBody();
  assert.equal((await run(getAccountInput, trigger(body))).billingContact, null);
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

const failureCallback = (message) => ({
  customerExternalId: 'TENANT-0001',
  status: 'FAILURE',
  externalId: 'ACCT-0001',
  message,
});

test('buildAccountResponse returns an early-return error when there is no customer id', async () => {
  const result = await responseFrom({ found: false, customer: null });
  assert.equal(result.found, false);
  assert.match(result.response.error, /^CUSTOMER_CREATE_FAILED: .*ACCT-0001/);
  assert.deepEqual(result.callback, failureCallback(result.response.error));
});

// PRD Story 2: "Account errors show on the account, not on the invoice". Find Customer and Create Customer ignore
// errors, so their `error` reaches this step; the typed reason comes from the HTTP status in the component's message.
const AUTH_FAILED =
  'AUTH_FAILED: Rillet rejected the API key. Check the key and the environment in the integration settings.';
const NO_ANSWER = 'CUSTOMER_CREATE_FAILED: Rillet did not answer. Resync.';

test('buildAccountResponse reports a rejected API key as AUTH_FAILED, with a FAILURE callback', async () => {
  for (const status of [401, 403]) {
    const result = await responseFrom({ error: `Rillet GET /customers failed: HTTP ${status}` });
    assert.equal(result.found, false);
    assert.deepEqual(result.response, { error: AUTH_FAILED });
    assert.deepEqual(result.callback, failureCallback(AUTH_FAILED));
  }
});

test('buildAccountResponse reports a refused customer as VALIDATION_ERROR (error as an object)', async () => {
  const result = await responseFrom(
    { found: false, customer: null },
    { error: { message: 'Rillet POST /customers failed: HTTP 400' } },
  );
  assert.deepEqual(result.response, { error: 'VALIDATION_ERROR: Rillet rejected the customer (HTTP 400).' });
  assert.equal(result.callback.status, 'FAILURE');
});

test('buildAccountResponse reports no answer from Rillet (5xx, 429, no status) as a resync', async () => {
  const errors = [
    'Rillet POST /customers failed: HTTP 503',
    'Rillet POST /customers failed: HTTP 429',
    'Rillet POST /customers failed: timeout of 30000ms exceeded',
  ];
  for (const error of errors) {
    const result = await responseFrom({ found: false, customer: null }, { error });
    assert.deepEqual(result.response, { error: NO_ANSWER }, error);
  }
});

test('buildAccountResponse keeps any other error text as CUSTOMER_CREATE_FAILED', async () => {
  const result = await responseFrom({ error: 'Several Rillet customers hold external reference dealhub ACCT-0001.' });
  assert.deepEqual(result.response, {
    error: 'CUSTOMER_CREATE_FAILED: Several Rillet customers hold external reference dealhub ACCT-0001.',
  });
});

test('buildAccountResponse reads the create error only when the search succeeded', async () => {
  const findFailed = await responseFrom({ error: 'Rillet GET /customers failed: HTTP 401' });
  assert.equal(findFailed.response.error, AUTH_FAILED);
  const createFailed = await responseFrom(
    { found: false, customer: null },
    { error: 'Rillet POST /customers failed: HTTP 401' },
  );
  assert.equal(createFailed.response.error, AUTH_FAILED);
});

test('buildAccountResponse never writes out an error object whole', async () => {
  const error = { message: 'Rillet POST /customers failed: HTTP 400', config: { data: 'billing@example.com' } };
  const result = await responseFrom({ found: false, customer: null }, { error });
  assert.equal(result.response.error, 'VALIDATION_ERROR: Rillet rejected the customer (HTTP 400).');
  assert.ok(!JSON.stringify(result).includes('billing@example.com'));
});

// Both account callbacks ignore errors (a DealHub hiccup must not fail the account or the invoice): a failed one is
// logged at error level, where a "Log Level" alert monitor can catch it.
test('checkAccountCallback logs nothing when the callback went through', async () => {
  const { data, logs } = await runLogged(checkAccountCallback, {
    getAccountInput: { results: { accountId: 'ACCT-0001' } },
    sendAccountCallback: { results: {} },
  });
  assert.deepEqual(data, { sent: true });
  assert.deepEqual(logs, []);
});

test('checkAccountCallback logs a failed callback at error level, from either flow', async () => {
  const callerResults = [
    { getAccountInput: { results: { accountId: 'ACCT-0001' } } },
    { getInvoicePayload: { results: { accountId: 'ACCT-0001' } } },
  ];
  for (const caller of callerResults) {
    const { data, logs } = await runLogged(checkAccountCallback, {
      ...caller,
      sendAccountCallback: { results: { error: 'Request failed with status code 500' } },
    });
    assert.deepEqual(data, { sent: false });
    assert.deepEqual(logs, ['error DealHub ACCOUNT callback failed for account ACCT-0001: Request failed with status code 500']);
  }
});

test('checkAccountCallback logs only the message of an error object', async () => {
  const error = { message: 'Request failed with status code 400', config: { data: 'billing@example.com' } };
  const { logs } = await runLogged(checkAccountCallback, {
    getAccountInput: { results: { accountId: 'ACCT-0001' } },
    sendAccountCallback: { results: { error } },
  });
  assert.deepEqual(logs, ['error DealHub ACCOUNT callback failed for account ACCT-0001: Request failed with status code 400']);
});
