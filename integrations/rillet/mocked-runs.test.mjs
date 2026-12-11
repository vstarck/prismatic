import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadStep, run } from './steps/_harness.mjs';
import { body, runs } from './mocked-runs.mjs';

const CLI = fileURLToPath(new URL('./mocked-runs.mjs', import.meta.url));
const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const getAccountInput = loadStep('account-sync-input.cjs');
const checkLines = loadStep('check-lines.cjs');
const creditMemoPayload = loadStep('credit-memo-payload.cjs');
const creditMemoLines = loadStep('credit-memo-lines.cjs');
const applicationInput = loadStep('application-input.cjs');
const parseCallback = loadStep('parse-callback.cjs');

const invoicePayload = async (b) => run(getInvoicePayload, { invoicePostedTrigger: { results: { body: { data: b } } } });
const validate = async (b) => run(checkLines, { getInvoicePayload: { results: await invoicePayload(b) } });

test('runs lists runs 1 to 21, each with its flow and what to check', () => {
  assert.deepEqual(runs().map((r) => [r.run, r.flow]), [
    [1, 'Account Sync'],
    [2, 'Account Sync'],
    [3, 'Invoice Posted'],
    [4, 'Invoice Posted'],
    [5, 'Dealhub Callback'],
    [6, 'Invoice Posted'],
    [7, 'Update Invoice Payments'],
    [8, 'Update Invoice Payments'],
    [9, 'Account Sync'],
    [10, 'Invoice Posted'],
    [11, 'Payment Sync'],
    [12, 'Payment Sync'],
    [13, 'Payment Sync'],
    [14, 'Credit Memo Sync'],
    [15, 'Credit Memo Sync'],
    [16, 'Credit Memo Sync'],
    [17, 'Credit Memo Application Sync'],
    [18, 'Credit Memo Application Sync'],
    [19, 'Credit Memo Application Sync'],
    [20, 'Credit Memo Application Sync'],
    [21, 'Invoice Posted'],
  ]);
  for (const r of runs()) assert.ok(r.title && r.check, `run ${r.run}`);
});

test('run 3 posts a fresh invoice whose lines pass Check Lines', async () => {
  const b = await body(3, { tag: '7' });
  assert.equal(b.entityId, 'INV-ID-7');
  assert.equal(b.account.id, 'ACCT-7');
  assert.equal(b.dataPayload.account.id, 'ACCT-7');
  assert.equal(b.dataPayload.invoice.invoiceNumber, 'INV-TEST-7');
  assert.deepEqual(b.dataPayload.invoice.invoiceItems.map((l) => l.id), ['LINE-1-7', 'LINE-2-7']);
  assert.equal((await validate(b)).valid, true);
});

// The designer test config maps DealHub DEV's real entity (README, Mocked runs), not the fixture's invented one.
test('mocked invoices come from DEV entity ENT-WNKGYB2 (ENT-1)', async () => {
  for (const run of [3, 6, 10]) {
    const entity = (await body(run, { tag: '7' })).dataPayload.entity;
    assert.deepEqual([entity.entityId, entity.displayId], ['ENT-WNKGYB2', 'ENT-1'], `run ${run}`);
  }
});

// DealHub → Rillet payments (design 2026-12-08): the real event's shape on a synced Rillet invoice.
test('run 11 is a payment on a given Rillet invoice; 12 is it in EUR, 13 over the amount due', async () => {
  const options = { tag: '7', rilletId: ' RIN-REAL ', invoice: 'INV-000012', amount: '25.5' };
  const b = await body(11, options);
  assert.equal(b.entity, 'PAYMENT');
  assert.equal(b.dataPayload.invoiceSyncData.erpInternalId, 'RIN-REAL');
  assert.equal(b.dataPayload.settlementApplication.invoiceNumber, 'INV-000012');
  assert.equal(b.dataPayload.settlementApplication.entityId, 'ENT-WNKGYB2');
  assert.equal(b.dataPayload.settlementApplication.id, 'APP-7');
  assert.deepEqual([b.dataPayload.payment.amount, b.dataPayload.settlementApplication.amount], [25.5, 25.5]);
  assert.equal((await body(12, options)).dataPayload.payment.currencyCode, 'EUR');
  assert.equal((await body(13, options)).dataPayload.settlementApplication.amount, 999999);
  await assert.rejects(body(11, { tag: '7' }), /--rillet-id/);
  await assert.rejects(body(11, { tag: '7', rilletId: 'R', invoice: 'INV-1', amount: 'x' }), /--amount/);
});

test('run 4 re-sends run 3', async () => {
  assert.deepEqual(await body(4, { tag: '7' }), await body(3, { tag: '7' }));
});

// Product mapping (design 2026-12-08): run 3 with a SKU no Rillet product carries, on its own invoice.
test('run 10 is run 3 with a new SKU on its own invoice', async () => {
  const b = await body(10, { tag: '7' });
  assert.equal(b.entityId, 'INV-ID-7-sku');
  assert.equal(b.dataPayload.invoice.invoiceNumber, 'INV-TEST-7-sku');
  assert.deepEqual(b.dataPayload.invoice.invoiceItems.map((l) => l.id), ['LINE-1-7-sku', 'LINE-2-7-sku']);
  const checked = await validate(b);
  assert.deepEqual([checked.valid, checked.skus], [true, ['TEST-SKU-7']]);
});

test('run 6 reuses run 3\'s account and stops on line 1 without an amount', async () => {
  const b = await body(6, { tag: '7' });
  assert.equal(b.account.id, 'ACCT-7');
  assert.equal(b.entityId, 'INV-ID-7-bad');
  assert.equal(b.dataPayload.invoice.invoiceNumber, 'INV-TEST-7-bad');
  assert.equal('amount' in b.dataPayload.invoice.invoiceItems[0], false);
  assert.deepEqual(await validate(b), {
    valid: false,
    response: { error: 'MAPPING_INCOMPLETE: line 1 of invoice INV-TEST-7-bad has no valid amount.' },
  });
});

test('runs 1 and 2 send what Invoice Posted sends through Invoke Flow', async () => {
  const b = await body(1, { tag: '7' });
  assert.deepEqual(b, (await invoicePayload(await body(3, { tag: '7' }))).accountSyncRequest);
  assert.deepEqual(await body(2, { tag: '7' }), b);
  const input = await run(getAccountInput, { accountSyncTrigger: { results: { body: { data: b } } } });
  assert.deepEqual([input.accountId, input.calledFromInvoicePosted], ['ACCT-7', true]);
});

// The update path before a release (review 2026-12-03): run 1's account, renamed.
test('run 9 renames run 1\'s account, for Account Sync\'s update', async () => {
  const created = await body(1, { tag: '7' });
  const renamed = await body(9, { tag: '7' });
  assert.equal(renamed.dataPayload.account.name, 'Acme Test Inc. (renamed)');
  assert.deepEqual({ ...renamed, dataPayload: { ...renamed.dataPayload, account: created.dataPayload.account } }, created);
});

test('run 5 is the router callback for run 3\'s invoice', async () => {
  const b = await body(5, { tag: '7', rilletId: 'RILLET-INV-1' });
  const parsed = await run(parseCallback, { dealhubCallbackTrigger: { results: { body: { data: b } } } });
  assert.equal(parsed.id, 'INV-ID-7');
  assert.equal(parsed.entity, 'INVOICE');
  assert.equal(b.payload.internalId, 'RILLET-INV-1');
  assert.equal(b.payload.externalId, 'INV-TEST-7');
  assert.equal((await body(5, { tag: '7' })).payload.internalId, '<Rillet invoice id>');
});

test('body needs a run from 1 to 21 and a plain tag', async () => {
  await assert.rejects(body(22, { tag: '7' }), /run/);
  await assert.rejects(body(3, {}), /tag/);
  await assert.rejects(body(3, { tag: '../x' }), /tag/);
});

test('the command prints the body on stdout and the checks on stderr', () => {
  const r = spawnSync(process.execPath, [CLI, '6', '--tag', '7'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).entityId, 'INV-ID-7-bad');
  assert.match(r.stderr, /Invoice Posted/);
});

test('the command lists the runs, and exits 2 on bad usage', () => {
  assert.match(execFileSync(process.execPath, [CLI, '--list'], { encoding: 'utf8' }), /^6\s+Invoice Posted/m);
  assert.equal(spawnSync(process.execPath, [CLI, '3'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, '22', '--tag', '1'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' }).status, 0);
});

test('run 1 prints clean JSON on stdout (no step logging)', () => {
  const r = spawnSync(process.execPath, [CLI, '1', '--tag', '7'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).entityId, 'ACCT-7');
});

test('run 7 names a Rillet invoice for Update Invoice Payments; run 8 an unknown one', async () => {
  assert.deepEqual(await body(7, { rilletId: ' 0199e21a-14c2-7abc-9d3e-223344556677 ' }), { invoiceId: '0199e21a-14c2-7abc-9d3e-223344556677' });
  await assert.rejects(body(7, {}), /rillet-id/);
  assert.deepEqual(await body(8, {}), { invoiceId: '00000000-0000-0000-0000-000000000000' });
  const r = spawnSync(process.execPath, [CLI, '8'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /Update Invoice Payments/);
});

// Credit memos (design 2026-12-09): run 14 credits run 3's account (same tag), so run 17 can apply it to run 3's invoice.
const memoPayload = async (b) => run(creditMemoPayload, { creditMemoSyncTrigger: { results: { body: { data: b } } } });

test('run 14 is a posted memo for run 3\'s account that passes the memo checks; 15 re-sends it', async () => {
  const b = await body(14, { tag: '7' });
  assert.equal(b.entity, 'CREDIT_MEMO');
  assert.equal(b.entityId, 'CM-TEST-7');
  const p = await memoPayload(b);
  assert.equal(p.valid, true, JSON.stringify(p));
  assert.equal(p.number, 'CM-TEST-7');
  assert.equal(p.accountSyncRequest.entityId, 'ACCT-7');
  assert.equal(p.entity.entityId, 'ENT-WNKGYB2');
  const checked = await run(creditMemoLines, { getCreditMemoPayload: { results: p } });
  assert.deepEqual([checked.valid, checked.skus, checked.lines[0].amount], [true, ['RH-ENTERPISE'], '1.00']);
  assert.deepEqual(await body(15, { tag: '7' }), b);
});

test('run 16 is run 14 with an unknown SKU, on its own memo number', async () => {
  const p = await memoPayload(await body(16, { tag: '7' }));
  assert.equal(p.number, 'CM-TEST-7-sku');
  const checked = await run(creditMemoLines, { getCreditMemoPayload: { results: p } });
  assert.deepEqual(checked.skus, ['TEST-SKU-7']);
});

test('run 17 applies a given Rillet memo to a given invoice; 18 re-sends it, 19 is over, 20 is an unapply', async () => {
  const options = { tag: '7', rilletMemo: ' RCM-REAL ', rilletId: ' RIN-REAL ', invoice: 'INV-TEST-7', amount: '1' };
  const b = await body(17, options);
  assert.equal(b.entity, 'CREDIT_MEMO_APPLICATION');
  const input = await run(applicationInput, { creditMemoApplicationSyncTrigger: { results: { body: { data: b } } } });
  assert.deepEqual(
    [input.valid, input.settlementId, input.creditMemoId, input.invoiceId, input.creditMemoNumber, input.invoiceNumber, input.amount],
    [true, 'APP-CM-7', 'RCM-REAL', 'RIN-REAL', 'CM-TEST-7', 'INV-TEST-7', '1.00'],
  );
  assert.deepEqual(await body(18, options), b);
  assert.equal((await body(19, options)).dataPayload.settlementApplication.amount, 999999);
  assert.equal((await body(20, options)).dataPayload.settlementApplication.applicationType, 'UNAPPLY_CREDIT');
  await assert.rejects(body(17, { tag: '7', rilletId: 'R', invoice: 'I', amount: '1' }), /--rillet-memo/);
  await assert.rejects(body(17, { ...options, amount: '0' }), /--amount/);
});

// Custom fields (design 2026-12-11): run 3's account, its own invoice, INV-000013's three custom fields.
test('run 21 is run 3 with the three DealHub custom fields, on its own invoice', async () => {
  const b = await body(21, { tag: '7' });
  assert.equal(b.account.id, 'ACCT-7');
  assert.equal(b.entityId, 'INV-ID-7-cf');
  assert.equal(b.dataPayload.invoice.invoiceNumber, 'INV-TEST-7-cf');
  const names = Object.values(b.dataPayload.invoice.customFields).map((f) => f.name);
  assert.deepEqual(names.sort(), ['custom_field_1', 'multifield_1', 'pickfield_1']);
  assert.equal((await validate(b)).valid, true);
});
