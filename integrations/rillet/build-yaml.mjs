#!/usr/bin/env node
// Builds rillet.yml, the importable YAML of the "Rillet" integration (MVP), from the build sheet (README.md)
// and the tested code steps in steps/. The step files are embedded unchanged, so the YAML never drifts from `npm test`.
//
//   node integrations/rillet/build-yaml.mjs           print the YAML
//   node integrations/rillet/build-yaml.mjs --write   write rillet.yml
//   node integrations/rillet/build-yaml.mjs --check   exit 1 if rillet.yml is stale
//
// Shapes and keys: copied from DealHub DEV exports (examples/dealhub-dev/dev-rillet-export.yml for the public
// component versions, xero-export.yml for dealhub-billy and the scoped Billy connection) and from the rillet
// component's published surface (components/rillet/published/dev.json). Versions checked live in DEV on 2026-11-17.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';

export const OUT_FILE = fileURLToPath(new URL('./rillet.yml', import.meta.url));

const C = {
  webhook: { isPublic: true, key: 'webhook-triggers', version: 8 },
  code: { isPublic: true, key: 'code', version: 10 },
  branch: { isPublic: true, key: 'branch', version: 7 },
  crossFlow: { isPublic: true, key: 'cross-flow', version: 3 },
  stop: { isPublic: true, key: 'stop-execution', version: 5 },
  rillet: { isPublic: false, key: 'rillet', version: 5 },
  billy: { isPublic: false, key: 'dealhub-billy', version: 5 },
};

// The org's scoped "Dealhub Billy Connection", as referenced by the Xero integration in the same org (DealHub DEV).
const BILLY_SCOPED_VAR = 'e3513873-8287-4edc-9ce3-11a0d769ee8c';

const value = (v) => ({ type: 'value', value: v });
const ref = (v) => ({ type: 'reference', value: v });
const cv = (v) => ({ type: 'configVar', value: v });
const IGNORE_ERRORS = {
  errorConfig: { delaySeconds: null, errorHandlerType: 'ignore', ignoreFinalError: null, maxAttempts: null, usesExponentialBackoff: null },
};

const step = (component, key, name, inputs, extra = {}) => ({ action: { component, key }, description: '', inputs, name, ...extra });
const code = (name, file) =>
  step(C.code, 'runCode', name, { code: value(readFileSync(new URL(`./steps/${file}`, import.meta.url), 'utf8')) });
const webhookTrigger = (name) =>
  step(C.webhook, 'webhook', name, { body: value(''), contentType: value(''), headers: { type: 'complex', value: [] }, statusCode: value('') }, { isTrigger: true });
const respond = (name, jsonBody) =>
  step(C.stop, 'stopExecution', name, { contentType: value('application/json'), headers: { type: 'complex', value: [] }, jsonBody: ref(jsonBody), statusCode: value('200') });
// "If Condition is Met" with one branch "Yes" (isTrue(found)) and the Else branch.
const ifFound = (name, foundRef, yesSteps, elseSteps) => ({
  ...step(C.branch, 'branchOnExpression', name, {
    conditions: {
      type: 'complex',
      value: [{ name: 'Yes', type: 'complex', value: ['and', ['isTrue', { name: '', ...ref(foundRef) }]] }],
    },
  }),
  branches: [{ name: 'Yes', steps: yesSteps }, { name: 'Else', steps: elseSteps }],
});
const callback = (name, inputs) =>
  step(C.billy, 'dealhubCallback', name, { connectionInput: cv('Dealhub Billy Connection'), debugInput: value('false'), ...inputs }, IGNORE_ERRORS);
const flow = (name, description, isSynchronous, steps) => ({
  description, endpointSecurityType: 'customer_optional', isAgentFlow: false, isSynchronous, name, steps,
});

const invoicePosted = flow('Invoice Posted', 'Subskribe Generic Router event: records a posted DealHub invoice in Rillet (revenue recognition only).', false, [
  webhookTrigger('Invoice Posted Trigger'),
  code('Get Invoice Payload', 'get-invoice-payload.cjs'),
  step(C.crossFlow, 'invokeFlow', 'Sync Account', { data: ref('getInvoicePayload.results.accountFlowInput'), flowName: value('Create Account Rillet') }),
  step(C.rillet, 'findInvoiceByExternalReference', 'Find Invoice', {
    connection: cv('Rillet Connection'),
    externalReferenceId: ref('getInvoicePayload.results.invoiceId'),
    externalReferenceType: value('CUSTOMER_CUSTOM'),
  }),
  ifFound('Invoice Exists', 'findInvoice.results.found', [], [
    code('Build Invoice', 'build-invoice.cjs'),
    step(C.rillet, 'createInvoice', 'Create Invoice', {
      connection: cv('Rillet Connection'),
      idempotencyKey: ref('getInvoicePayload.results.idempotencyKey'), // UUID from the invoice id: no second proposal for a held invoice (TARGET §4)
      invoice: ref('buildInvoice.results'),
    }),
  ]),
  code('Build Invoice Response', 'build-invoice-response.cjs'),
  respond('Return Invoice Response', 'buildInvoiceResponse.results'),
]);

const createAccount = flow('Create Account Rillet', 'Finds or creates the Rillet customer for a DealHub account. Invoked by Invoice Posted.', true, [
  webhookTrigger('Create Account Rillet Trigger'),
  code('Get Account Input', 'get-account-input.cjs'),
  step(C.rillet, 'findCustomerByExternalReference', 'Find Customer', {
    connection: cv('Rillet Connection'),
    externalReferenceId: ref('getAccountInput.results.accountId'),
    externalReferenceType: cv('External Reference Type'),
  }),
  ifFound('Customer Exists', 'findCustomer.results.found', [], [
    code('Build Customer', 'build-customer.cjs'),
    step(C.rillet, 'createCustomer', 'Create Customer', { connection: cv('Rillet Connection'), customer: ref('buildCustomer.results') }),
  ]),
  code('Build Account Response', 'build-account-response.cjs'),
  callback('Send Account Callback', {
    customerExternalId: ref('getAccountInput.results.customerExternalId'),
    entity: value('ACCOUNT'),
    entityData: ref('buildAccountResponse.results.callback'),
    entityId: ref('getAccountInput.results.accountId'),
  }),
  respond('Return Account Response', 'buildAccountResponse.results.response'),
]);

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

const connectionInput = (v) => ({ meta: { orgOnly: false, visibleToCustomerDeployer: true, visibleToOrgDeployer: true }, ...value(v) });

const requiredConfigVars = [
  {
    connection: { component: C.rillet, key: 'rilletApiKey' },
    dataType: 'connection',
    inputs: { apiKey: connectionInput(''), environment: connectionInput('sandbox') },
    key: 'Rillet Connection',
    meta: { visibleToCustomerDeployer: true, visibleToOrgDeployer: true },
    onPremiseConnectionConfig: 'disallowed',
    orgOnly: false,
  },
  {
    dataType: 'string',
    defaultValue: '',
    description: 'Rillet subsidiary id (UUID). Every invoice is recorded in this subsidiary.',
    key: 'Rillet Subsidiary Id',
    orgOnly: false,
  },
  {
    dataType: 'string',
    defaultValue: '',
    description: 'Rillet product id (UUID). Every invoice line uses this product.',
    key: 'Rillet Product Id',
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
  {
    dataType: 'connection',
    key: 'Dealhub Billy Connection',
    meta: { visibleToCustomerDeployer: false, visibleToOrgDeployer: false },
    useScopedConfigVar: BILLY_SCOPED_VAR,
  },
];

export function integration() {
  return {
    category: 'Accounting & Finance',
    configPages: [
      {
        elements: ['Rillet Connection', 'Rillet Subsidiary Id', 'Rillet Product Id', 'External Reference Type'].map((v) => ({ type: 'configVar', value: v })),
        name: 'Configuration',
        tagline: '',
        userLevelConfigured: false,
      },
    ],
    defaultInstanceProfile: 'Default Instance Profile',
    definitionVersion: 7,
    description: 'DealHub (Subskribe) → Rillet: posted invoices and their customers. MVP: happy paths, fixed mapping.',
    documentation: '',
    endpointType: 'flow_specific',
    flows: [invoicePosted, createAccount, dealhubCallback],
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
