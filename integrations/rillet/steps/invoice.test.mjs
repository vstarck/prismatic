import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_VARS, fixture, loadStep, run, runLoop } from './_harness.mjs';

const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const buildInvoice = loadStep('build-invoice.cjs');
const validateLine = loadStep('validate-line.cjs');
const buildLine = loadStep('build-line.cjs');
const getCustomerId = loadStep('get-customer-id.cjs');
const buildInvoiceResponse = loadStep('build-invoice-response.cjs');
const getSubsidiary = loadStep('get-subsidiary.cjs');
const checkTotal = loadStep('check-total.cjs');

const trigger = (data) => ({ invoicePostedTrigger: { results: { body: { data } } } });
const payload = async (change = (b) => b) =>
  run(getInvoicePayload, trigger(change(fixture('invoice-posted'))));

test('getInvoicePayload builds the account flow input', async () => {
  const p = await payload();
  assert.equal(p.invoiceId, 'INV-ID-0001');
  assert.equal(p.accountId, 'ACCT-0001');
  assert.equal(p.customerExternalId, 'TENANT-0001');
  assert.equal(p.invoice.invoiceNumber, 'INV-1001');
  assert.equal(p.charges['CHRG-1'], 'Enterprise Plan');
  assert.deepEqual(p.accountFlowInput, {
    id: 'ACCT-0001',
    encodedId: 'ACCT-0001',
    account: { id: 'ACCT-0001', name: 'Acme Test Inc.' },
    billingContact: {
      email: 'billing@example.com',
      address: { streetAddressLine1: '100 Test Avenue', city: 'Testville', state: 'CA', zipcode: '90000', country: 'US' },
    },
    customerExternalId: 'TENANT-0001',
  });
});

// Personal data only where it is used (maintainer, 2026-12-02): the later steps read these invoice fields alone.
test('getInvoicePayload keeps only the invoice fields the flow reads', async () => {
  const p = await payload();
  assert.deepEqual(Object.keys(p.invoice), ['invoiceNumber', 'invoiceDate', 'dueDate', 'currency', 'total', 'invoiceItems']);
});

test('getInvoicePayload passes no billing contact on when the invoice has none', async () => {
  const p = await payload((b) => {
    delete b.dataPayload.invoice.billingContact;
    return b;
  });
  assert.equal(p.accountFlowInput.billingContact, null);
});

// A self-describing key: Create Invoice (rillet v7) sends it as its UUID v8 (SHA-256), no magic namespace.
test('getInvoicePayload names the idempotency key after the DealHub invoice', async () => {
  assert.equal((await payload()).idempotencyKey, 'dealhub:invoice:INV-ID-0001');
});

test('getInvoicePayload fails without an invoice', async () => {
  await assert.rejects(
    payload((b) => {
      delete b.dataPayload.invoice;
      return b;
    }),
    /^Error: MAPPING_INCOMPLETE:/,
  );
});

// Invoice Posted's line loop, as in rillet.yml: per line Validate Line (a valid line must never stop), then Build Line;
// then Build Invoice with the loop's results. `p` = a Get Invoice Payload result (default: the fixture after `change`).
const buildViaLoop = async ({ p, change, customerId = 'CUS-1', configVars = CONFIG_VARS } = {}) => {
  const results = p ?? (await payload(change));
  const items = await runLoop(results.invoice.invoiceItems, async (loopOverItems) => {
    const stepResults = { getInvoicePayload: { results }, loopOverItems };
    assert.deepEqual(await run(validateLine, stepResults, configVars), { valid: true }, `line ${loopOverItems.index + 1}`);
    return run(buildLine, stepResults, configVars);
  });
  return run(buildInvoice, {
    getInvoicePayload: { results },
    getSubsidiary: { results: { subsidiaryId: 'SUB-1' } },
    getCustomerId: { results: { found: true, customerId } },
    loopOverItems: { results: items },
  }, configVars);
};

test('buildInvoice maps the fixture', async () => {
  const body = await buildViaLoop();
  assert.equal(body.scope, 'REVENUE_RECOGNITION_ONLY');
  assert.equal(body.customer_id, 'CUS-1');
  assert.equal(body.subsidiary_id, 'SUB-1');
  assert.equal(body.invoice_number, 'INV-1001');
  assert.equal(body.invoice_date, '2026-11-06');
  assert.equal(body.due_date, '2026-12-06');
  assert.deepEqual(body.external_references, [{ type: 'CUSTOMER_CUSTOM', id: 'INV-ID-0001' }]);
  assert.equal('tax_amount' in body, false);
  assert.equal(body.items.length, 2);
  assert.deepEqual(body.items[0], {
    product_id: 'PROD-1',
    description: 'Enterprise Plan',
    quantity: 1,
    total_amount: { amount: '1200.00', currency: 'USD' },
    tax_amount: { amount: '103.95', currency: 'USD' },
    revenue: { period: { start: '2026-11-06', end: '2027-11-05' } },
    external_references: [{ type: 'CUSTOMER_CUSTOM', id: 'LINE-1' }],
  });
  assert.equal(body.items[1].description, 'Line 2');
  assert.equal(body.items[1].total_amount.amount, '0.30');
  assert.equal(body.items[1].tax_amount.amount, '0.00');
  assert.equal('revenue' in body.items[1], false);
});

// Subskribe dates are tenant-local midnights: 08:00 UTC in US winter, 07:00 in US summer (the fixture's period end),
// 22:00 UTC the day before for UTC+2.
test('buildInvoice keeps tenant-local dates east of UTC', async () => {
  const localMidnight = (y, m, d, offsetHours) => Date.UTC(y, m - 1, d) / 1000 - offsetHours * 3600;
  const body = await buildViaLoop({
    change: (b) => {
      const inv = b.dataPayload.invoice;
      inv.invoiceDate = localMidnight(2026, 12, 1, 2);
      inv.dueDate = localMidnight(2026, 12, 31, 2);
      inv.invoiceItems[0].periodStartDate = localMidnight(2026, 12, 1, 2);
      inv.invoiceItems[0].periodEndDate = localMidnight(2027, 12, 1, 2);
      return b;
    },
  });
  assert.equal(body.invoice_date, '2026-12-01');
  assert.equal(body.due_date, '2026-12-31');
  assert.deepEqual(body.items[0].revenue, { period: { start: '2026-12-01', end: '2027-11-30' } });
});

test('buildInvoice keeps a period that starts and ends on the same day', async () => {
  const body = await buildViaLoop({
    change: (b) => {
      const line = b.dataPayload.invoice.invoiceItems[0];
      line.periodEndDate = line.periodStartDate;
      return b;
    },
  });
  assert.deepEqual(body.items[0].revenue, { period: { start: '2026-11-06', end: '2026-11-06' } });
});

test('buildInvoice rounds per currency', async () => {
  const body = await buildViaLoop({
    change: (b) => {
      b.dataPayload.invoice.currency = 'JPY';
      b.dataPayload.invoice.invoiceItems[0].amount = 1234.6;
      b.dataPayload.invoice.invoiceItems[1].amount = 0.1 + 0.2;
      return b;
    },
  });
  assert.deepEqual(body.items[0].total_amount, { amount: '1235', currency: 'JPY' });
  assert.equal(body.items[1].total_amount.amount, '0');
});

test('buildInvoice rounds float noise in USD', async () => {
  const body = await buildViaLoop({
    change: (b) => {
      b.dataPayload.invoice.invoiceItems[1].amount = 0.1 + 0.2;
      return b;
    },
  });
  assert.equal(body.items[1].total_amount.amount, '0.30');
});

const customerFrom = async (findCustomer, syncAccount) =>
  run(getCustomerId, {
    getInvoicePayload: { results: await payload() },
    findCustomer: { results: findCustomer },
    ...(syncAccount === undefined ? {} : { syncAccount: { results: syncAccount } }),
  });

// PRD Story 2: "With no ERP id, the flow searches by the identifier. Found: the flow writes the Rillet ids to the
// account" (NetSuite's "Account Needs Update?"): the ACCOUNT callback DealHub never got for this customer.
test('getCustomerId uses the customer found by reference, and asks for the ACCOUNT callback', async () => {
  const result = await customerFrom({ found: true, customer: { id: 'CUS-1' } });
  assert.deepEqual(result, {
    found: true,
    customerId: 'CUS-1',
    sendAccountCallback: true,
    callback: {
      customerExternalId: 'TENANT-0001',
      status: 'SUCCESS',
      internalId: 'CUS-1',
      externalId: 'ACCT-0001',
      message: 'Rillet customer found.',
    },
  });
});

// Invoke Flow returns the account flow's Stop Execution body as is (designer run 3, 2026-11-17). The account flow
// sends its own ACCOUNT callback.
test('getCustomerId uses the customer the account flow returned', async () => {
  const result = await customerFrom({ found: false, customer: null }, { id: 'CUS-1', tranId: 'ACCT-0001' });
  assert.deepEqual(result, { found: true, customerId: 'CUS-1', sendAccountCallback: false });
});

// PRD Story 2: "By the ERP internal id first. If Rillet no longer has that customer: CUSTOMER_NOT_FOUND_IN_ERP, no new
// customer."
const byErpId = async (getCustomer) =>
  run(getCustomerId, {
    getInvoicePayload: { results: { ...(await payload()), customerErpId: 'CUS-9' } },
    getCustomer: { results: getCustomer },
  });

test('getCustomerId uses the customer DealHub already links (ERP id), without a callback', async () => {
  const result = await byErpId({ found: true, customer: { id: 'CUS-9' } });
  assert.deepEqual(result, { found: true, customerId: 'CUS-9', sendAccountCallback: false });
});

// PRD Story 14: CUSTOMER_NOT_FOUND_IN_ERP shows on the account too ("The customer is not in Rillet. Resync the account
// first.").
test('getCustomerId fails when Rillet no longer has the linked customer, creates none, and tells the account', async () => {
  const result = await byErpId({ found: false, customer: null });
  assert.deepEqual(result, {
    found: false,
    response: { error: 'CUSTOMER_NOT_FOUND_IN_ERP: invoice INV-1001: Rillet no longer has the account\'s customer CUS-9.' },
    sendAccountCallback: true,
    callback: {
      customerExternalId: 'TENANT-0001',
      status: 'FAILURE',
      externalId: 'ACCT-0001',
      message: 'CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer CUS-9. Resync the account first.',
    },
  });
});

test('getInvoicePayload passes on the Rillet customer DealHub links to the account', async () => {
  const withErp = await payload((b) => {
    b.dataPayload.accountSyncData = { objectType: 'ACCOUNT', erpInternalId: 'CUS-9', erpSyncStatus: 'SUCCESS' };
    return b;
  });
  assert.equal(withErp.customerErpId, 'CUS-9');
  assert.equal((await payload()).customerErpId, null);
  const other = await payload((b) => {
    b.dataPayload.accountSyncData = { objectType: 'INVOICE', erpInternalId: 'X' };
    return b;
  });
  assert.equal(other.customerErpId, null);
});

// --- Check Total (PRD Story 8: zero-total invoices don't sync; negative ones fail with NEGATIVE_INVOICE_TOTAL) ---

const totalOf = async (total) => {
  const logs = [];
  const logger = { info: (m) => logs.push(m), warn() {}, error() {}, debug() {} };
  const p = await payload((b) => {
    b.dataPayload.invoice.total = total;
    return b;
  });
  const { data } = await checkTotal({ logger, configVars: {} }, { getInvoicePayload: { results: p } });
  return { data, logs };
};

test('checkTotal lets a positive total through', async () => {
  assert.deepEqual((await totalOf(1000)).data, { hasTotal: true });
});

// The maintainer's call (2026-12-02): a zero-total invoice is a normal case, reported as success with nothing created.
test('checkTotal stops a zero total as a success, nothing recorded', async () => {
  const { data, logs } = await totalOf(0);
  assert.deepEqual(data, { hasTotal: false, response: { tranId: 'INV-1001' } });
  assert.deepEqual(logs, ['Invoice INV-1001 has a zero total: not recorded in Rillet (PRD).']);
});

test('checkTotal stops a negative total with NEGATIVE_INVOICE_TOTAL', async () => {
  const { data } = await totalOf(-5);
  assert.deepEqual(data, {
    hasTotal: false,
    response: { error: 'NEGATIVE_INVOICE_TOTAL: invoice INV-1001 has a negative total (-5). Issue a credit memo instead.' },
  });
});

test('checkTotal fails without a numeric total', async () => {
  await assert.rejects(totalOf(undefined), { message: 'MAPPING_INCOMPLETE: invoice INV-1001 has no total.' });
});

test('getCustomerId returns an early-return error when there is no customer', async () => {
  for (const sync of [undefined, null, {}]) {
    const result = await customerFrom({ found: false, customer: null }, sync);
    assert.deepEqual(result, {
      found: false,
      response: { error: 'CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer for invoice INV-1001.' },
    });
  }
});

test('getCustomerId keeps the account flow error in its message', async () => {
  const result = await customerFrom({ found: false, customer: null }, { error: 'CUSTOMER_CREATE_FAILED: boom' });
  assert.match(result.response.error, /CUSTOMER_CREATE_FAILED: boom/);
});

// The account flow already sent its own FAILURE ACCOUNT callback.
test('getCustomerId sends no account callback when the account flow failed', async () => {
  const result = await customerFrom({ found: false, customer: null }, { error: 'CUSTOMER_CREATE_FAILED: boom' });
  assert.equal('sendAccountCallback' in result, false);
});

test('buildInvoice fails without a customer id', async () => {
  await assert.rejects(buildViaLoop({ customerId: null }), /^Error: CUSTOMER_NOT_FOUND_IN_ERP:/);
});


// Build Invoice with the given loop results, as if "Loop Over Items" returned them.
const invoiceWith = async (results, change) =>
  run(buildInvoice, {
    getInvoicePayload: { results: await payload(change) },
    getSubsidiary: { results: { subsidiaryId: 'SUB-1' } },
    getCustomerId: { results: { found: true, customerId: 'CUS-1' } },
    loopOverItems: { results },
  });

test('buildInvoice fails when the loop returned a different number of items', async () => {
  const { items } = await buildViaLoop();
  await assert.rejects(invoiceWith([items[0]]), /^Error: INVOICE_CREATE_FAILED:.*1 item\(s\) for 2 line\(s\)/);
});

test('buildInvoice fails when the loop returned no results', async () => {
  await assert.rejects(invoiceWith(undefined), /^Error: INVOICE_CREATE_FAILED:.*0 item\(s\) for 2 line\(s\)/);
});

// Review 2026-11-19: right count, wrong contents (per-iteration wrapping, or lines out of order) must not reach Rillet.
test('buildInvoice fails when the loop results are wrapped', async () => {
  const { items } = await buildViaLoop();
  await assert.rejects(invoiceWith(items.map((data) => ({ data }))), /^Error: INVOICE_CREATE_FAILED:.*loop item 1 is not line 1/);
});

test('buildInvoice fails when the loop results are out of order', async () => {
  const { items } = await buildViaLoop();
  await assert.rejects(invoiceWith([items[1], items[0]]), /^Error: INVOICE_CREATE_FAILED:.*loop item 1 is not line 1/);
});

test('buildInvoice fails on an invoice without lines', async () => {
  const noLines = (b) => {
    b.dataPayload.invoice.invoiceItems = [];
    return b;
  };
  await assert.rejects(invoiceWith([], noLines), /^Error: MAPPING_INCOMPLETE:.*has no lines/);
});

const respond = async (found, created) =>
  run(buildInvoiceResponse, {
    getInvoicePayload: { results: await payload() },
    getSubsidiary: { results: { subsidiaryId: 'SUB-1' } },
    findInvoice: { results: found },
    ...(created ? { createInvoice: { results: created } } : {}),
  });

test('buildInvoiceResponse uses the found invoice', async () => {
  const result = await respond({ found: true, invoice: { id: 'RIN-1', subsidiary_id: 'SUB-1' } });
  assert.deepEqual(result, { held: false, response: { id: 'RIN-1', tranId: 'INV-1001' } });
});

test('buildInvoiceResponse uses the created invoice', async () => {
  const result = await respond({ found: false, invoice: null }, { held: false, invoice: { id: 'RIN-1' } });
  assert.deepEqual(result, { held: false, response: { id: 'RIN-1', tranId: 'INV-1001' } });
});

// A held invoice is not an invoice yet: an early return with an error, never SUCCESS.
test('buildInvoiceResponse returns an early-return error for a held invoice', async () => {
  const result = await respond(
    { found: false, invoice: null },
    { held: true, proposal: { invoice_id: 'RIN-1', status: 'PENDING' } },
  );
  assert.equal(result.held, true);
  assert.match(result.response.error, /^INVOICE_PENDING_APPROVAL_IN_ERP: .*INV-1001/);
});

// DealHub numbers invoices per entity (2026-12-02) and Find Invoice searches by the number: an invoice found in another
// subsidiary is another entity's (or the mapping changed), so it fails loudly instead of being linked.
test('buildInvoiceResponse fails when the invoice found by number is in another subsidiary', async () => {
  const found = { found: true, invoice: { id: 'RIN-1', subsidiary_id: 'SUB-2' } };
  await assert.rejects(respond(found), {
    message:
      'INVOICE_CREATE_FAILED: invoice INV-1001 already exists in Rillet under subsidiary SUB-2; ' +
      "this invoice's entity maps to SUB-1.",
  });
  const same = await respond({ found: true, invoice: { id: 'RIN-1', subsidiary_id: 'SUB-1' } });
  assert.deepEqual(same.response, { id: 'RIN-1', tranId: 'INV-1001' });
});

test('buildInvoiceResponse fails when there is no invoice id', async () => {
  await assert.rejects(respond({ found: false, invoice: null }), /^Error: INVOICE_CREATE_FAILED:/);
});

// A real Invoice Posted body from the end-to-end test in DealHub DEV (2026-11-18), sanitized: personal and client
// data replaced, ids, amounts and dates kept. The invoice synced: this is the mapping Rillet accepted.
test('the real DEV payload maps as in the end-to-end test', async () => {
  const p = await run(getInvoicePayload, trigger(fixture('invoice-posted-dev')));
  assert.equal(p.invoiceId, 'INV-000001');
  assert.equal(p.invoice.invoiceNumber, p.invoiceId); // Subskribe's invoice id is its number
  const body = await buildViaLoop({ p });
  assert.equal(body.invoice_date, '2026-11-18'); // 08:00 UTC = US Pacific midnight
  assert.equal(body.due_date, '2026-12-18');
  assert.deepEqual(body.external_references, [{ type: 'CUSTOMER_CUSTOM', id: 'INV-000001' }]);
  assert.equal(body.items.length, 1);
  assert.deepEqual(body.items[0].total_amount, { amount: '1000.00', currency: 'USD' });
  assert.deepEqual(body.items[0].revenue, { period: { start: '2026-11-18', end: '2026-12-17' } });
});

// Second end-to-end invoice (2026-11-18, same account, sanitized): 11 monthly lines billed up front, across the US
// daylight-saving change (period starts move from 08:00 to 07:00 UTC in March), and the accountSyncData DealHub kept
// from our account callback.
test('the real DEV payload with monthly lines maps contiguous periods across daylight saving', async () => {
  const body = fixture('invoice-posted-dev-2');
  assert.equal(body.dataPayload.accountSyncData.erpSyncStatus, 'SUCCESS');
  const p = await run(getInvoicePayload, trigger(body));
  const invoice = await buildViaLoop({ p });
  const periods = invoice.items.map((i) => i.revenue.period);
  assert.equal(periods.length, 11);
  assert.deepEqual(periods[0], { start: '2026-12-18', end: '2027-01-17' });
  assert.deepEqual(periods[3], { start: '2027-03-18', end: '2027-04-17' }); // first period after the March change
  assert.deepEqual(periods[10], { start: '2027-10-18', end: '2027-11-17' });
  for (let i = 1; i < periods.length; i++) {
    const dayAfter = new Date(Date.parse(periods[i - 1].end) + 86400000).toISOString().slice(0, 10);
    assert.equal(periods[i].start, dayAfter, `line ${i + 1} starts the day after line ${i} ends`);
  }
});

// Third end-to-end invoice (2026-11-18, new account, sanitized): a recurring yearly charge billed monthly in arrears
// and a ONE_TIME charge with a one-year service period. Lines carry listAmount, discountAmount, amount,
// listUnitPrice, sellUnitPrice, quantity and precisionQuantity.
test('the real DEV payload with a one-time charge keeps its service period and line totals', async () => {
  const body = fixture('invoice-posted-dev-3');
  assert.equal(body.dataPayload.accountSyncData, undefined); // first invoice of a new account
  const p = await run(getInvoicePayload, trigger(body));
  const invoice = await buildViaLoop({ p });
  assert.deepEqual(invoice.items.map((i) => [i.total_amount.amount, i.revenue.period]), [
    ['100.00', { start: '2026-11-18', end: '2026-12-17' }],
    ['1200000.00', { start: '2026-11-18', end: '2027-11-17' }],
  ]);
  // UNVERIFIED (asked DealHub): line 2 has quantity 1 but precisionQuantity 10, and 10000 × 10 ≠ 1,200,000.
  // We send `quantity`; the totals don't depend on it (Rillet takes the line total).
  assert.deepEqual(invoice.items.map((i) => i.quantity), [1, 1]);
});

// --- Get Subsidiary (PRD Story 1: "DealHub entity → Rillet subsidiary", no default; Story 8: SUBSIDIARY_NOT_MAPPED) ---

const subsidiaryFor = async (rows, change) =>
  run(getSubsidiary, { getInvoicePayload: { results: await payload(change) } }, { 'Entity Subsidiary Mapping': rows });

test('getInvoicePayload passes the invoice entity on', async () => {
  assert.deepEqual((await payload()).entity, { entityId: 'ENT-0001', displayId: 'ENT-1', name: 'Test Selling Entity' });
});

test('getSubsidiary finds the row by entity id or display id, trimmed and ignoring case', async () => {
  for (const key of ['ENT-0001', ' ent-0001 ', 'ENT-1', 'ent-1']) {
    const rows = [
      { 'DealHub Entity': 'ENT-9', 'Rillet Subsidiary': 'SUB-9' },
      { 'DealHub Entity': key, 'Rillet Subsidiary': ' SUB-1 ' },
    ];
    assert.deepEqual(await subsidiaryFor(rows), { subsidiaryId: 'SUB-1' }, key);
  }
});

test('getSubsidiary fails with SUBSIDIARY_NOT_MAPPED when no row names the entity', async () => {
  const message =
    'SUBSIDIARY_NOT_MAPPED: Entity Test Selling Entity has no Rillet subsidiary. ' +
    'Map it in the Prismatic wizard, then resync.';
  for (const rows of [[{ 'DealHub Entity': 'ENT-9', 'Rillet Subsidiary': 'SUB-9' }], [], undefined]) {
    await assert.rejects(subsidiaryFor(rows), { message }, JSON.stringify(rows));
  }
});

// How Prismatic hands a jsonForm value to a code step isn't confirmed (DealHub's code reads an array): JSON text too.
test('getSubsidiary accepts the mapping as JSON text, and names a broken one', async () => {
  const rows = JSON.stringify([{ 'DealHub Entity': 'ENT-1', 'Rillet Subsidiary': 'SUB-1' }]);
  assert.deepEqual(await subsidiaryFor(rows), { subsidiaryId: 'SUB-1' });
  await assert.rejects(subsidiaryFor('[{'), {
    message: 'MAPPING_INCOMPLETE: config var "Entity Subsidiary Mapping" is not a valid table.',
  });
});

test('getSubsidiary fails when the entity is mapped to two subsidiaries', async () => {
  const rows = [
    { 'DealHub Entity': 'ENT-0001', 'Rillet Subsidiary': 'SUB-1' },
    { 'DealHub Entity': 'ENT-1', 'Rillet Subsidiary': 'SUB-2' },
  ];
  await assert.rejects(subsidiaryFor(rows), {
    message: 'MAPPING_INCOMPLETE: entity Test Selling Entity is mapped to 2 Rillet subsidiaries in the wizard.',
  });
  const twice = [
    { 'DealHub Entity': 'ENT-0001', 'Rillet Subsidiary': 'SUB-1' },
    { 'DealHub Entity': 'ENT-1', 'Rillet Subsidiary': 'SUB-1' },
  ];
  assert.deepEqual(await subsidiaryFor(twice), { subsidiaryId: 'SUB-1' });
});

test('getSubsidiary fails when the event has no entity', async () => {
  await assert.rejects(subsidiaryFor([], (b) => { delete b.dataPayload.entity; return b; }), {
    message: 'MAPPING_INCOMPLETE: invoice INV-1001 has no entity.',
  });
});

