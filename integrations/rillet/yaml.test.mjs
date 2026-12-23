import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { OUT_FILE, render, stripComments } from './build-yaml.mjs';

const stepFile = (name) => readFileSync(new URL(`./steps/${name}`, import.meta.url), 'utf8');
const doc = parse(render());
const flow = (name) => doc.flows.find((f) => f.name === name).steps;
// Every step, including branch steps and loop bodies (`steps:` of a loop step).
const allSteps = (steps) =>
  steps.flatMap((s) => [s, ...(s.branches ?? []).flatMap((b) => allSteps(b.steps)), ...allSteps(s.steps ?? [])]);
const find = (flowName, stepName) => allSteps(flow(flowName)).find((s) => s.name === stepName);
const branch = (flowName, stepName, branchName) =>
  find(flowName, stepName).branches.find((b) => b.name === branchName).steps.map((s) => s.name);
const loopBody = (flowName, stepName) => find(flowName, stepName).steps.map((s) => s.name);

test('rillet.yml is up to date with build-yaml.mjs and steps/', () => {
  assert.equal(readFileSync(OUT_FILE, 'utf8'), render(), 'run: node integrations/rillet/build-yaml.mjs --write');
});

test('stripComments drops whole-line comments and extra blank lines only', () => {
  const src = '// header\n// more\n\nconst a = 1; // kept\n\n\n  // indented\nconst url = "https://x";\n';
  assert.equal(stripComments(src), 'const a = 1; // kept\n\nconst url = "https://x";\n');
});

const CODES = [
  ['Create Account Rillet', 'Get Account Input', 'get-account-input.cjs'],
  ['Create Account Rillet', 'Build Customer', 'build-customer.cjs'],
  ['Create Account Rillet', 'Build Account Response', 'build-account-response.cjs'],
  ['Create Account Rillet', 'Check Account Callback', 'check-account-callback.cjs'],
  ['Invoice Posted', 'Get Invoice Payload', 'get-invoice-payload.cjs'],
  ['Invoice Posted', 'Get Subsidiary', 'get-subsidiary.cjs'],
  ['Invoice Posted', 'Check Total', 'check-total.cjs'],
  ['Invoice Posted', 'Check Lines', 'check-lines.cjs'],
  ['Invoice Posted', 'Get New SKUs', 'get-new-skus.cjs'],
  ['Invoice Posted', 'Resolve Products', 'resolve-products.cjs'],
  ['Invoice Posted', 'Build Line', 'build-line.cjs'],
  ['Invoice Posted', 'Build Invoice', 'build-invoice.cjs'],
  ['Invoice Posted', 'Map Custom Fields', 'map-custom-fields.cjs'],
  ['Invoice Posted', 'Build Invoice Response', 'build-invoice-response.cjs'],
  ['Invoice Posted', 'Note Custom Fields', 'note-custom-fields.cjs'],
  ['Account Sync', 'Map Account Custom Fields', 'map-account-custom-fields.cjs'],
  ['Account Sync', 'Note Account Custom Fields', 'note-account-custom-fields.cjs'],
  ['Dealhub Callback', 'Parse Callback', 'parse-callback.cjs'],
  ['Rillet Webhook', 'Get Event', 'get-event.cjs'],
  ['Update Invoice Payments', 'Get Input', 'get-payments-input.cjs'],
  ['Update Invoice Payments', 'Check Invoice', 'check-invoice.cjs'],
  ['Update Invoice Payments', 'Get DealHub Payments', 'get-dealhub-payments.cjs'],
  ['Update Invoice Payments', 'Get Missing Payments', 'get-missing-payments.cjs'],
  ['Update Invoice Payments', 'Sync Payment', 'sync-payment.cjs'],
  ['Update Invoice Payments', 'Build Response', 'build-payments-response.cjs'],
  ['Rillet Account Sync', 'Get Input', 'get-customer-input.cjs'],
  ['Rillet Account Sync', 'Check Customer', 'check-customer.cjs'],
  ['Rillet Account Sync', 'Sync Account Name', 'sync-account-name.cjs'],
  ['Account Sync', 'Get Account Input', 'account-sync-input.cjs'],
  ['Account Sync', 'Build Customer', 'build-customer.cjs'],
  ['Account Sync', 'Decide Account Sync', 'decide-account-sync.cjs'],
  ['Account Sync', 'Build Account Response', 'account-sync-response.cjs'],
  ['Account Sync', 'Check Account Callback', 'check-account-callback.cjs'],
  ['Rillet Payments Sync', 'Get Input', 'payments-sync-input.cjs'],
  ['Rillet Payments Sync', 'Get Invoices', 'payments-sync-invoices.cjs'],
  ['Payment Sync', 'Get Payment Input', 'payment-sync-input.cjs'],
  ['Payment Sync', 'Check Payment', 'check-payment.cjs'],
  ['Payment Sync', 'Build Payment Response', 'payment-sync-response.cjs'],
  ['Credit Memo Sync', 'Get Credit Memo Payload', 'credit-memo-payload.cjs'],
  ['Credit Memo Sync', 'Check Lines', 'credit-memo-lines.cjs'],
  ['Credit Memo Sync', 'Get Subsidiary', 'get-subsidiary.cjs'],
  ['Credit Memo Sync', 'Get New SKUs', 'get-new-skus.cjs'],
  ['Credit Memo Sync', 'Resolve Products', 'resolve-products.cjs'],
  ['Credit Memo Sync', 'Build Credit Memo', 'build-credit-memo.cjs'],
  ['Credit Memo Sync', 'Build Credit Memo Response', 'credit-memo-response.cjs'],
  ['Credit Memo Application Sync', 'Get Application Input', 'application-input.cjs'],
  ['Credit Memo Application Sync', 'Check Application', 'check-application.cjs'],
  ['Credit Memo Application Sync', 'Build Application Response', 'application-response.cjs'],
];

// Maintainer, 2026-11-23: a DealHub developer will maintain these blocks, so they ship as written, comments included
// (only where they give needed context). Replaces the 2026-11-18 rule that stripped comment lines.
test('code steps carry the tested step files verbatim', () => {
  const embedded = allSteps(doc.flows.flatMap((f) => f.steps)).filter((s) => s.action.key === 'runCode');
  assert.equal(embedded.length, CODES.length);
  for (const [f, name, file] of CODES) assert.equal(find(f, name).inputs.code.value, stepFile(file), name);
});

test('step comments stay short: a header of at most 3 lines, no comment block over 3 lines', () => {
  for (const [, , file] of CODES) {
    const lines = stepFile(file).split('\n');
    let run = 0;
    for (const line of lines) {
      run = /^\s*\/\//.test(line) ? run + 1 : 0;
      assert.ok(run <= 3, `${file}: a comment block over 3 lines`);
    }
  }
});

// Review 2026-11-18: read the step results directly, no step-id constants.
test('step files read step results without step-id constants', () => {
  for (const [, , file] of CODES) assert.doesNotMatch(stepFile(file), /const [A-Z_]+_STEP\b/, file);
});

test('steps use the latest public component versions', () => {
  const versions = {};
  for (const f of doc.flows) for (const s of allSteps(f.steps)) versions[s.action.component.key] = s.action.component.version;
  assert.deepEqual(versions, {
    'webhook-triggers': 9,
    code: 11,
    'cross-flow': 4,
    rillet: 37,
    branch: 7,
    'stop-execution': 5,
    'dealhub-billy': 5,
    loop: 6,
  });
});

// Prismatic parses YAML 1.1, where an unquoted Yes/No/On/Off is a boolean (validate-yaml: "name: 'True' is not a str").
test('branch names stay strings under YAML 1.1', () => {
  const names = parse(render(), { version: '1.1' }).flows.flatMap((f) => allSteps(f.steps).flatMap((s) => [
    ...(s.branches ?? []).map((b) => b.name),
    ...(s.inputs.conditions?.value ?? []).map((c) => c.name),
  ]));
  assert.equal(names.length, 106); // +27: the credit memo flows add 9 two-way branches; +3: Has Custom Fields; +3: Has Account Custom Fields
  assert.ok(names.every((n) => ['Yes', 'Else', 'Payments', 'Account', 'Create', 'Update'].includes(n)), names.join());
  // The same trap for picklist values: an unquoted Off would reach Prismatic as false.
  const lever = parse(render(), { version: '1.1' }).requiredConfigVars.find((v) => v.key === 'Payment Sync');
  assert.deepEqual([lever.defaultValue, lever.pickList], ['None', ['None', 'Outbound (DealHub -> Rillet)', 'Inbound (Rillet -> DealHub)']]);
});

// NetSuite's way (design 2026-12-03): Invoice Posted asks Account Sync for its customer, after the checks and the
// subsidiary and before any Rillet write; a failed account sync stops the invoice. Story 8 totals stop first.
test('Invoice Posted gets its customer from Account Sync', () => {
  assert.deepEqual(flow('Invoice Posted').map((s) => s.name), [
    'Invoice Posted Trigger',
    'Get Invoice Payload',
    'Map Custom Fields',
    'Check Total',
    'Has Total',
    'Get Subsidiary',
    'Sync Account',
    'Account Synced',
    'Find Invoice',
    'Invoice Exists',
    'Build Invoice Response',
    'Held For Approval',
    'Has Custom Fields',
    'Note Custom Fields',
    'Return Invoice Response',
  ]);
  assert.deepEqual(branch('Invoice Posted', 'Has Total', 'Else'), ['Return Not Synced']);
  assert.equal(find('Invoice Posted', 'Return Not Synced').inputs.jsonBody.value, 'checkTotal.results.response');
  assert.deepEqual(find('Invoice Posted', 'Sync Account').inputs, {
    data: { type: 'reference', value: 'getInvoicePayload.results.accountSyncRequest' },
    flowName: { type: 'value', value: 'Account Sync' },
  });
  const synced = find('Invoice Posted', 'Account Synced').inputs.conditions.value[0].value;
  assert.deepEqual(synced, ['and', ['isTrue', { name: '', type: 'reference', value: 'syncAccount.results.accountSynced' }]]);
  assert.deepEqual(branch('Invoice Posted', 'Account Synced', 'Else'), ['Return Customer Error']);
  // Custom fields (design 2026-12-11): a found invoice goes on to the same response and metadata write as a created one.
  assert.deepEqual(branch('Invoice Posted', 'Invoice Exists', 'Yes'), []);
  assert.deepEqual(branch('Invoice Posted', 'Invoice Exists', 'Else'), [
    'Check Lines', 'Lines Valid', 'Find Products', 'Get New SKUs', 'Has New SKUs', 'Resolve Products', 'Products Resolved',
    'Loop Over Items', 'Build Invoice', 'Create Invoice',
  ]);
});

// PRD Story 2: account errors show on the account. Rillet errors are ignored by their steps and reported in the
// callback, which goes out before the flow returns; a failed search never leads to a create.
test('Create Account Rillet sends its callback, SUCCESS or FAILURE, before it returns', () => {
  assert.deepEqual(flow('Create Account Rillet').map((s) => s.name), [
    'Create Account Rillet Trigger',
    'Get Account Input',
    'Find Customer',
    'Find Failed',
    'Build Account Response',
    'Send Account Callback',
    'Check Account Callback',
    'Has Customer',
    'Return Account Response',
  ]);
  const findFailed = find('Create Account Rillet', 'Find Failed').inputs.conditions.value[0].value;
  assert.deepEqual(findFailed, ['and', ['exists', { name: '', type: 'reference', value: 'findCustomer.results.error' }]]);
  assert.deepEqual(branch('Create Account Rillet', 'Find Failed', 'Yes'), []);
  assert.deepEqual(branch('Create Account Rillet', 'Find Failed', 'Else'), ['Customer Exists']);
  assert.deepEqual(branch('Create Account Rillet', 'Customer Exists', 'Else'), ['Build Customer', 'Create Customer']);
  for (const name of ['Find Customer', 'Create Customer', 'Send Account Callback']) {
    assert.equal(find('Create Account Rillet', name).errorConfig?.errorHandlerType, 'ignore', name);
  }
});

// A failed router callback fails the Dealhub Callback run (the router ignores that run's result): visible, alertable.
test('Dealhub Callback no longer ignores a failed callback', () => {
  assert.equal(find('Dealhub Callback', 'Dealhub Callback').errorConfig, undefined);
});

// DealHub's shape (Xero, ns-billy): a loop over the invoice lines. Every line is checked before any Rillet call (design
// 2026-12-08), so the loop only builds.
test('Invoice Posted checks every line first, then maps each line in a loop', () => {
  const loop = find('Invoice Posted', 'Loop Over Items');
  assert.equal(loop.action.key, 'loopOverItems');
  assert.deepEqual(loop.inputs.items, { type: 'reference', value: 'getInvoicePayload.results.invoice.invoiceItems' });
  assert.deepEqual(loopBody('Invoice Posted', 'Loop Over Items'), ['Build Line']);
  assert.deepEqual(branch('Invoice Posted', 'Lines Valid', 'Yes'), []);
});

// Product mapping (design 2026-12-08): the SKUs' products, new SKUs added to the field, then one product per line.
test('Invoice Posted finds the products, adds new SKUs, resolves each line', () => {
  const connection = { type: 'configVar', value: 'Rillet Connection' };
  const fieldName = { type: 'configVar', value: 'Rillet SKU Field' };
  const findProducts = find('Invoice Posted', 'Find Products');
  assert.equal(findProducts.action.key, 'findProductsByFieldValues');
  assert.deepEqual(findProducts.inputs, { connection, fieldName, values: { type: 'reference', value: 'checkLines.results.skus' } });
  const hasNew = find('Invoice Posted', 'Has New SKUs').inputs.conditions.value[0].value;
  assert.deepEqual(hasNew, ['and', ['isTrue', { name: '', type: 'reference', value: 'getNewSkus.results.hasNewSkus' }]]);
  assert.deepEqual(branch('Invoice Posted', 'Has New SKUs', 'Yes'), ['Add Field Values']);
  assert.deepEqual(branch('Invoice Posted', 'Has New SKUs', 'Else'), []);
  const addValues = find('Invoice Posted', 'Add Field Values');
  assert.equal(addValues.action.key, 'addFieldValues');
  assert.deepEqual(addValues.inputs, { connection, fieldName, values: { type: 'reference', value: 'getNewSkus.results.newSkus' } });
  assert.deepEqual(branch('Invoice Posted', 'Products Resolved', 'Yes'), []);
});

// Anti-goal (design 2026-11-19): Xero collects lines in flow-level saved state, shared by concurrent runs.
test('no Invoice Posted step saves state', () => {
  assert.deepEqual(allSteps(flow('Invoice Posted')).filter((s) => s.action.component.key === 'persist-data'), []);
});

// Review 2026-11-18: each case stops with its own status; the router reads `error` in the last step's result as FAILURE.
const stop = (flowName, stepName) => {
  const s = find(flowName, stepName);
  assert.equal(s.action.key, 'stopExecution', stepName);
  return [s.inputs.statusCode.value, s.inputs.jsonBody.value];
};

test('early returns stop with a status per case', () => {
  assert.deepEqual(branch('Invoice Posted', 'Lines Valid', 'Else'), ['Return Line Error']);
  assert.deepEqual(stop('Invoice Posted', 'Return Line Error'), ['400', 'checkLines.results.response']);
  assert.deepEqual(branch('Invoice Posted', 'Products Resolved', 'Else'), ['Return Product Error']);
  assert.deepEqual(stop('Invoice Posted', 'Return Product Error'), ['400', 'resolveProducts.results.response']);
  assert.deepEqual(stop('Invoice Posted', 'Return Customer Error'), ['200', 'syncAccount.results.failure']);
  assert.deepEqual(branch('Invoice Posted', 'Held For Approval', 'Yes'), ['Return Approval Pending']);
  assert.deepEqual(stop('Invoice Posted', 'Return Approval Pending'), ['202', 'buildInvoiceResponse.results.response']);
  assert.deepEqual(stop('Invoice Posted', 'Return Invoice Response'), ['200', 'noteCustomFields.results.response']);
  assert.deepEqual(branch('Create Account Rillet', 'Has Customer', 'Else'), ['Return Customer Error']);
  // 200: Invoke Flow (Spectral's invokeFlow, a plain axios.post) throws on a non-2xx answer, which would hide the typed
  // reason from its caller. Callers read `error` from the body, as the router does.
  assert.deepEqual(stop('Create Account Rillet', 'Return Customer Error'), ['200', 'buildAccountResponse.results.response']);
});

// The router labels the event "account" when the last step's name contains "account" (Subskribe Generic Router).
test('no Invoice Posted stop step has "account" in its name', () => {
  const stops = allSteps(flow('Invoice Posted')).filter((s) => s.action.key === 'stopExecution').map((s) => s.name);
  assert.equal(stops.length, 6);
  for (const name of stops) assert.doesNotMatch(name, /account/i);
});

// Create Invoice (rillet v7) turns the key into a UUID v8: no second proposal for a held invoice (TARGET §4).
// Two invoices for a new account at once must not create two customers (arc 0005, 2026-12-01).
test('Create Customer uses the key named after the DealHub account', () => {
  assert.deepEqual(find('Create Account Rillet', 'Create Customer').inputs.idempotencyKey, {
    type: 'reference',
    value: 'getAccountInput.results.idempotencyKey',
  });
});

test('Create Invoice uses the key named after the DealHub invoice', () => {
  assert.deepEqual(find('Invoice Posted', 'Create Invoice').inputs.idempotencyKey, {
    type: 'reference',
    value: 'getInvoicePayload.results.idempotencyKey',
  });
});

test('flows match the router contract', () => {
  assert.deepEqual(doc.flows.map((f) => [f.name, f.isSynchronous, f.endpointSecurityType]), [
    ['Invoice Posted', false, 'customer_optional'],
    ['Create Account Rillet', true, 'customer_optional'],
    ['Dealhub Callback', false, 'customer_optional'],
    ['Rillet Webhook', false, 'customer_optional'],
    ['Update Invoice Payments', false, 'customer_optional'],
    ['Rillet Account Sync', false, 'customer_optional'],
    ['Account Sync', true, 'customer_optional'],
    ['Rillet Payments Sync', false, 'customer_optional'],
    ['Payment Sync', false, 'customer_optional'],
    ['Credit Memo Sync', false, 'customer_optional'],
    ['Credit Memo Application Sync', false, 'customer_optional'],
  ]);
  assert.equal(doc.endpointType, 'flow_specific');
});

// DealHub labels its integrations "revhub" (Xero too); someone added it in the designer on 2026-11-18.
test('the integration carries the revhub label', () => {
  assert.deepEqual(doc.labels, ['revhub']);
});

// Arc 0007 Phase 1 (design 2026-11-23): new flows come after the existing ones. The router's "first flow" for unknown
// events is the API's order, not this one (Account Sync came first on DEV, 2026-12-03).
test('flow order: the existing three first, then Rillet Webhook, Update Invoice Payments, Rillet Account Sync, Account Sync, Rillet Payments Sync, Payment Sync', () => {
  assert.deepEqual(doc.flows.map((f) => f.name), [
    'Invoice Posted',
    'Create Account Rillet',
    'Dealhub Callback',
    'Rillet Webhook',
    'Update Invoice Payments',
    'Rillet Account Sync',
    'Account Sync',
    'Rillet Payments Sync',
    'Payment Sync',
    'Credit Memo Sync',
    'Credit Memo Application Sync',
  ]);
});

// Phase 2 capture (design 2026-12-08): DealHub's flow name; answers FAILURE until built, calls nothing.
// DealHub → Rillet payments (design 2026-12-08): checks before any write; refusals answer 200 { error }; no queue.
test('Payment Sync: input, Rillet reads, checks, then the payment unless already recorded', () => {
  assert.deepEqual(flow('Payment Sync').map((s) => s.name), [
    'Payment Sync Trigger', 'Get Payment Input', 'Input Valid', 'Get Invoice', 'List Banks', 'List Invoice Payments',
    'Check Payment', 'Payment OK', 'Already Recorded', 'Build Payment Response', 'Return Payment Response',
  ]);
  assert.equal(doc.flows.find((f) => f.name === 'Payment Sync').queueConfig, undefined);
  assert.deepEqual(branch('Payment Sync', 'Input Valid', 'Else'), ['Return Input Error']);
  assert.deepEqual(stop('Payment Sync', 'Return Input Error'), ['200', 'getPaymentInput.results.response']);
  assert.deepEqual(branch('Payment Sync', 'Payment OK', 'Else'), ['Return Payment Error']);
  assert.deepEqual(stop('Payment Sync', 'Return Payment Error'), ['200', 'checkPayment.results.response']);
  assert.deepEqual(branch('Payment Sync', 'Already Recorded', 'Yes'), []);
  assert.deepEqual(branch('Payment Sync', 'Already Recorded', 'Else'), ['Create Invoice Payment']);
  assert.deepEqual(stop('Payment Sync', 'Return Payment Response'), ['200', 'buildPaymentResponse.results.response']);
  const connection = { type: 'configVar', value: 'Rillet Connection' };
  const invoiceId = { type: 'reference', value: 'getPaymentInput.results.invoiceId' };
  assert.deepEqual(find('Payment Sync', 'Get Invoice').inputs, { connection, invoiceId });
  assert.deepEqual(find('Payment Sync', 'List Banks').inputs, { connection });
  assert.deepEqual(find('Payment Sync', 'List Invoice Payments').inputs, { connection, invoiceId });
  const create = find('Payment Sync', 'Create Invoice Payment');
  assert.equal(create.action.key, 'createInvoicePayment');
  assert.deepEqual(create.inputs, {
    connection,
    ...Object.fromEntries(['invoiceId', 'amount', 'currency', 'date', 'accountCode', 'idempotencyKey']
      .map((k) => [k, { type: 'reference', value: `checkPayment.results.create.${k}` }])),
  });
  for (const s of allSteps(flow('Payment Sync'))) assert.doesNotMatch(s.name, /account/i, s.name);
});

test('Rillet Webhook trigger is rillet/rilletWebhook on the Rillet Connection', () => {
  const trigger = flow('Rillet Webhook')[0];
  assert.equal(trigger.isTrigger, true);
  assert.deepEqual([trigger.action.component.key, trigger.action.key], ['rillet', 'rilletWebhook']);
  assert.deepEqual(trigger.inputs.connection, { type: 'configVar', value: 'Rillet Connection' });
  assert.deepEqual(flow('Rillet Webhook').map((s) => s.name), ['Rillet Webhook Trigger', 'Get Event', 'Route Event']);
});

// Route Event: one branch per routed event, as QuickBooks' "Branch on Expression" (named conditions, equal).
test('Route Event sends payments to Update Invoice Payments and customer updates to Rillet Account Sync', () => {
  const conditions = find('Rillet Webhook', 'Route Event').inputs.conditions.value;
  assert.deepEqual(conditions.map((c) => [c.name, c.value[1][0], c.value[1][1].value, c.value[1][2].value]), [
    ['Payments', 'equal', 'getEvent.results.route', 'payments'],
    ['Account', 'equal', 'getEvent.results.route', 'account'],
  ]);
  assert.deepEqual(branch('Rillet Webhook', 'Route Event', 'Payments'), ['Update Payments']);
  assert.deepEqual(branch('Rillet Webhook', 'Route Event', 'Account'), ['Invoke Rillet Account Sync']);
  assert.deepEqual(branch('Rillet Webhook', 'Route Event', 'Else'), []);
  for (const [step, target] of [['Update Payments', 'Update Invoice Payments'], ['Invoke Rillet Account Sync', 'Rillet Account Sync']]) {
    const invoke = find('Rillet Webhook', step);
    assert.equal(invoke.action.key, 'invokeFlow');
    assert.deepEqual(invoke.inputs, {
      data: { type: 'reference', value: 'getEvent.results.flowInput' },
      flowName: { type: 'value', value: target },
    });
  }
});

test('Rillet Account Sync: Get Customer, ours?, then the DealHub stub', () => {
  assert.deepEqual(flow('Rillet Account Sync').map((s) => s.name), [
    'Rillet Account Sync Trigger',
    'Get Input',
    'Get Customer',
    'Check Customer',
    'Is Ours',
    'Sync Account Name',
    'Return Sync Response',
  ]);
  assert.deepEqual(find('Rillet Account Sync', 'Get Customer').inputs, {
    connection: { type: 'configVar', value: 'Rillet Connection' },
    customerId: { type: 'reference', value: 'getInput.results.customerId' },
  });
  assert.deepEqual(branch('Rillet Account Sync', 'Is Ours', 'Else'), ['Return Skipped']);
  assert.equal(find('Rillet Account Sync', 'Return Sync Response').inputs.jsonBody.value, 'syncAccountName.results');
});

test('Update Invoice Payments: async; Is Ours Else = Return Skipped; loop body = [Sync Payment]', () => {
  assert.deepEqual(flow('Update Invoice Payments').map((s) => s.name), [
    'Update Invoice Payments Trigger',
    'Get Input',
    'Inbound On',
    'Get Invoice',
    'Check Invoice',
    'Is Ours',
    'List Invoice Payments',
    'Get DealHub Payments',
    'DealHub Knows Invoice',
    'Get Missing Payments',
    'Loop Over Items',
    'Build Response',
    'Return Payments Response',
  ]);
  assert.equal(doc.flows.find((f) => f.name === 'Update Invoice Payments').isSynchronous, false);
  assert.deepEqual(branch('Update Invoice Payments', 'Inbound On', 'Yes'), []);
  assert.deepEqual(branch('Update Invoice Payments', 'Inbound On', 'Else'), ['Return Switched Off']);
  assert.equal(find('Update Invoice Payments', 'Inbound On').inputs.conditions.value[0].value[1][1].value, 'getInput.results.shouldContinue');
  assert.deepEqual(stop('Update Invoice Payments', 'Return Switched Off'), ['200', 'getInput.results']);
  assert.deepEqual(branch('Update Invoice Payments', 'Is Ours', 'Yes'), []);
  assert.deepEqual(branch('Update Invoice Payments', 'Is Ours', 'Else'), ['Return Skipped']);
  assert.equal(find('Update Invoice Payments', 'Is Ours').inputs.conditions.value[0].value[1][1].value, 'checkInvoice.results.shouldContinue');
  assert.deepEqual(stop('Update Invoice Payments', 'Return Skipped'), ['200', 'checkInvoice.results']);
  assert.deepEqual(branch('Update Invoice Payments', 'DealHub Knows Invoice', 'Yes'), []);
  assert.deepEqual(branch('Update Invoice Payments', 'DealHub Knows Invoice', 'Else'), ['Return Unknown Invoice']);
  assert.equal(find('Update Invoice Payments', 'DealHub Knows Invoice').inputs.conditions.value[0].value[1][1].value, 'getDealhubPayments.results.shouldContinue');
  assert.deepEqual(stop('Update Invoice Payments', 'Return Unknown Invoice'), ['200', 'getDealhubPayments.results']);
  assert.deepEqual(stop('Update Invoice Payments', 'Return Payments Response'), ['200', 'buildResponse.results']);
  assert.deepEqual(find('Update Invoice Payments', 'Loop Over Items').inputs.items, { type: 'reference', value: 'getMissingPayments.results.missingPayments' });
  assert.deepEqual(loopBody('Update Invoice Payments', 'Loop Over Items'), ['Sync Payment']);
  for (const name of ['Get Invoice', 'List Invoice Payments']) {
    assert.deepEqual(find('Update Invoice Payments', name).inputs, {
      connection: { type: 'configVar', value: 'Rillet Connection' },
      invoiceId: { type: 'reference', value: 'getInput.results.invoiceId' },
    }, name);
  }
});

test('every rillet step pins version 37', () => {
  const rillet = doc.flows.flatMap((f) => allSteps(f.steps)).filter((s) => s.action.component.key === 'rillet');
  assert.equal(rillet.length, 29); // Invoice Posted 5, Create Account Rillet 2, Account Sync 6, trigger, Get Invoice, List Invoice Payments, Get Customer, List Payments, Payment Sync 4, Credit Memo Sync 4, Credit Memo Application Sync 3
  for (const s of rillet) assert.equal(s.action.component.version, 37, s.name);
});

// Phase 1 (design 2026-12-07): on demand. { since? } lists the payments updated since; { invoiceIds } skips the listing.
test('Rillet Payments Sync: input, list when needed, then Update Invoice Payments per invoice', () => {
  assert.deepEqual(flow('Rillet Payments Sync').map((s) => s.name), [
    'Rillet Payments Sync Trigger',
    'Get Input',
    'Needs Listing',
    'Get Invoices',
    'Loop Over Invoices',
    'Return Dispatched',
  ]);
  assert.equal(find('Rillet Payments Sync', 'Rillet Payments Sync Trigger').action.key, 'webhook');
  assert.equal(find('Rillet Payments Sync', 'Needs Listing').inputs.conditions.value[0].value[1][1].value, 'getInput.results.list');
  assert.deepEqual(branch('Rillet Payments Sync', 'Needs Listing', 'Yes'), ['List Payments']);
  assert.deepEqual(branch('Rillet Payments Sync', 'Needs Listing', 'Else'), []);
  const list = find('Rillet Payments Sync', 'List Payments');
  assert.equal(list.action.key, 'listPaymentsUpdatedSince');
  assert.deepEqual(list.inputs, {
    connection: { type: 'configVar', value: 'Rillet Connection' },
    since: { type: 'reference', value: 'getInput.results.since' },
  });
  assert.deepEqual(find('Rillet Payments Sync', 'Loop Over Invoices').inputs.items, { type: 'reference', value: 'getInvoices.results.items' });
  assert.deepEqual(loopBody('Rillet Payments Sync', 'Loop Over Invoices'), ['Sync Invoice']);
  assert.deepEqual(find('Rillet Payments Sync', 'Sync Invoice').inputs, {
    data: { type: 'reference', value: 'loopOverInvoices.currentItem' },
    flowName: { type: 'value', value: 'Update Invoice Payments' },
  });
  assert.deepEqual(stop('Rillet Payments Sync', 'Return Dispatched'), ['200', 'getInvoices.results']);
  assert.equal(doc.flows.find((f) => f.name === 'Rillet Payments Sync').queueConfig, undefined);
});

test('no stop step in the new flows has "account" in its name', () => {
  for (const f of ['Rillet Webhook', 'Update Invoice Payments', 'Rillet Account Sync']) {
    for (const s of allSteps(flow(f)).filter((x) => x.action.key === 'stopExecution')) assert.doesNotMatch(s.name, /account/i);
  }
});

// Keys from the scratch integration's export (2026-11-23): Sequential (FIFO), no dedup id, no retry (retries block the queue).
test('Update Invoice Payments, Rillet Account Sync and Credit Memo Application Sync run Sequential (FIFO), nothing else does', () => {
  const fifo = ['Update Invoice Payments', 'Rillet Account Sync', 'Credit Memo Application Sync'];
  for (const name of fifo) {
    assert.deepEqual(doc.flows.find((x) => x.name === name).queueConfig, { singletonExecutions: false, usesFifoQueue: true });
    assert.equal(flow(name)[0].errorConfig, undefined, `no retry on the ${name} trigger`);
  }
  for (const other of doc.flows.filter((x) => !fifo.includes(x.name))) assert.equal(other.queueConfig, undefined, other.name);
});

// Removed 2026-12-07: each Subsidiaries row carries its DealHub bank account (TARGET Q22, temporary).
test('no DealHub Bank Account Id config var; the Configuration page', () => {
  assert.equal(doc.requiredConfigVars.find((v) => v.key === 'DealHub Bank Account Id'), undefined);
  assert.deepEqual(doc.configPages[0].elements.map((e) => e.value), [
    'Rillet Connection',
    'Rillet SKU Field',
    'External Reference Type',
    'Payment Sync',
  ]);
});

// Product mapping (design 2026-12-08): the field's name replaces the fixed product.
test('Rillet SKU Field replaces Rillet Product Id', () => {
  assert.equal(doc.requiredConfigVars.find((v) => v.key === 'Rillet Product Id'), undefined);
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Rillet SKU Field');
  assert.deepEqual([cv.dataType, cv.defaultValue, cv.orgOnly, cv.meta], ['string', 'DealHub SKU', false, undefined]);
  assert.equal(
    cv.description,
    'Name of the Rillet product custom field that holds the DealHub SKU. Create it in Rillet, visible on Product; new SKUs are added to it as values.',
  );
});

// Org-only lever: hidden from customers, so it needs its default; the default gates nothing (DealHub routes).
test('Payment Sync: org-only picklist None / Outbound / Inbound, default None, on the Configuration page', () => {
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Payment Sync');
  assert.deepEqual(
    [cv.dataType, cv.defaultValue, cv.pickList, cv.orgOnly, cv.meta],
    ['picklist', 'None', ['None', 'Outbound (DealHub -> Rillet)', 'Inbound (Rillet -> DealHub)'], true, { visibleToCustomerDeployer: false, visibleToOrgDeployer: true }],
  );
  assert.equal(
    cv.description,
    'The one payment direction this instance runs. None (default): no payment syncs until someone sets it on purpose. A tenant runs one direction.',
  );
});

// An input the connection config var doesn't list is missing from the wizard and the Test Runner credentials (observed 2026-11-26).
test('Rillet Connection lists every rilletApiKey input, Webhook Token included, all empty but environment', () => {
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Rillet Connection');
  const visible = { orgOnly: false, visibleToCustomerDeployer: true, visibleToOrgDeployer: true };
  assert.deepEqual(cv.inputs, {
    apiKey: { meta: visible, type: 'value', value: '' },
    environment: { meta: visible, type: 'value', value: 'sandbox' },
    webhookToken: { meta: visible, type: 'value', value: '' },
  });
});

// PRD Story 1: "Mapping tables the admin fills. DealHub entity → Rillet subsidiary", no default. The form is the rillet
// component's data source again (v23, design 2026-12-08): Rillet subsidiary and bank account dropdowns, the DealHub
// entity typed, the DealHub bank account as an extra typed column (saved rows keep their keys).
test('Entity Subsidiary Mapping: the rillet component form (v35), entity typed, DealHub bank account as an extra column', () => {
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Entity Subsidiary Mapping');
  const hidden = { orgOnly: true, visibleToCustomerDeployer: false, visibleToOrgDeployer: false };
  assert.deepEqual([cv.dataType, cv.defaultValue, cv.orgOnly], ['jsonForm', '', false]);
  assert.deepEqual(cv.dataSource, { component: { isPublic: false, key: 'rillet', version: 37 }, key: 'subsidiaryMapping' });
  assert.deepEqual(cv.inputs, {
    connection: { meta: hidden, type: 'configVar', value: 'Rillet Connection' },
    contextValue: { meta: hidden, type: 'value', value: '' },
    keyColumn: { meta: hidden, type: 'value', value: 'DealHub Entity' },
    // Prismatic fills the component's default on import (2026-12-08): set it, hidden, so the re-export round-trips.
    keyDescription: { meta: hidden, type: 'value', value: 'The DealHub entity id (ENT-…) or display id (ENT-1).' },
    extraColumns: {
      meta: hidden,
      type: 'value',
      value: JSON.stringify([{
        title: 'DealHub Bank Account',
        description: "BANK-…: the DealHub bank account for payments on this subsidiary's invoices. Empty: none is sent.",
      }]),
    },
    // v25 accordion: each panel headed by the subsidiary's name (the entity is an id until DealHub gives us names).
    headerColumn: { meta: hidden, type: 'value', value: 'Rillet Subsidiary' },
    listLabel: { meta: hidden, type: 'value', value: 'Subsidiaries' },
  });
  assert.deepEqual(doc.configPages.map((p) => p.name), ['Configuration', 'Subsidiaries', 'Custom Fields']);
  assert.deepEqual(doc.configPages[1].elements, [{ type: 'configVar', value: 'Entity Subsidiary Mapping' }]);
});

// Option A (maintainer, 2026-12-08): the key served only the demo entity dropdown; it can't go to production.
test('no DealHub API Key or DealHub Entities config var, and no form code', () => {
  for (const key of ['DealHub API Key', 'DealHub Entities']) {
    assert.equal(doc.requiredConfigVars.find((v) => v.key === key), undefined, key);
  }
  assert.equal(existsSync(new URL('./steps/subsidiary-form.cjs', import.meta.url)), false);
});

// DealHub → Rillet (design 2026-12-03): NetSuite's Account Sync, small. Called by DealHub's router (today Order Executed)
// and by Invoice Posted. Rillet errors are ignored by their steps and answered as FAILURE; always 200.
test('Account Sync: find by ERP id or reference, then create, update or nothing; answer and, for invoices, call back', () => {
  const accountSync = doc.flows.find((f) => f.name === 'Account Sync');
  assert.equal(accountSync.isSynchronous, true);
  assert.deepEqual(flow('Account Sync').map((s) => s.name), [
    'Account Sync Trigger',
    'Get Account Input',
    'Build Customer',
    'Has ERP Id',
    'Decide Account Sync',
    'Sync Action',
    'Build Account Response',
    'Called From Invoice Posted',
    'Map Account Custom Fields',
    'Has Account Custom Fields',
    'Note Account Custom Fields',
    'Return Account Response',
  ]);
  const ref = (value) => ({ type: 'reference', value });
  const hasErpId = find('Account Sync', 'Has ERP Id').inputs.conditions.value[0].value;
  assert.deepEqual(hasErpId, ['and', ['exists', { name: '', ...ref('getAccountInput.results.erpId') }]]);
  assert.deepEqual(branch('Account Sync', 'Has ERP Id', 'Yes'), ['Get Customer']);
  assert.deepEqual(branch('Account Sync', 'Has ERP Id', 'Else'), ['Find Customer']);
  assert.deepEqual(find('Account Sync', 'Get Customer').inputs.customerId, ref('getAccountInput.results.erpId'));
  const actions = find('Account Sync', 'Sync Action').inputs.conditions.value;
  assert.deepEqual(actions.map((c) => c.value[1][2].value), ['create', 'update']);
  assert.deepEqual(actions[0].value[1][1], { name: '', ...ref('decideAccountSync.results.action') });
  assert.deepEqual(branch('Account Sync', 'Sync Action', 'Create'), ['Create Customer', 'Create Failed']);
  assert.deepEqual(branch('Account Sync', 'Sync Action', 'Update'), ['Update Customer Fields']);
  assert.deepEqual(branch('Account Sync', 'Sync Action', 'Else'), []);
  const createFailed = find('Account Sync', 'Create Failed').inputs.conditions.value[0].value;
  assert.deepEqual(createFailed, ['and', ['exists', { name: '', ...ref('createCustomer.results.error') }]]);
  assert.deepEqual(branch('Account Sync', 'Create Failed', 'Yes'), ['Find Customer Again']);
  const create = find('Account Sync', 'Create Customer').inputs;
  assert.deepEqual([create.customer, create.idempotencyKey], [ref('buildCustomer.results'), ref('getAccountInput.results.idempotencyKey')]);
  const update = find('Account Sync', 'Update Customer Fields').inputs;
  assert.deepEqual([update.customerId, update.fields], [ref('decideAccountSync.results.customerId'), ref('decideAccountSync.results.fields')]);
  assert.deepEqual(branch('Account Sync', 'Called From Invoice Posted', 'Yes'), ['Send Account Callback', 'Check Account Callback']);
  assert.deepEqual(find('Account Sync', 'Send Account Callback').inputs.entityData, ref('buildAccountResponse.results.callback'));
  assert.deepEqual(stop('Account Sync', 'Return Account Response'), ['200', 'buildAccountResponse.results.response']);
  const ignored = ['Build Customer', 'Get Customer', 'Find Customer', 'Create Customer', 'Find Customer Again', 'Update Customer Fields', 'Send Account Callback'];
  for (const name of ignored) assert.equal(find('Account Sync', name).errorConfig?.errorHandlerType, 'ignore', name);
});

// v22's renameAttributes was import-only: shipped again, it would rename the new "Account Sync".
test('no renameAttributes in the integration', () => {
  assert.equal('renameAttributes' in doc, false);
});

// DealHub → Rillet credit memos (design 2026-12-09, Campfire's flow #9): every check before any Rillet write, Account
// Sync for the customer, found → answered, else Invoice Posted's product mapping, then the memo (keyed). No queue.
test('Credit Memo Sync: checks, subsidiary, customer, found or created', () => {
  const name = 'Credit Memo Sync';
  assert.deepEqual(flow(name).map((s) => s.name), [
    'Credit Memo Sync Trigger', 'Get Credit Memo Payload', 'Payload Valid', 'Check Lines', 'Lines Valid', 'Get Subsidiary',
    'Sync Account', 'Account Synced', 'Find Credit Memo', 'Credit Memo Exists', 'Build Credit Memo Response',
    'Return Credit Memo Response',
  ]);
  assert.equal(doc.flows.find((f) => f.name === name).queueConfig, undefined);
  assert.deepEqual(branch(name, 'Payload Valid', 'Else'), ['Return Input Error']);
  assert.deepEqual(stop(name, 'Return Input Error'), ['200', 'getCreditMemoPayload.results.response']);
  assert.deepEqual(branch(name, 'Lines Valid', 'Else'), ['Return Line Error']);
  assert.deepEqual(stop(name, 'Return Line Error'), ['200', 'checkLines.results.response']);
  assert.deepEqual(find(name, 'Sync Account').inputs, {
    data: { type: 'reference', value: 'getCreditMemoPayload.results.accountSyncRequest' },
    flowName: { type: 'value', value: 'Account Sync' },
  });
  assert.deepEqual(branch(name, 'Account Synced', 'Else'), ['Return Customer Error']);
  assert.deepEqual(stop(name, 'Return Customer Error'), ['200', 'syncAccount.results.failure']);
  const connection = { type: 'configVar', value: 'Rillet Connection' };
  const findMemo = find(name, 'Find Credit Memo');
  assert.equal(findMemo.action.key, 'findCreditMemoByExternalReference');
  assert.deepEqual(findMemo.inputs, {
    connection,
    customerId: { type: 'reference', value: 'syncAccount.results.id' },
    externalReferenceType: { type: 'configVar', value: 'External Reference Type' },
    externalReferenceId: { type: 'reference', value: 'getCreditMemoPayload.results.number' },
  });
  assert.deepEqual(branch(name, 'Credit Memo Exists', 'Yes'), []);
  assert.deepEqual(branch(name, 'Credit Memo Exists', 'Else'), [
    'Find Products', 'Get New SKUs', 'Has New SKUs', 'Resolve Products', 'Products Resolved', 'Build Credit Memo',
    'Create Credit Memo',
  ]);
  assert.deepEqual(branch(name, 'Has New SKUs', 'Yes'), ['Add Field Values']);
  assert.deepEqual(branch(name, 'Products Resolved', 'Else'), ['Return Product Error']);
  assert.deepEqual(stop(name, 'Return Product Error'), ['200', 'resolveProducts.results.response']);
  const create = find(name, 'Create Credit Memo');
  assert.equal(create.action.key, 'createCreditMemo');
  assert.deepEqual(create.inputs, {
    connection,
    creditMemo: { type: 'reference', value: 'buildCreditMemo.results' },
    idempotencyKey: { type: 'reference', value: 'getCreditMemoPayload.results.idempotencyKey' },
  });
  assert.deepEqual(stop(name, 'Return Credit Memo Response'), ['200', 'buildCreditMemoResponse.results.response']);
});

// Campfire's flow #10 on Rillet's full-set endpoint. FIFO: two applications of one memo at once would each post their
// own set, and the second would remove the first (design 2026-12-09).
test('Credit Memo Application Sync: input, Rillet reads, checks, then the full set unless already applied', () => {
  const name = 'Credit Memo Application Sync';
  assert.deepEqual(flow(name).map((s) => s.name), [
    'Credit Memo Application Sync Trigger', 'Get Application Input', 'Input Valid', 'Get Credit Memo', 'Get Invoice',
    'Check Application', 'Application OK', 'Already Applied', 'Build Application Response', 'Return Application Response',
  ]);
  assert.deepEqual(doc.flows.find((f) => f.name === name).queueConfig, { singletonExecutions: false, usesFifoQueue: true });
  assert.equal(flow(name)[0].errorConfig, undefined, 'no retry on the trigger');
  assert.deepEqual(branch(name, 'Input Valid', 'Else'), ['Return Input Error']);
  assert.deepEqual(stop(name, 'Return Input Error'), ['200', 'getApplicationInput.results.response']);
  const connection = { type: 'configVar', value: 'Rillet Connection' };
  assert.deepEqual(find(name, 'Get Credit Memo').inputs, {
    connection, creditMemoId: { type: 'reference', value: 'getApplicationInput.results.creditMemoId' },
  });
  assert.deepEqual(find(name, 'Get Invoice').inputs, {
    connection, invoiceId: { type: 'reference', value: 'getApplicationInput.results.invoiceId' },
  });
  assert.deepEqual(branch(name, 'Application OK', 'Else'), ['Return Application Error']);
  assert.deepEqual(stop(name, 'Return Application Error'), ['200', 'checkApplication.results.response']);
  assert.deepEqual(branch(name, 'Already Applied', 'Yes'), []);
  assert.deepEqual(branch(name, 'Already Applied', 'Else'), ['Apply Credit Memo']);
  const apply = find(name, 'Apply Credit Memo');
  assert.equal(apply.action.key, 'reconcileCreditMemoApplications');
  assert.deepEqual(apply.inputs, {
    connection,
    creditMemoId: { type: 'reference', value: 'checkApplication.results.creditMemoId' },
    applications: { type: 'reference', value: 'checkApplication.results.applications' },
  });
  assert.deepEqual(stop(name, 'Return Application Response'), ['200', 'buildApplicationResponse.results.response']);
});

test('no stop step in the credit memo flows has "account" in its name', () => {
  for (const f of ['Credit Memo Sync', 'Credit Memo Application Sync']) {
    for (const s of allSteps(flow(f)).filter((x) => x.action.key === 'stopExecution')) assert.doesNotMatch(s.name, /account/i, s.name);
  }
});

// Prismatic's export carries the designer's test configuration since 2026-12-09 (configuration.instance.version, seen in
// rillet-export.yml); importing without it might detach the test config (maintainer: keep it).
// The Billy connection is DealHub's org-level scoped config var (DEV: rillet-export.yml's useScopedConfigVar). A wrong id
// still builds and passes the other tests, but Prismatic refuses the YAML (2026-12-21: a script swapped it by mistake).
test('the Dealhub Billy Connection points at DealHub\'s scoped config var', () => {
  const billy = doc.requiredConfigVars.find((v) => v.key === 'Dealhub Billy Connection');
  assert.equal(billy.useScopedConfigVar, 'e3513873-8287-4edc-9ce3-11a0d769ee8c');
});

test('the integration keeps the designer test configuration reference from the export', () => {
  assert.deepEqual(doc.configuration, { instance: { version: '67efeb4b-c21e-4182-8c17-709ab4a10dc9' } });
});

// Custom fields (design 2026-12-11): DealHub invoice custom field → Rillet invoice metadata, on a page of its own after
// Subsidiaries; the rillet v27 form lists both sides and keeps saved values that left a list (Saved Rows Config Var).
test('Invoice Custom Field Map: the rillet Metadata Field Mapping form, on the Custom Fields page', () => {
  // A new key (2026-12-14): v36's stored array under "Invoice Custom Fields" blocks the wizard against the object schema.
  assert.equal(doc.requiredConfigVars.some((v) => v.key === 'Invoice Custom Fields'), false);
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Invoice Custom Field Map');
  const hidden = { orgOnly: true, visibleToCustomerDeployer: false, visibleToOrgDeployer: false };
  assert.deepEqual([cv.dataType, cv.defaultValue, cv.orgOnly], ['jsonForm', '', false]);
  assert.deepEqual(cv.dataSource, { component: { isPublic: false, key: 'rillet', version: 37 }, key: 'metadataMapping' });
  assert.deepEqual(cv.inputs, {
    connection: { meta: hidden, type: 'configVar', value: 'Rillet Connection' },
    contextValue: { meta: hidden, type: 'value', value: '' },
    rilletEntityType: { meta: hidden, type: 'value', value: 'INVOICE' },
    dealhubObject: { meta: hidden, type: 'value', value: 'INVOICE' },
    dealhubConnection: { meta: hidden, type: 'value', value: 'Dealhub Billy Connection' },
    // v28: wired as the spike's page was (designer 2026-12-11: context.configVars alone didn't carry it).
    dealhubBillyConnection: { meta: hidden, type: 'configVar', value: 'Dealhub Billy Connection' },
    keyColumn: { meta: hidden, type: 'value', value: 'DealHub Custom Field' },
    savedRowsConfigVar: { meta: hidden, type: 'value', value: 'Invoice Custom Field Map' },
    rows: { meta: hidden, type: 'value', value: 'custom' },
  });
  // Campfire's page format (stuff/campfire-export-2.yml:19-47): the page's text as HTML elements, the form without text.
  assert.deepEqual(doc.configPages[2].elements, [
    { type: 'htmlElement', value: '<h2>Custom Fields</h2>' },
    { type: 'htmlElement', value: '<p>Sync your DealHub custom fields to Rillet metadata fields.</p>' },
    {
      type: 'htmlElement',
      value:
        '<h3>Invoice</h3>\n<p>DealHub invoice custom fields → the Rillet invoice. Leave Rillet Field empty to skip a field. ' +
        'Values are sent when the invoice is posted: fill them in DealHub before Post.</p>',
    },
    { type: 'configVar', value: 'Invoice Custom Field Map' },
    STANDARD_TEXT,
    { type: 'configVar', value: 'Invoice Standard Field Map' },
  ]);
});

// Invoice standard fields (design 2026-12-18): rows the admin adds below the custom fields, DealHub standard field →
// Rillet invoice metadata; the same rillet form in its "standard" mode, its own config var.
const STANDARD_TEXT = {
  type: 'htmlElement',
  value: '<p>Other DealHub invoice fields, such as the PO number: add a row for each one to send.</p>',
};

test('Invoice Standard Field Map: the rillet v37 metadataMapping form, standard rows, after the invoice custom fields', () => {
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Invoice Standard Field Map');
  const invoice = doc.requiredConfigVars.find((v) => v.key === 'Invoice Custom Field Map');
  const hidden = { orgOnly: true, visibleToCustomerDeployer: false, visibleToOrgDeployer: false };
  assert.deepEqual([cv.dataType, cv.defaultValue, cv.orgOnly], ['jsonForm', '', false]);
  assert.deepEqual(cv.dataSource, { component: { isPublic: false, key: 'rillet', version: 37 }, key: 'metadataMapping' });
  assert.deepEqual(cv.inputs, {
    ...invoice.inputs,
    rows: { meta: hidden, type: 'value', value: 'standard' },
    keyColumn: { meta: hidden, type: 'value', value: 'DealHub Field' },
    listLabel: { meta: hidden, type: 'value', value: 'Invoice Fields' },
    savedRowsConfigVar: { meta: hidden, type: 'value', value: 'Invoice Standard Field Map' },
  });
});

// Account custom fields (design 2026-12-15): DealHub account custom field → Rillet customer metadata. Hidden since
// 2026-12-21 (CPQ attributes, out of Billy's reach): the var stays, on no page.
test('Custom Fields page: no Account section; its var on no page', () => {
  const onPages = doc.configPages.flatMap((page) => page.elements.map((e) => e.value));
  assert.equal(onPages.some((v) => v.includes('Account')), false);
  assert.ok(doc.requiredConfigVars.some((v) => v.key === 'Account Custom Field Map'));
});

test('Account Custom Field Map: the rillet metadataMapping form for CUSTOMER/ACCOUNT', () => {
  const cv = doc.requiredConfigVars.find((v) => v.key === 'Account Custom Field Map');
  const invoice = doc.requiredConfigVars.find((v) => v.key === 'Invoice Custom Field Map');
  const hidden = { orgOnly: true, visibleToCustomerDeployer: false, visibleToOrgDeployer: false };
  assert.deepEqual([cv.dataType, cv.defaultValue, cv.orgOnly], ['jsonForm', '', false]);
  assert.deepEqual(cv.dataSource, { component: { isPublic: false, key: 'rillet', version: 37 }, key: 'metadataMapping' });
  assert.deepEqual(cv.inputs, {
    ...invoice.inputs,
    rilletEntityType: { meta: hidden, type: 'value', value: 'CUSTOMER' },
    dealhubObject: { meta: hidden, type: 'value', value: 'ACCOUNT' },
    savedRowsConfigVar: { meta: hidden, type: 'value', value: 'Account Custom Field Map' },
  });
});

test('Account Sync: maps, writes (errors ignored) and notes account custom fields after the callback, before the return', () => {
  const names = flow('Account Sync').map((s) => s.name);
  assert.deepEqual(names.slice(-5), [
    'Called From Invoice Posted',
    'Map Account Custom Fields',
    'Has Account Custom Fields',
    'Note Account Custom Fields',
    'Return Account Response',
  ]);
  assert.deepEqual(branch('Account Sync', 'Has Account Custom Fields', 'Yes'), ['Update Customer Metadata']);
  assert.deepEqual(branch('Account Sync', 'Has Account Custom Fields', 'Else'), []);
  const has = find('Account Sync', 'Has Account Custom Fields').inputs.conditions.value[0].value;
  assert.deepEqual(has, ['and', ['isTrue', { name: '', type: 'reference', value: 'mapAccountCustomFields.results.hasMetadata' }]]);
  const write = find('Account Sync', 'Update Customer Metadata');
  assert.equal(write.action.key, 'updateCustomerMetadata');
  assert.equal(write.errorConfig?.errorHandlerType, 'ignore');
  assert.deepEqual(write.inputs, {
    connection: { type: 'configVar', value: 'Rillet Connection' },
    customerId: { type: 'reference', value: 'buildAccountResponse.results.customerId' },
    metadata: { type: 'reference', value: 'mapAccountCustomFields.results.metadata' },
  });
});

test('Invoice Posted writes the mapped custom fields after the response, ignoring Rillet errors', () => {
  assert.deepEqual(branch('Invoice Posted', 'Has Custom Fields', 'Yes'), ['Update Invoice Metadata']);
  assert.deepEqual(branch('Invoice Posted', 'Has Custom Fields', 'Else'), []);
  const has = find('Invoice Posted', 'Has Custom Fields').inputs.conditions.value[0].value;
  assert.deepEqual(has, ['and', ['isTrue', { name: '', type: 'reference', value: 'mapCustomFields.results.hasMetadata' }]]);
  const write = find('Invoice Posted', 'Update Invoice Metadata');
  assert.equal(write.action.key, 'updateInvoiceMetadata');
  assert.equal(write.errorConfig?.errorHandlerType, 'ignore');
  assert.deepEqual(write.inputs, {
    connection: { type: 'configVar', value: 'Rillet Connection' },
    invoiceId: { type: 'reference', value: 'buildInvoiceResponse.results.response.id' },
    metadata: { type: 'reference', value: 'mapCustomFields.results.metadata' },
  });
});
