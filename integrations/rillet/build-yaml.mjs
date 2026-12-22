#!/usr/bin/env node
// Builds rillet.yml, the importable YAML of the "Rillet" integration (MVP), from the build sheet (README.md)
// and the tested code steps in steps/. The step files are embedded as written, comments included (maintainer,
// 2026-11-23: DealHub's developers will maintain them), so the YAML never drifts from `npm test`.
//
//   node integrations/rillet/build-yaml.mjs           print the YAML
//   node integrations/rillet/build-yaml.mjs --write   write rillet.yml
//   node integrations/rillet/build-yaml.mjs --check   exit 1 if rillet.yml is stale
//
// Shapes and keys: copied from DealHub DEV exports (examples/dealhub-dev/dev-rillet-export.yml for the public
// component shapes, xero-export.yml for dealhub-billy, the scoped Billy connection and the loop) and from the rillet
// component's published surface (components/rillet/published/dev.json). Public versions: the latest in DEV on 2026-11-18
// (loop: 2026-11-19).

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';

export const OUT_FILE = fileURLToPath(new URL('./rillet.yml', import.meta.url));

const C = {
  webhook: { isPublic: true, key: 'webhook-triggers', version: 9 },
  code: { isPublic: true, key: 'code', version: 11 },
  branch: { isPublic: true, key: 'branch', version: 7 },
  crossFlow: { isPublic: true, key: 'cross-flow', version: 4 },
  stop: { isPublic: true, key: 'stop-execution', version: 5 },
  rillet: { isPublic: false, key: 'rillet', version: 37 },
  billy: { isPublic: false, key: 'dealhub-billy', version: 5 },
  loop: { isPublic: true, key: 'loop', version: 6 },
};

// The org's scoped "Dealhub Billy Connection", as referenced by the Xero integration in the same org (DealHub DEV).
const BILLY_SCOPED_VAR = 'e3513873-8287-4edc-9ce3-11a0d769ee8c';

const value = (v) => ({ type: 'value', value: v });
const ref = (v) => ({ type: 'reference', value: v });
const cv = (v) => ({ type: 'configVar', value: v });
const IGNORE_ERRORS = {
  errorConfig: { delaySeconds: null, errorHandlerType: 'ignore', ignoreFinalError: null, maxAttempts: null, usesExponentialBackoff: null },
};

/** The code without its whole-line comments and repeated blank lines. rillet.yml ships code as written since
 * 2026-11-23; the scratch capture integration still strips. */
export const stripComments = (src) =>
  src
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '');

const step = (component, key, name, inputs, extra = {}) => ({ action: { component, key }, description: '', inputs, name, ...extra });
const code = (name, file) =>
  step(C.code, 'runCode', name, { code: value(readFileSync(new URL(`./steps/${file}`, import.meta.url), 'utf8')) });
const webhookTrigger = (name) =>
  step(C.webhook, 'webhook', name, { body: value(''), contentType: value(''), headers: { type: 'complex', value: [] }, statusCode: value('') }, { isTrigger: true });
// Stop Execution: the flow's response, or an early return. The router reads `error` in its body as FAILURE.
const respond = (name, jsonBody, statusCode = '200') =>
  step(C.stop, 'stopExecution', name, { contentType: value('application/json'), headers: { type: 'complex', value: [] }, jsonBody: ref(jsonBody), statusCode: value(statusCode) });
// "If Condition is Met" with one branch "Yes" (isTrue(ref)) and the Else branch.
const ifTrue = (name, foundRef, yesSteps, elseSteps) => ({
  ...step(C.branch, 'branchOnExpression', name, {
    conditions: {
      type: 'complex',
      value: [{ name: 'Yes', type: 'complex', value: ['and', ['isTrue', { name: '', ...ref(foundRef) }]] }],
    },
  }),
  branches: [{ name: 'Yes', steps: yesSteps }, { name: 'Else', steps: elseSteps }],
});
// "If Condition is Met" with a branch "Yes" when the reference holds a value (`exists`, shape from Xero's export).
const ifExists = (name, valueRef, yesSteps, elseSteps) => ({
  ...step(C.branch, 'branchOnExpression', name, {
    conditions: {
      type: 'complex',
      value: [{ name: 'Yes', type: 'complex', value: ['and', ['exists', { name: '', ...ref(valueRef) }]] }],
    },
  }),
  branches: [{ name: 'Yes', steps: yesSteps }, { name: 'Else', steps: elseSteps }],
});
// "If Condition is Met" with one branch per case ([branch name, value of the ref, steps]) and the Else branch, as
// QuickBooks' "Branch on Expression" (named conditions, `equal`).
const branchOn = (name, valueRef, cases, elseSteps) => ({
  ...step(C.branch, 'branchOnExpression', name, {
    conditions: {
      type: 'complex',
      value: cases.map(([branchName, v]) => ({
        name: branchName,
        type: 'complex',
        value: ['and', ['equal', { name: '', ...ref(valueRef) }, { name: '', ...value(v) }]],
      })),
    },
  }),
  branches: [...cases.map(([branchName, , steps]) => ({ name: branchName, steps })), { name: 'Else', steps: elseSteps }],
});
// "Loop Over Items" (Repeat for Each): runs `steps` once per item; the body reads <loop>.currentItem and .index, and the
// loop's results are its last step's result per iteration (Prismatic docs; to verify in a mocked run).
const loopOver = (name, itemsRef, steps) => ({ ...step(C.loop, 'loopOverItems', name, { items: ref(itemsRef) }), steps });
// The rillet component's "Rillet Webhook" trigger (v11): verifies Rillet's signature before the flow runs.
// Keys as in the scratch integration's export (rillet-webhook-capture-export.yml, 2026-11-23).
const rilletWebhookTrigger = (name) =>
  step(C.rillet, 'rilletWebhook', name, { connection: cv('Rillet Connection') }, { isTrigger: true });
const callback = (name, inputs, extra = {}) =>
  step(C.billy, 'dealhubCallback', name, { connectionInput: cv('Dealhub Billy Connection'), debugInput: value('false'), ...inputs }, extra);
const flow = (name, description, isSynchronous, steps, extra = {}) => ({
  description, endpointSecurityType: 'customer_optional', isAgentFlow: false, isSynchronous, name, steps, ...extra,
});

// Early returns (review 2026-11-18): no customer → 404, invoice already in Rillet → 200, held for approval → 202,
// bad invoice line → 400 (2026-11-19).
// No stop step name may contain "account": the router would label the event an account.
const invoicePosted = flow('Invoice Posted', 'Subskribe Generic Router event: records a posted DealHub invoice in Rillet (revenue recognition only).', false, [
  webhookTrigger('Invoice Posted Trigger'),
  code('Get Invoice Payload', 'get-invoice-payload.cjs'),
  // Custom fields (design 2026-12-11): DealHub invoice custom fields → Rillet metadata, written after the response below.
  code('Map Custom Fields', 'map-custom-fields.cjs'),
  // PRD Story 8: zero-total invoices don't sync (a success, nothing created); negative ones fail. Before any mapping.
  code('Check Total', 'check-total.cjs'),
  ifTrue('Has Total', 'checkTotal.results.hasTotal', [], [respond('Return Not Synced', 'checkTotal.results.response')]),
  code('Get Subsidiary', 'get-subsidiary.cjs'),
  // NetSuite's way (design 2026-12-03): Account Sync finds, creates or updates the customer and calls DealHub back for
  // the account; a failure stops the invoice here (its body carries `error`).
  step(C.crossFlow, 'invokeFlow', 'Sync Account', { data: ref('getInvoicePayload.results.accountSyncRequest'), flowName: value('Account Sync') }),
  ifTrue('Account Synced', 'syncAccount.results.accountSynced', [], [respond('Return Customer Error', 'syncAccount.results.failure')]),
  step(C.rillet, 'findInvoiceByExternalReference', 'Find Invoice', {
    connection: cv('Rillet Connection'),
    externalReferenceId: ref('getInvoicePayload.results.invoiceId'),
    externalReferenceType: value('CUSTOMER_CUSTOM'),
  }),
  // A found invoice (a re-sent event) goes on to the same response and custom fields write as a created one.
  ifTrue('Invoice Exists', 'findInvoice.results.found', [], [
    // Every line checked before any Rillet call (design 2026-12-08): a bad or forged event writes nothing.
    code('Check Lines', 'check-lines.cjs'),
    ifTrue('Lines Valid', 'checkLines.results.valid', [], [respond('Return Line Error', 'checkLines.results.response', '400')]),
    // Product mapping: the products carrying the SKUs in the field; new SKUs added to it; one active product per line.
    step(C.rillet, 'findProductsByFieldValues', 'Find Products', {
      connection: cv('Rillet Connection'),
      fieldName: cv('Rillet SKU Field'),
      values: ref('checkLines.results.skus'),
    }),
    code('Get New SKUs', 'get-new-skus.cjs'),
    ifTrue('Has New SKUs', 'getNewSkus.results.hasNewSkus', [
      step(C.rillet, 'addFieldValues', 'Add Field Values', {
        connection: cv('Rillet Connection'),
        fieldName: cv('Rillet SKU Field'),
        values: ref('getNewSkus.results.newSkus'),
      }),
    ], []),
    code('Resolve Products', 'resolve-products.cjs'),
    ifTrue('Products Resolved', 'resolveProducts.results.resolved', [], [respond('Return Product Error', 'resolveProducts.results.response', '400')]),
    // DealHub's shape (Xero, ns-billy): loop over the lines. No saved state (design 2026-11-19).
    loopOver('Loop Over Items', 'getInvoicePayload.results.invoice.invoiceItems', [code('Build Line', 'build-line.cjs')]),
    code('Build Invoice', 'build-invoice.cjs'),
    step(C.rillet, 'createInvoice', 'Create Invoice', {
      connection: cv('Rillet Connection'),
      idempotencyKey: ref('getInvoicePayload.results.idempotencyKey'), // sent as its UUID v8 (TARGET §4)
      invoice: ref('buildInvoice.results'),
    }),
  ]),
  code('Build Invoice Response', 'build-invoice-response.cjs'),
  ifTrue('Held For Approval', 'buildInvoiceResponse.results.held', [respond('Return Approval Pending', 'buildInvoiceResponse.results.response', '202')], []),
  // A custom field never fails the invoice: Rillet's refusal is ignored here and reported by Note Custom Fields.
  ifTrue('Has Custom Fields', 'mapCustomFields.results.hasMetadata', [
    step(C.rillet, 'updateInvoiceMetadata', 'Update Invoice Metadata', {
      connection: cv('Rillet Connection'),
      invoiceId: ref('buildInvoiceResponse.results.response.id'),
      metadata: ref('mapCustomFields.results.metadata'),
    }, IGNORE_ERRORS),
  ], []),
  code('Note Custom Fields', 'note-custom-fields.cjs'),
  respond('Return Invoice Response', 'noteCustomFields.results.response'),
]);

const createAccount = flow('Create Account Rillet', 'Finds or creates the Rillet customer for a DealHub account. Invoked by Invoice Posted.', true, [
  webhookTrigger('Create Account Rillet Trigger'),
  code('Get Account Input', 'get-account-input.cjs'),
  // PRD Story 2: Rillet errors are ignored here and reported on the account by Build Account Response (FAILURE).
  step(C.rillet, 'findCustomerByExternalReference', 'Find Customer', {
    connection: cv('Rillet Connection'),
    externalReferenceId: ref('getAccountInput.results.accountId'),
    externalReferenceType: cv('External Reference Type'),
  }, IGNORE_ERRORS),
  // A failed search is not "not found": no create then.
  ifExists('Find Failed', 'findCustomer.results.error', [], [
    ifTrue('Customer Exists', 'findCustomer.results.found', [], [
      code('Build Customer', 'build-customer.cjs'),
      step(C.rillet, 'createCustomer', 'Create Customer', {
        connection: cv('Rillet Connection'),
        customer: ref('buildCustomer.results'),
        idempotencyKey: ref('getAccountInput.results.idempotencyKey'), // one customer for concurrent creates
      }, IGNORE_ERRORS),
    ]),
  ]),
  code('Build Account Response', 'build-account-response.cjs'),
  callback('Send Account Callback', {
    customerExternalId: ref('getAccountInput.results.customerExternalId'),
    entity: value('ACCOUNT'),
    entityData: ref('buildAccountResponse.results.callback'),
    entityId: ref('getAccountInput.results.accountId'),
  }, IGNORE_ERRORS),
  code('Check Account Callback', 'check-account-callback.cjs'),
  // 200 with { error }: Invoke Flow throws on a non-2xx answer, and Invoice Posted needs the reason from the body.
  ifTrue('Has Customer', 'buildAccountResponse.results.found', [], [respond('Return Customer Error', 'buildAccountResponse.results.response')]),
  respond('Return Account Response', 'buildAccountResponse.results.response'),
]);

// The router ignores this flow's result, so a failed callback fails the run here: visible, and alertable.
const dealhubCallback = flow('Dealhub Callback', 'Called by the Subskribe Generic Router after every routed flow: reports the result to DealHub.', false, [
  step(C.crossFlow, 'crossFlow', 'Dealhub Callback Trigger', {}, { isTrigger: true }),
  code('Parse Callback', 'parse-callback.cjs'),
  callback('Dealhub Callback', {
    customerExternalId: ref('parseCallback.results.customerExternalId'),
    entity: ref('parseCallback.results.entity'),
    entityData: ref('parseCallback.results.payload'),
    entityId: ref('parseCallback.results.id'),
  }),
  respond('Return Callback Response', 'parseCallback.results.id'),
]);

// Arc 0007 Phase 1 (design 2026-11-23): one Rillet webhook URL per instance. The trigger verifies; Get Event picks the
// work flow, which re-reads everything from an id: payment updates (invoice id), customer updates (customer id, arc 0008).
// Other events are logged and ignored.
const invoke = (name, flowName, data = 'getEvent.results.flowInput') =>
  step(C.crossFlow, 'invokeFlow', name, { data: ref(data), flowName: value(flowName) });
const rilletWebhook = flow('Rillet Webhook', 'Rillet webhook for this instance: verified by the trigger; payment updates go to Update Invoice Payments, customer updates to Rillet Account Sync.', false, [
  rilletWebhookTrigger('Rillet Webhook Trigger'),
  code('Get Event', 'get-event.cjs'),
  branchOn('Route Event', 'getEvent.results.route', [
    ['Payments', 'payments', [invoke('Update Payments', 'Update Invoice Payments')]],
    ['Account', 'account', [invoke('Invoke Rillet Account Sync', 'Rillet Account Sync')]],
  ], []),
]);

// Works from { invoiceId } alone (Rillet Webhook, or a manual resync). No router input yet (R8): an early stop would
// end without { id }, which the router would report as SUCCESS with an empty internalId.
// Sequential (FIFO): two events for one invoice run one after the other, so the second re-reads DealHub. No dedup id
// (an invoice id would drop a second payment's event), no retry (retries block the queue). Keys from the scratch export.
const FIFO = { queueConfig: { singletonExecutions: false, usesFifoQueue: true } };
const updateInvoicePayments = flow('Update Invoice Payments', 'Re-reads one Rillet invoice and its payments, and syncs to DealHub the payments it lacks. Invoked by Rillet Webhook; also callable for a manual resync.', false, [
  webhookTrigger('Update Invoice Payments Trigger'),
  code('Get Input', 'get-payments-input.cjs'),
  ifTrue('Inbound On', 'getInput.results.shouldContinue', [], [respond('Return Switched Off', 'getInput.results')]),
  step(C.rillet, 'getInvoice', 'Get Invoice', { connection: cv('Rillet Connection'), invoiceId: ref('getInput.results.invoiceId') }),
  code('Check Invoice', 'check-invoice.cjs'),
  ifTrue('Is Ours', 'checkInvoice.results.shouldContinue', [], [respond('Return Skipped', 'checkInvoice.results')]),
  step(C.rillet, 'listInvoicePayments', 'List Invoice Payments', { connection: cv('Rillet Connection'), invoiceId: ref('getInput.results.invoiceId') }),
  code('Get DealHub Payments', 'get-dealhub-payments.cjs'),
  ifTrue('DealHub Knows Invoice', 'getDealhubPayments.results.shouldContinue', [], [respond('Return Unknown Invoice', 'getDealhubPayments.results')]),
  code('Get Missing Payments', 'get-missing-payments.cjs'),
  loopOver('Loop Over Items', 'getMissingPayments.results.missingPayments', [code('Sync Payment', 'sync-payment.cjs')]),
  code('Build Response', 'build-payments-response.cjs'),
  respond('Return Payments Response', 'buildResponse.results'),
], FIFO);

// Arc 0008 scaffolding (design 2026-12-01): from { customerId } (Rillet Webhook, or a manual call). DealHub's side is a
// stub until DealHub has endpoints. Sequential (FIFO): two edits of one customer run one after the other.
// Named "Rillet Account Sync" since v22: DealHub's router sends Order Executed to a flow named "Account Sync" (TARGET Q29).
const accountSync = flow('Rillet Account Sync', 'Re-reads one Rillet customer and, when it carries a DealHub account id, syncs its name to that account (stub: logged, not sent). Invoked by Rillet Webhook.', false, [
  webhookTrigger('Rillet Account Sync Trigger'),
  code('Get Input', 'get-customer-input.cjs'),
  step(C.rillet, 'getCustomer', 'Get Customer', { connection: cv('Rillet Connection'), customerId: ref('getInput.results.customerId') }),
  code('Check Customer', 'check-customer.cjs'),
  ifTrue('Is Ours', 'checkCustomer.results.shouldContinue', [], [respond('Return Skipped', 'checkCustomer.results')]),
  code('Sync Account Name', 'sync-account-name.cjs'),
  respond('Return Sync Response', 'syncAccountName.results'),
], FIFO);

// DealHub → Rillet (design 2026-12-03): NetSuite's Account Sync, small. DealHub's router sends account events here by
// name (today Order Executed, a temporary remap) and Invoice Posted calls it for every invoice. Synchronous, always 200:
// Rillet errors are ignored by their steps and answered as FAILURE. Build Customer is Create Account Rillet's.
const findByReference = (name) =>
  step(C.rillet, 'findCustomerByExternalReference', name, {
    connection: cv('Rillet Connection'),
    externalReferenceId: ref('getAccountInput.results.accountId'),
    externalReferenceType: cv('External Reference Type'),
  }, IGNORE_ERRORS);
const dealhubAccountSync = flow('Account Sync', 'DealHub → Rillet: finds the Rillet customer of a DealHub account (by its ERP id, else by reference), then creates it or updates what changed, as NetSuite\'s Account Sync. Called by DealHub\'s router and by Invoice Posted.', true, [
  webhookTrigger('Account Sync Trigger'),
  code('Get Account Input', 'account-sync-input.cjs'),
  { ...code('Build Customer', 'build-customer.cjs'), ...IGNORE_ERRORS },
  ifExists('Has ERP Id', 'getAccountInput.results.erpId', [
    step(C.rillet, 'getCustomer', 'Get Customer', { connection: cv('Rillet Connection'), customerId: ref('getAccountInput.results.erpId') }, IGNORE_ERRORS),
  ], [findByReference('Find Customer')]),
  code('Decide Account Sync', 'decide-account-sync.cjs'),
  branchOn('Sync Action', 'decideAccountSync.results.action', [
    ['Create', 'create', [
      step(C.rillet, 'createCustomer', 'Create Customer', {
        connection: cv('Rillet Connection'),
        customer: ref('buildCustomer.results'),
        idempotencyKey: ref('getAccountInput.results.idempotencyKey'),
      }, IGNORE_ERRORS),
      // Another run may have created it (409): reuse it, as NetSuite's "Duplicate".
      ifExists('Create Failed', 'createCustomer.results.error', [findByReference('Find Customer Again')], []),
    ]],
    ['Update', 'update', [
      step(C.rillet, 'updateCustomerFields', 'Update Customer Fields', {
        connection: cv('Rillet Connection'),
        customerId: ref('decideAccountSync.results.customerId'),
        fields: ref('decideAccountSync.results.fields'),
      }, IGNORE_ERRORS),
    ]],
  ], []),
  code('Build Account Response', 'account-sync-response.cjs'),
  ifTrue('Called From Invoice Posted', 'getAccountInput.results.calledFromInvoicePosted', [
    callback('Send Account Callback', {
      customerExternalId: ref('getAccountInput.results.customerExternalId'),
      entity: value('ACCOUNT'),
      entityData: ref('buildAccountResponse.results.callback'),
      entityId: ref('getAccountInput.results.accountId'),
    }, IGNORE_ERRORS),
    code('Check Account Callback', 'check-account-callback.cjs'),
  ], []),
  // Account custom fields (design 2026-12-15): after the answer is built and sent, so they never change it.
  code('Map Account Custom Fields', 'map-account-custom-fields.cjs'),
  ifTrue('Has Account Custom Fields', 'mapAccountCustomFields.results.hasMetadata', [
    step(C.rillet, 'updateCustomerMetadata', 'Update Customer Metadata', {
      connection: cv('Rillet Connection'),
      customerId: ref('buildAccountResponse.results.customerId'),
      metadata: ref('mapAccountCustomFields.results.metadata'),
    }, IGNORE_ERRORS),
  ], []),
  code('Note Account Custom Fields', 'note-account-custom-fields.cjs'),
  respond('Return Account Response', 'buildAccountResponse.results.response'),
]);

// On demand (design 2026-12-07, phase 1; a schedule comes later): Update Invoice Payments for every Rillet invoice whose
// payments changed after `since` (default 3 days ago), or for the given invoices. Catches up what the webhook missed.
const paymentsSync = flow('Rillet Payments Sync', 'Rillet → DealHub catch-up: runs Update Invoice Payments for every Rillet invoice whose payments changed after { since } (default the last 3 days), or for { invoiceIds }.', false, [
  webhookTrigger('Rillet Payments Sync Trigger'),
  code('Get Input', 'payments-sync-input.cjs'),
  ifTrue('Needs Listing', 'getInput.results.list', [
    step(C.rillet, 'listPaymentsUpdatedSince', 'List Payments', { connection: cv('Rillet Connection'), since: ref('getInput.results.since') }),
  ], []),
  code('Get Invoices', 'payments-sync-invoices.cjs'),
  loopOver('Loop Over Invoices', 'getInvoices.results.items', [invoke('Sync Invoice', 'Update Invoice Payments', 'loopOverInvoices.currentItem')]),
  respond('Return Dispatched', 'getInvoices.results'),
]);

// DealHub → Rillet payments (design 2026-12-08): one payment application on one synced invoice. Every check runs before
// any write; a refusal answers 200 { error } (the router reads `error`). No queue: whether the router copes with a queued
// flow is unverified; the Idempotency Key covers two deliveries of one payment. Same name as the v32 placeholder: same URL.
const paymentSync = flow('Payment Sync', 'DealHub → Rillet: records a DealHub payment on its Rillet invoice (Payment Sync = Outbound).', false, [
  webhookTrigger('Payment Sync Trigger'),
  code('Get Payment Input', 'payment-sync-input.cjs'),
  ifTrue('Input Valid', 'getPaymentInput.results.valid', [], [respond('Return Input Error', 'getPaymentInput.results.response')]),
  step(C.rillet, 'getInvoice', 'Get Invoice', { connection: cv('Rillet Connection'), invoiceId: ref('getPaymentInput.results.invoiceId') }),
  // "List Banks", not "…Accounts": the router labels an event "account" when the last-ended step's name contains it.
  step(C.rillet, 'listBankAccounts', 'List Banks', { connection: cv('Rillet Connection') }),
  step(C.rillet, 'listInvoicePayments', 'List Invoice Payments', { connection: cv('Rillet Connection'), invoiceId: ref('getPaymentInput.results.invoiceId') }),
  code('Check Payment', 'check-payment.cjs'),
  ifTrue('Payment OK', 'checkPayment.results.ok', [], [respond('Return Payment Error', 'checkPayment.results.response')]),
  ifTrue('Already Recorded', 'checkPayment.results.alreadyRecorded', [], [
    step(C.rillet, 'createInvoicePayment', 'Create Invoice Payment', {
      connection: cv('Rillet Connection'),
      ...Object.fromEntries(['invoiceId', 'amount', 'currency', 'date', 'accountCode', 'idempotencyKey']
        .map((k) => [k, ref(`checkPayment.results.create.${k}`)])),
    }),
  ]),
  code('Build Payment Response', 'payment-sync-response.cjs'),
  respond('Return Payment Response', 'buildPaymentResponse.results.response'),
]);

// DealHub → Rillet credit memos (design 2026-12-09, Campfire's flow #9). Every check on the event runs before any Rillet
// write; a memo already in Rillet (re-sent event) is answered, else Invoice Posted's product mapping, then the memo,
// keyed (Rillet honours the key here and refuses a duplicate number). No queue. Refusals answer 200 { error }.
const creditMemoSync = flow('Credit Memo Sync', 'DealHub → Rillet: creates a posted DealHub credit memo in Rillet (unapplied), once.', false, [
  webhookTrigger('Credit Memo Sync Trigger'),
  code('Get Credit Memo Payload', 'credit-memo-payload.cjs'),
  ifTrue('Payload Valid', 'getCreditMemoPayload.results.valid', [], [respond('Return Input Error', 'getCreditMemoPayload.results.response')]),
  code('Check Lines', 'credit-memo-lines.cjs'),
  ifTrue('Lines Valid', 'checkLines.results.valid', [], [respond('Return Line Error', 'checkLines.results.response')]),
  code('Get Subsidiary', 'get-subsidiary.cjs'),
  step(C.crossFlow, 'invokeFlow', 'Sync Account', { data: ref('getCreditMemoPayload.results.accountSyncRequest'), flowName: value('Account Sync') }),
  ifTrue('Account Synced', 'syncAccount.results.accountSynced', [], [respond('Return Customer Error', 'syncAccount.results.failure')]),
  step(C.rillet, 'findCreditMemoByExternalReference', 'Find Credit Memo', {
    connection: cv('Rillet Connection'),
    customerId: ref('syncAccount.results.id'),
    externalReferenceId: ref('getCreditMemoPayload.results.number'),
    externalReferenceType: cv('External Reference Type'), // Rillet refuses CUSTOMER_CUSTOM on memos (probe, 2026-12-09)
  }),
  ifTrue('Credit Memo Exists', 'findCreditMemo.results.found', [], [
    step(C.rillet, 'findProductsByFieldValues', 'Find Products', {
      connection: cv('Rillet Connection'),
      fieldName: cv('Rillet SKU Field'),
      values: ref('checkLines.results.skus'),
    }),
    code('Get New SKUs', 'get-new-skus.cjs'),
    ifTrue('Has New SKUs', 'getNewSkus.results.hasNewSkus', [
      step(C.rillet, 'addFieldValues', 'Add Field Values', {
        connection: cv('Rillet Connection'),
        fieldName: cv('Rillet SKU Field'),
        values: ref('getNewSkus.results.newSkus'),
      }),
    ], []),
    code('Resolve Products', 'resolve-products.cjs'),
    ifTrue('Products Resolved', 'resolveProducts.results.resolved', [], [respond('Return Product Error', 'resolveProducts.results.response')]),
    code('Build Credit Memo', 'build-credit-memo.cjs'),
    step(C.rillet, 'createCreditMemo', 'Create Credit Memo', {
      connection: cv('Rillet Connection'),
      creditMemo: ref('buildCreditMemo.results'),
      idempotencyKey: ref('getCreditMemoPayload.results.idempotencyKey'),
    }),
  ]),
  code('Build Credit Memo Response', 'credit-memo-response.cjs'),
  respond('Return Credit Memo Response', 'buildCreditMemoResponse.results.response'),
]);

// Campfire's flow #10 on Rillet's full-set endpoint (design 2026-12-09): checks before any write, then the memo's whole
// application set. Sequential (FIFO): two applications of one memo at once would each post their set, and the second
// would remove the first. The router reads results after 100 s, so a long queue can give DealHub a wrong callback.
const creditMemoApplicationSync = flow('Credit Memo Application Sync', 'DealHub → Rillet: applies a synced credit memo to a synced invoice, once (one run at a time).', false, [
  webhookTrigger('Credit Memo Application Sync Trigger'),
  code('Get Application Input', 'application-input.cjs'),
  ifTrue('Input Valid', 'getApplicationInput.results.valid', [], [respond('Return Input Error', 'getApplicationInput.results.response')]),
  step(C.rillet, 'getCreditMemo', 'Get Credit Memo', { connection: cv('Rillet Connection'), creditMemoId: ref('getApplicationInput.results.creditMemoId') }),
  step(C.rillet, 'getInvoice', 'Get Invoice', { connection: cv('Rillet Connection'), invoiceId: ref('getApplicationInput.results.invoiceId') }),
  code('Check Application', 'check-application.cjs'),
  ifTrue('Application OK', 'checkApplication.results.ok', [], [respond('Return Application Error', 'checkApplication.results.response')]),
  ifTrue('Already Applied', 'checkApplication.results.alreadyApplied', [], [
    step(C.rillet, 'reconcileCreditMemoApplications', 'Apply Credit Memo', {
      connection: cv('Rillet Connection'),
      creditMemoId: ref('checkApplication.results.creditMemoId'),
      applications: ref('checkApplication.results.applications'),
    }),
  ]),
  code('Build Application Response', 'application-response.cjs'),
  respond('Return Application Response', 'buildApplicationResponse.results.response'),
], FIFO);

// A wizard table (jsonForm) whose form a code step builds when the wizard shows the page (shape as Subskribe's "Subsidiary
// Field Mapping"). Its inputs are org-only and hidden; `contextValue` from a config var as NetSuite's "Address Mapping".
const HIDDEN = { orgOnly: true, visibleToCustomerDeployer: false, visibleToOrgDeployer: false };
// The rillet component's Subsidiary Mapping form (v23, design 2026-12-08): Rillet subsidiary and bank account dropdowns;
// the DealHub entity typed (its dropdown needs DealHub API access: TODO); the DealHub bank account as an extra column.
const DEALHUB_BANK_COLUMN = {
  title: 'DealHub Bank Account',
  description: "BANK-…: the DealHub bank account for payments on this subsidiary's invoices. Empty: none is sent.",
};
const rilletForm = (key) => ({
  dataSource: { component: C.rillet, key: 'subsidiaryMapping' },
  dataType: 'jsonForm',
  defaultValue: '',
  inputs: {
    connection: { meta: HIDDEN, ...cv('Rillet Connection') },
    contextValue: { meta: HIDDEN, ...value('') },
    keyColumn: { meta: HIDDEN, ...value('DealHub Entity') },
    keyDescription: { meta: HIDDEN, ...value('The DealHub entity id (ENT-…) or display id (ENT-1).') }, // Prismatic fills it anyway
    extraColumns: { meta: HIDDEN, ...value(JSON.stringify([DEALHUB_BANK_COLUMN])) },
    headerColumn: { meta: HIDDEN, ...value('Rillet Subsidiary') }, // v25 accordion: panels named by subsidiary
    listLabel: { meta: HIDDEN, ...value('Subsidiaries') }, // v37: the add button reads "Add to Subsidiaries"
  },
  key,
  orgOnly: false,
});

const connectionInput = (v) => ({ meta: { orgOnly: false, visibleToCustomerDeployer: true, visibleToOrgDeployer: true }, ...value(v) });

const requiredConfigVars = [
  {
    connection: { component: C.rillet, key: 'rilletApiKey' },
    dataType: 'connection',
    inputs: { apiKey: connectionInput(''), environment: connectionInput('sandbox'), webhookToken: connectionInput('') },
    key: 'Rillet Connection',
    meta: { visibleToCustomerDeployer: true, visibleToOrgDeployer: true },
    onPremiseConnectionConfig: 'disallowed',
    orgOnly: false,
  },
  // Product mapping (design 2026-12-08): replaces the fixed "Rillet Product Id".
  {
    dataType: 'string',
    defaultValue: 'DealHub SKU',
    description: 'Name of the Rillet product custom field that holds the DealHub SKU. Create it in Rillet, visible on Product; new SKUs are added to it as values.',
    key: 'Rillet SKU Field',
    orgOnly: false,
  },
  {
    dataType: 'string',
    defaultValue: 'dealhub',
    description: "Slug of the Rillet external reference type that stores the DealHub account id on customers. Must exist in the customer's Rillet org.",
    key: 'External Reference Type',
    meta: { visibleToCustomerDeployer: false, visibleToOrgDeployer: true },
    orgOnly: true,
  },
  // The instance's one payment direction (design 2026-12-08): None until someone sets it on purpose. "As DealHub" comes
  // back once DealHub lets Prismatic read the tenant's direction.
  {
    dataType: 'picklist',
    defaultValue: 'None',
    description: 'The one payment direction this instance runs. None (default): no payment syncs until someone sets it on purpose. A tenant runs one direction.',
    key: 'Payment Sync',
    meta: { visibleToCustomerDeployer: false, visibleToOrgDeployer: true },
    orgOnly: true,
    pickList: ['None', 'Outbound (DealHub -> Rillet)', 'Inbound (Rillet -> DealHub)'],
  },
  {
    dataType: 'connection',
    key: 'Dealhub Billy Connection',
    meta: { visibleToCustomerDeployer: false, visibleToOrgDeployer: false },
    useScopedConfigVar: BILLY_SCOPED_VAR,
  },
  // PRD Story 1: DealHub entity → Rillet subsidiary, filled by the admin, no default (design 2026-12-02).
  rilletForm('Entity Subsidiary Mapping'),
  // Custom fields (design 2026-12-11): DealHub invoice custom field → Rillet invoice metadata, both from dropdowns; the
  // DealHub list comes from the Billy connection (the form reads it from the instance's config vars). Optional.
  // Not "Invoice Custom Fields": v36's stored array blocks the wizard against v29's object schema (2026-12-14).
  metadataForm('Invoice Custom Field Map', 'INVOICE', 'INVOICE'),
  // Standard fields (design 2026-12-18): rows the admin adds, DealHub invoice standard field → Rillet invoice metadata,
  // with Notes the sync never reads. Its own var: the custom map's saved shape stays untouched. Optional.
  metadataForm('Invoice Standard Field Map', 'INVOICE', 'INVOICE', { rows: 'standard', keyColumn: 'DealHub Field', listLabel: 'Invoice Fields' }),
  // Account custom fields (design 2026-12-15): DealHub account custom field → Rillet customer metadata. Optional.
  // On no page since 2026-12-21 (maintainer): the instance keeps its value; an empty map writes nothing.
  metadataForm('Account Custom Field Map', 'CUSTOMER', 'ACCOUNT'),
];

// A Custom Fields page form: the rillet component's Metadata Field Mapping for one Rillet record and DealHub object;
// rows 'custom' (one fixed row per custom field) or 'standard' (rows the admin adds, rillet v34+).
function metadataForm(key, rilletEntityType, dealhubObject, { rows = 'custom', keyColumn = 'DealHub Custom Field', listLabel } = {}) {
  return {
    dataSource: { component: C.rillet, key: 'metadataMapping' },
    dataType: 'jsonForm',
    defaultValue: '',
    inputs: {
      connection: { meta: HIDDEN, ...cv('Rillet Connection') },
      contextValue: { meta: HIDDEN, ...value('') },
      rilletEntityType: { meta: HIDDEN, ...value(rilletEntityType) },
      dealhubObject: { meta: HIDDEN, ...value(dealhubObject) },
      dealhubConnection: { meta: HIDDEN, ...value('Dealhub Billy Connection') },
      // v28: wired like the spike's page; context.configVars alone didn't carry the scoped connection (designer, 2026-12-11).
      dealhubBillyConnection: { meta: HIDDEN, ...cv('Dealhub Billy Connection') },
      keyColumn: { meta: HIDDEN, ...value(keyColumn) },
      savedRowsConfigVar: { meta: HIDDEN, ...value(key) },
      rows: { meta: HIDDEN, ...value(rows) },
      // v37: names the add button ("Add to <label>") and heads the rows; standard rows only (custom rows have no button).
      ...(listLabel ? { listLabel: { meta: HIDDEN, ...value(listLabel) } } : {}),
    },
    key,
    orgOnly: false,
  };
}

export function integration() {
  return {
    category: 'Accounting & Finance',
    // The designer's test configuration, as Prismatic's export carries it since 2026-12-09 (kept on import: maintainer).
    configuration: { instance: { version: '1c831fe6-3b7a-4951-b445-9466c2225076' } },
    configPages: [
      {
        elements: ['Rillet Connection', 'Rillet SKU Field', 'External Reference Type', 'Payment Sync'].map((v) => ({ type: 'configVar', value: v })),
        name: 'Configuration',
        tagline: '',
        userLevelConfigured: false,
      },
      // After the connection's page: the form's code reads Rillet's subsidiaries with the connection entered there.
      {
        elements: [{ type: 'configVar', value: 'Entity Subsidiary Mapping' }],
        name: 'Subsidiaries',
        tagline: '',
        userLevelConfigured: false,
      },
      {
        // Campfire's page format: the text as HTML elements (regular weight), the form without text (rillet v30).
        elements: [
          { type: 'htmlElement', value: '<h2>Custom Fields</h2>' },
          { type: 'htmlElement', value: '<p>Sync your DealHub custom fields to Rillet metadata fields.</p>' },
          {
            type: 'htmlElement',
            value:
              '<h3>Invoice</h3>\n<p>DealHub invoice custom fields → the Rillet invoice. Leave Rillet Field empty to skip a field. ' +
              'Values are sent when the invoice is posted: fill them in DealHub before Post.</p>',
          },
          { type: 'configVar', value: 'Invoice Custom Field Map' },
          { type: 'htmlElement', value: '<p>Other DealHub invoice fields, such as the PO number: add a row for each one to send.</p>' },
          { type: 'configVar', value: 'Invoice Standard Field Map' },
          // No Account section since 2026-12-21: DealHub's account fields are CPQ attributes, out of Billy's reach.
        ],
        name: 'Custom Fields',
        tagline: '',
        userLevelConfigured: false,
      },
    ],
    defaultInstanceProfile: 'Default Instance Profile',
    definitionVersion: 7,
    // Marketplace text (maintainer, 2026-12-21).
    description:
      'Connect DealHub Billing with Rillet to get your billing and accounting in sync.\n' +
      'Posted invoices and accounts flow straight into Rillet.\n' +
      'Payments and credit memos sync, posted to the right accounts.\n' +
      'No manual re-keying, and a clear view of everything paid.',
    documentation: '',
    endpointType: 'flow_specific',
    flows: [invoicePosted, createAccount, dealhubCallback, rilletWebhook, updateInvoicePayments, accountSync, dealhubAccountSync, paymentsSync, paymentSync, creditMemoSync, creditMemoApplicationSync],
    labels: ['revhub'], // DealHub's label on its integrations (Xero has it too)
    name: 'Rillet',
    requiredConfigVars,
  };
}

const HEADER = '# Generated by integrations/rillet/build-yaml.mjs from README.md (build sheet) and steps/*.cjs. Do not edit: regenerate.\n';

// YAML 1.1 output: Prismatic parses 1.1, so strings like Yes/No/On/Off must be quoted (1.2 leaves them bare).
export const render = () => HEADER + stringify(integration(), { version: '1.1', sortMapEntries: true, lineWidth: 0 });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (arg === '--help') {
    process.stdout.write('usage: build-yaml.mjs [--write | --check]\n');
  } else if (arg === '--write') {
    writeFileSync(OUT_FILE, render());
    process.stdout.write(`wrote ${OUT_FILE}\n`);
  } else if (arg === '--check') {
    let current = '';
    try { current = readFileSync(OUT_FILE, 'utf8'); } catch {}
    if (current !== render()) {
      process.stderr.write('rillet.yml is stale: run build-yaml.mjs --write\n');
      process.exit(1);
    }
  } else if (arg) {
    process.stderr.write(`unknown argument ${arg}\nusage: build-yaml.mjs [--write | --check]\n`);
    process.exit(2);
  } else {
    process.stdout.write(render());
  }
}
