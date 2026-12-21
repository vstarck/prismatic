// Flow "Rillet Account Sync" (arc 0008, scaffolding): Rillet customer edits; the DealHub side is a stub for now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, loadStep } from './_harness.mjs';

const getCustomerInput = loadStep('get-customer-input.cjs');
const checkCustomer = loadStep('check-customer.cjs');
const syncAccountName = loadStep('sync-account-name.cjs');

const runLogged = async (step, stepResults, configVars = {}) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars }, stepResults);
  return { data, logs };
};

// --- Get Input ---

const input = (data) => ({ rilletAccountSyncTrigger: { results: { body: { data } } } });

test('get-customer-input: accepts { customerId } and trims', async () => {
  const { data } = await runLogged(getCustomerInput, input({ customerId: ' cus-1 ' }));
  assert.deepEqual(data, { customerId: 'cus-1' });
});

test('get-customer-input: rejects missing, empty, non-string, extra keys, array, string body', async () => {
  for (const body of [{}, { customerId: '' }, { customerId: 42 }, { customerId: 'cus-1', x: 1 }, ['cus-1'], 'cus-1', null]) {
    await assert.rejects(runLogged(getCustomerInput, input(body)), { message: 'Rillet Account Sync expects { customerId }' }, JSON.stringify(body));
  }
});

// --- Check Customer ---

const VARS = { 'External Reference Type': 'dealhub' };
const customer = (refs, name = 'Valentin') => ({
  getInput: { results: { customerId: 'cus-1' } },
  getCustomer: { results: { found: true, customer: { id: 'cus-1', name, external_references: refs } } },
});

test('check-customer: our reference gives the DealHub account id and the name', async () => {
  const { data } = await runLogged(checkCustomer, customer([{ type: 'dealhub', id: 'jBFbifx9eom7jthu' }]), VARS);
  assert.deepEqual(data, { shouldContinue: true, reason: null, customerId: 'cus-1', accountId: 'jBFbifx9eom7jthu', name: 'Valentin' });
});

// Rillet returned CUSTOMER_CUSTOM as Customer_Custom (2026-11-23): match the type ignoring case.
test('check-customer: the reference type matches ignoring case', async () => {
  const { data } = await runLogged(checkCustomer, customer([{ type: 'DealHub', id: 'acc-1' }]), VARS);
  assert.equal(data.accountId, 'acc-1');
});

test('check-customer: a customer without our reference is skipped and logged', async () => {
  for (const refs of [[], [{ type: 'salesforce', id: 'x' }], undefined]) {
    const { data, logs } = await runLogged(checkCustomer, customer(refs), VARS);
    assert.deepEqual(data, { shouldContinue: false, reason: 'customer_not_ours', customerId: 'cus-1', accountId: null, name: null });
    assert.deepEqual(logs, ['info Rillet customer cus-1 has no dealhub reference: not a DealHub account. Skipping.']);
  }
});

// Invoice Posted sets one reference; a hand edit in Rillet could add more: the first with an id wins, with a warning.
test('check-customer: with several references of our type, the first with an id wins', async () => {
  const refs = [{ type: 'dealhub', id: '' }, { type: 'dealhub', id: 'acc-1' }, { type: 'dealhub', id: 'acc-2' }];
  const { data, logs } = await runLogged(checkCustomer, customer(refs), VARS);
  assert.equal(data.accountId, 'acc-1');
  assert.deepEqual(logs, ['warn Rillet customer cus-1 has 2 dealhub references: using acc-1']);
});

test('check-customer: a customer without a name passes null on', async () => {
  const results = customer([{ type: 'dealhub', id: 'acc-1' }]);
  delete results.getCustomer.results.customer.name;
  const { data } = await runLogged(checkCustomer, results, VARS);
  assert.equal(data.name, null);
});

test('check-customer: a customer Rillet does not have fails the run', async () => {
  const results = { getInput: { results: { customerId: 'cus-1' } }, getCustomer: { results: { found: false, customer: null } } };
  await assert.rejects(runLogged(checkCustomer, results, VARS), {
    message: 'Rillet customer cus-1 not found: the Rillet Connection may point at another Rillet org or environment than the webhook',
  });
});

test('check-customer: an empty External Reference Type fails the run', async () => {
  await assert.rejects(runLogged(checkCustomer, customer([]), {}), { message: 'Config var "External Reference Type" is empty' });
});

// --- Sync Account Name (stub until DealHub has an endpoint) ---

const checked = (name) => ({
  checkCustomer: { results: { shouldContinue: true, reason: null, customerId: 'cus-1', accountId: 'acc-1', name } },
});

test('sync-account-name: logs the update it would send, sends nothing', async () => {
  const { data, logs } = await runLogged(syncAccountName, checked('Valentin'));
  assert.deepEqual(data, { id: 'acc-1', tranId: 'cus-1', sent: false, reason: 'no_dealhub_endpoint' });
  assert.deepEqual(logs, ['info DealHub account acc-1: would set name to "Valentin" (no DealHub endpoint yet)']);
});

test('sync-account-name: a customer without a name is logged, nothing to set', async () => {
  for (const name of ['', '   ', null]) {
    const { data, logs } = await runLogged(syncAccountName, checked(name));
    assert.deepEqual(data, { id: 'acc-1', tranId: 'cus-1', sent: false, reason: 'no_name' });
    assert.deepEqual(logs, ['warn Rillet customer cus-1 has no name: nothing to set on DealHub account acc-1']);
  }
});

// --- Account Sync (DealHub → Rillet, design 2026-12-03): Get Account Input ---

const accountSyncInput = loadStep('account-sync-input.cjs');
const accountSyncTrigger = (data) => ({ accountSyncTrigger: { results: { body: { data } } } });

// What Invoice Posted sends (get-invoice-payload.cjs → accountSyncRequest), NetSuite's shape.
const invoiceRequest = () => ({
  calledFromInvoicePosted: true,
  eventType: 'Invoice Posted',
  entityId: 'ACCT-0001',
  customerExternalId: 'TENANT-0001',
  syncSourceId: 'INV-1001',
  dataPayload: {
    account: { id: 'ACCT-0001', name: 'Acme Test Inc.', updatedOn: 1796300000000 },
    accountSyncData: { objectType: 'ACCOUNT', erpInternalId: 'CUS-9', erpSyncStatus: 'SUCCESS' },
    billingAddress: { streetAddressLine1: '100 Test Avenue', city: 'Testville', state: 'CA', zipcode: '90000', country: 'US' },
    billingEmail: 'billing@example.com',
  },
});

test('account-sync-input: reads the router event (Order Executed)', async () => {
  const { data } = await runLogged(accountSyncInput, accountSyncTrigger(fixture('order-executed')));
  assert.deepEqual(data, {
    accountId: 'ACCT-OE-1',
    customerExternalId: 'TENANT-0001',
    erpId: null,
    name: 'Order Test Ltd',
    billingContact: { email: null, address: { streetAddressLine1: '2 Order Street' } },
    syncSourceId: 'ORD-0001',
    syncSourceDocument: null,
    objectUpdatedOn: 1796300000000,
    calledFromInvoicePosted: false,
    customFields: null,
    idempotencyKey: 'dealhub:account:ACCT-OE-1',
  });
});

test('account-sync-input: reads Invoice Posted\'s request, ERP id and email included', async () => {
  const { data } = await runLogged(accountSyncInput, accountSyncTrigger(invoiceRequest()));
  assert.equal(data.calledFromInvoicePosted, true);
  assert.equal(data.erpId, 'CUS-9');
  assert.equal(data.billingContact.email, 'billing@example.com');
  assert.equal(data.syncSourceId, 'INV-1001');
});

// Credit Memo Sync (design 2026-12-09) calls Account Sync too: its failure must name the memo, not an invoice.
test('account-sync-input: passes the caller\'s document on', async () => {
  const body = { ...invoiceRequest(), eventType: 'Credit Memo Sync', syncSourceId: 'CM-0001', syncSourceDocument: 'credit memo CM-0001' };
  const { data } = await runLogged(accountSyncInput, accountSyncTrigger(body));
  assert.equal(data.syncSourceDocument, 'credit memo CM-0001');
});

test('account-sync-input: an ERP id of another object type is not the customer', async () => {
  const body = invoiceRequest();
  body.dataPayload.accountSyncData.objectType = 'INVOICE';
  assert.equal((await runLogged(accountSyncInput, accountSyncTrigger(body))).data.erpId, null);
});

test('account-sync-input: no address and no email → no billing contact', async () => {
  const body = invoiceRequest();
  delete body.dataPayload.billingAddress;
  delete body.dataPayload.billingEmail;
  assert.equal((await runLogged(accountSyncInput, accountSyncTrigger(body))).data.billingContact, null);
});

test('account-sync-input: fails without an account id', async () => {
  const body = invoiceRequest();
  delete body.entityId;
  delete body.dataPayload.account.id;
  await assert.rejects(runLogged(accountSyncInput, accountSyncTrigger(body)), /^Error: MAPPING_INCOMPLETE: the event has no account id\.$/);
});

// --- Account Sync: Decide Account Sync ---

const decideAccountSync = loadStep('decide-account-sync.cjs');
const ADDRESS = { line1: '100 Test Avenue', city: 'Testville', state: 'CA', zip_code: '90000', country: 'US' };
// Build Customer's body for the account (build-customer.cjs, run before the lookup).
const built = (overrides = {}) => ({
  name: 'Acme Test Inc.',
  external_references: [{ type: 'dealhub', id: 'ACCT-0001' }],
  send_invoices_automatically: false,
  send_payment_reminders: false,
  billing_addresses: [ADDRESS],
  emails: [{ email: 'billing@example.com', type: 'MAIN_SENDER' }],
  ...overrides,
});
// A Rillet customer as GET returns it: the stored address carries its own id.
const rilletCustomer = (overrides = {}) => ({
  id: 'CUS-1',
  name: 'Acme Test Inc.',
  name_on_invoice: 'Acme Test Inc.',
  billing_addresses: [{ id: 'ADDR-1', ...ADDRESS }],
  emails: [{ email: 'billing@example.com', type: 'MAIN_SENDER' }],
  ...overrides,
});
const decide = async ({ erpId = null, buildCustomer = built(), getCustomer, findCustomer } = {}) =>
  (await runLogged(decideAccountSync, {
    getAccountInput: { results: { accountId: 'ACCT-0001', erpId } },
    buildCustomer: { results: buildCustomer },
    ...(getCustomer ? { getCustomer: { results: getCustomer } } : {}),
    ...(findCustomer ? { findCustomer: { results: findCustomer } } : {}),
  })).data;

test('decide-account-sync: a Build Customer error (no name) fails, nothing created', async () => {
  const error = 'MAPPING_INCOMPLETE: account ACCT-0001 has no name. Rillet requires one.';
  const result = await decide({ buildCustomer: { error: { message: error } }, findCustomer: { found: false, customer: null } });
  assert.deepEqual([result.action, result.error], ['fail', error]);
});

test('decide-account-sync: a lookup error fails with the typed reason', async () => {
  const result = await decide({ findCustomer: { error: 'Rillet GET /customers failed: HTTP 401' } });
  assert.equal(result.action, 'fail');
  assert.equal(result.error, 'AUTH_FAILED: Rillet rejected the API key. Check the key and the environment in the integration settings.');
});

test('decide-account-sync: the linked customer gone from Rillet fails, no new customer', async () => {
  const result = await decide({ erpId: 'CUS-9', getCustomer: { found: false, customer: null } });
  assert.equal(result.action, 'fail');
  assert.equal(result.error, 'CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer CUS-9. Resync the account first.');
});

test('decide-account-sync: not found by reference → create', async () => {
  const result = await decide({ findCustomer: { found: false, customer: null } });
  assert.deepEqual([result.action, result.customerId], ['create', null]);
});

test('decide-account-sync: same name and address (Rillet id, case, spaces) → nothing to do', async () => {
  const stored = { id: 'ADDR-1', line1: ' 100 test avenue ', city: 'Testville', state: 'CA', zip_code: '90000', country: 'us' };
  const result = await decide({ erpId: 'CUS-1', getCustomer: { found: true, customer: rilletCustomer({ billing_addresses: [stored] }) } });
  assert.deepEqual(result, { action: 'none', customerId: 'CUS-1', fields: {}, changed: [], error: null });
});

test('decide-account-sync: a new name updates name and name on invoice', async () => {
  const result = await decide({ findCustomer: { found: true, customer: rilletCustomer({ name: 'Old Name' }) } });
  assert.deepEqual(result, {
    action: 'update',
    customerId: 'CUS-1',
    fields: { name: 'Acme Test Inc.', name_on_invoice: 'Acme Test Inc.' },
    changed: ['name'],
    error: null,
  });
});

// Rillet refuses `address` with `billing_addresses` on update (400 ConflictingCustomerAddressFields, DH-US0000000003, 2026-12-21).
test('decide-account-sync: a new complete address replaces the billing addresses only', async () => {
  const moved = { ...ADDRESS, line1: '200 New Street' };
  const result = await decide({ buildCustomer: built({ billing_addresses: [moved] }), findCustomer: { found: true, customer: rilletCustomer() } });
  assert.deepEqual(result.fields, { billing_addresses: [moved] });
  assert.deepEqual(result.changed, ['billing address']);
});

test('decide-account-sync: an incomplete DealHub address (left out by Build Customer) changes nothing', async () => {
  const { billing_addresses, ...withoutAddress } = built();
  const result = await decide({ buildCustomer: withoutAddress, findCustomer: { found: true, customer: rilletCustomer() } });
  assert.equal(result.action, 'none');
});

test('decide-account-sync: an email fills a customer without one, never replaces one', async () => {
  const empty = await decide({ findCustomer: { found: true, customer: rilletCustomer({ emails: [] }) } });
  assert.deepEqual(empty.fields, { emails: [{ email: 'billing@example.com', type: 'MAIN_SENDER' }] });
  assert.deepEqual(empty.changed, ['email']);
  const other = await decide({ findCustomer: { found: true, customer: rilletCustomer({ emails: [{ email: 'ap@example.com', type: 'MAIN_SENDER' }] }) } });
  assert.equal(other.action, 'none');
});

// --- Account Sync: Build Account Response (NetSuite's answers) ---

const accountSyncResponse = loadStep('account-sync-response.cjs');
const inputFor = (calledFromInvoicePosted = false) => ({
  accountId: 'ACCT-0001',
  customerExternalId: 'TENANT-0001',
  syncSourceId: 'SRC-1',
  objectUpdatedOn: 1796300000000,
  calledFromInvoicePosted,
});
const respondTo = async ({ decision, created, refound, updated, invoice = false }) =>
  (await runLogged(accountSyncResponse, {
    getAccountInput: { results: inputFor(invoice) },
    decideAccountSync: { results: { customerId: null, fields: {}, changed: [], error: null, ...decision } },
    ...(created ? { createCustomer: { results: created } } : {}),
    ...(refound ? { findCustomerAgain: { results: refound } } : {}),
    ...(updated ? { updateCustomerFields: { results: updated } } : {}),
  })).data;

test('account-sync-response: created → the router gets NetSuite\'s success answer', async () => {
  const result = await respondTo({ decision: { action: 'create' }, created: { id: 'CUS-1' } });
  assert.equal(result.accountSynced, true);
  assert.deepEqual(result.response, {
    id: 'CUS-1',
    tranId: 'ACCT-0001',
    syncSourceId: 'SRC-1',
    objectUpdatedOn: 1796300000000,
    flowSyncMessage: 'Success. Rillet created the customer.',
  });
});

test('account-sync-response: a 409 on create reuses the customer the other run created', async () => {
  const result = await respondTo({
    decision: { action: 'create' },
    created: { error: { message: 'Rillet POST /customers failed: HTTP 409' } },
    refound: { found: true, customer: { id: 'CUS-2' } },
  });
  assert.equal(result.response.id, 'CUS-2');
  assert.equal(result.response.flowSyncMessage, 'Success. Rillet customer found.');
});

test('account-sync-response: a 409 with nothing found yet → resync', async () => {
  const result = await respondTo({
    decision: { action: 'create' },
    created: { error: 'Rillet POST /customers failed: HTTP 409' },
    refound: { found: false, customer: null },
  });
  assert.equal(result.accountSynced, false);
  assert.deepEqual(result.response, {
    error: 'CUSTOMER_CREATE_FAILED: Rillet is creating this customer in another run. Resync.',
    status: 'FAILURE',
    syncSourceId: 'SRC-1',
  });
});

test('account-sync-response: another create error, nothing found → the typed create error', async () => {
  const result = await respondTo({
    decision: { action: 'create' },
    created: { error: 'Rillet POST /customers failed: HTTP 400' },
    refound: { found: false, customer: null },
  });
  assert.equal(result.response.error, 'VALIDATION_ERROR: Rillet rejected the customer (HTTP 400).');
});

test('account-sync-response: updated and up-to-date messages', async () => {
  const updated = await respondTo({
    decision: { action: 'update', customerId: 'CUS-1', changed: ['name', 'billing address'] },
    updated: { found: true, updated: true, customer: { id: 'CUS-1' } },
  });
  assert.equal(updated.response.flowSyncMessage, 'Success. Rillet updated these fields: name, billing address.');
  const none = await respondTo({ decision: { action: 'none', customerId: 'CUS-1' } });
  assert.equal(none.response.flowSyncMessage, 'Success. Rillet customer up to date.');
  assert.equal(none.response.id, 'CUS-1');
});

test('account-sync-response: an update that Rillet did not answer → CUSTOMER_UPDATE_FAILED', async () => {
  const result = await respondTo({
    decision: { action: 'update', customerId: 'CUS-1', changed: ['name'] },
    updated: { error: 'Rillet PUT /customers/CUS-1 failed: HTTP 503' },
  });
  assert.equal(result.response.error, 'CUSTOMER_UPDATE_FAILED: Rillet did not answer. Resync.');
});

test('account-sync-response: a failed decision answers its error', async () => {
  const error = 'CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer CUS-9. Resync the account first.';
  const result = await respondTo({ decision: { action: 'fail', error } });
  assert.deepEqual(result.response, { error, status: 'FAILURE', syncSourceId: 'SRC-1' });
});

// NetSuite: called from Invoice Posted, Account Sync sends the ACCOUNT callback itself and the router sends none.
test('account-sync-response: for Invoice Posted, ignoreCallback and the ACCOUNT callback', async () => {
  const ok = await respondTo({ decision: { action: 'none', customerId: 'CUS-1' }, invoice: true });
  assert.deepEqual(ok.response, { id: 'CUS-1', tranId: 'ACCT-0001', accountSynced: true, error: '', ignoreCallback: true });
  assert.deepEqual(ok.callback, {
    customerExternalId: 'TENANT-0001',
    status: 'SUCCESS',
    internalId: 'CUS-1',
    externalId: 'ACCT-0001',
    message: 'Success. Rillet customer up to date.',
    syncSourceId: 'SRC-1',
  });
  const failed = await respondTo({ decision: { action: 'fail', error: 'MAPPING_INCOMPLETE: x' }, invoice: true });
  assert.deepEqual(failed.response, {
    id: '',
    tranId: 'ACCT-0001',
    accountSynced: false,
    error: 'MAPPING_INCOMPLETE: x',
    ignoreCallback: true,
    // What Invoice Posted stops with: no ignoreCallback, so the router reports the invoice's FAILURE (review 2026-12-03).
    failure: { error: 'CUSTOMER_NOT_FOUND_IN_ERP: invoice SRC-1: the account did not sync. MAPPING_INCOMPLETE: x' },
  });
  assert.deepEqual(failed.callback, {
    customerExternalId: 'TENANT-0001',
    status: 'FAILURE',
    externalId: 'ACCT-0001',
    message: 'MAPPING_INCOMPLETE: x',
    syncSourceId: 'SRC-1',
  });
});

test('account-sync-response: a failed account names the caller\'s document (a credit memo)', async () => {
  const { data } = await runLogged(accountSyncResponse, {
    getAccountInput: { results: { ...inputFor(true), syncSourceId: 'CM-0001', syncSourceDocument: 'credit memo CM-0001' } },
    decideAccountSync: { results: { customerId: null, fields: {}, changed: [], error: null, action: 'fail', error: 'MAPPING_INCOMPLETE: x' } },
  });
  assert.deepEqual(data.response.failure, {
    error: 'CUSTOMER_NOT_FOUND_IN_ERP: credit memo CM-0001: the account did not sync. MAPPING_INCOMPLETE: x',
  });
});
