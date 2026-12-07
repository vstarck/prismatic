// Flow "Rillet Payments Sync": the input and the invoices to dispatch to Update Invoice Payments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

const getInput = loadStep('payments-sync-input.cjs');
const getInvoices = loadStep('payments-sync-invoices.cjs');

const runLogged = async (step, stepResults) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data } = await step({ logger, configVars: {} }, stepResults);
  return { data, logs };
};

const NOW = Date.parse('2026-12-07T15:00:00.000Z');
const withNow = async (fn) => {
  const realNow = Date.now;
  Date.now = () => NOW;
  try {
    return await fn();
  } finally {
    Date.now = realNow;
  }
};
const input = (data) => ({ rilletPaymentsSyncTrigger: { results: { body: { data } } } });

// --- Get Input ---

test('payments-sync-input: no body or {} lists the last 3 days', async () => {
  for (const data of [{}, undefined, null, '']) {
    const { data: result } = await withNow(() => runLogged(getInput, input(data)));
    assert.deepEqual(result, { since: '2026-12-04T15:00:00.000Z', invoiceIds: null, list: true }, JSON.stringify(data));
  }
});

test('payments-sync-input: a given since', async () => {
  const { data } = await runLogged(getInput, input({ since: ' 2026-12-01T00:00:00Z ' }));
  assert.deepEqual(data, { since: '2026-12-01T00:00:00Z', invoiceIds: null, list: true });
});

test('payments-sync-input: invoiceIds skip the listing, trimmed and de-duplicated', async () => {
  const { data } = await runLogged(getInput, input({ invoiceIds: [' a ', 'a', 'b'] }));
  assert.deepEqual(data, { since: null, invoiceIds: ['a', 'b'], list: false });
});

test('payments-sync-input: rejects a bad since, bad invoiceIds or a body that is not an object', async () => {
  const cases = [
    [{ since: 'yesterday' }, /since/],
    [{ invoiceIds: [] }, /invoiceIds/],
    [{ invoiceIds: [1] }, /invoiceIds/],
    [{ invoiceIds: ['  '] }, /invoiceIds/],
    [{ invoiceIds: 'a' }, /invoiceIds/],
    [['a'], /expects/],
    ['a', /expects/],
  ];
  for (const [data, message] of cases) {
    await assert.rejects(runLogged(getInput, input(data)), message, JSON.stringify(data));
  }
});

// --- Get Invoices ---

const listed = (payments, since = '2026-12-04T15:00:00.000Z') => ({
  getInput: { results: { since, invoiceIds: null, list: true } },
  listPayments: { results: { payments } },
});

test('payments-sync-invoices: the distinct invoices of the listed payments, in order', async () => {
  const payments = [{ invoice_id: 'x' }, { invoice_id: 'y' }, { invoice_id: 'x' }, {}, { invoice_id: '' }];
  const { data, logs } = await runLogged(getInvoices, listed(payments));
  assert.deepEqual(data, {
    since: '2026-12-04T15:00:00.000Z',
    invoiceIds: ['x', 'y'],
    items: [{ invoiceId: 'x' }, { invoiceId: 'y' }],
  });
  assert.deepEqual(logs, ['info Rillet Payments Sync: 2 invoice(s) to sync (payments updated after 2026-12-04T15:00:00.000Z)']);
});

test('payments-sync-invoices: no payments, no invoices', async () => {
  const { data } = await runLogged(getInvoices, listed([]));
  assert.deepEqual(data.invoiceIds, []);
  assert.deepEqual(data.items, []);
});

test('payments-sync-invoices: the given invoices when not listing', async () => {
  const stepResults = { getInput: { results: { since: null, invoiceIds: ['a', 'b'], list: false } } };
  const { data, logs } = await runLogged(getInvoices, stepResults);
  assert.deepEqual(data, { since: null, invoiceIds: ['a', 'b'], items: [{ invoiceId: 'a' }, { invoiceId: 'b' }] });
  assert.deepEqual(logs, ['info Rillet Payments Sync: 2 invoice(s) to sync (given)']);
});
