// Flow "Rillet Account Sync" (arc 0008, scaffolding): Rillet customer edits; the DealHub side is a stub for now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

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
