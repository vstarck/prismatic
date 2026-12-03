import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadStep, run } from './steps/_harness.mjs';
import { body, runs } from './mocked-runs.mjs';

const CLI = fileURLToPath(new URL('./mocked-runs.mjs', import.meta.url));
const getInvoicePayload = loadStep('get-invoice-payload.cjs');
const getAccountInput = loadStep('account-sync-input.cjs');
const validateLine = loadStep('validate-line.cjs');
const parseCallback = loadStep('parse-callback.cjs');

const invoicePayload = async (b) => run(getInvoicePayload, { invoicePostedTrigger: { results: { body: { data: b } } } });
const validate = async (b) => {
  const p = await invoicePayload(b);
  return Promise.all(p.invoice.invoiceItems.map((currentItem, index) =>
    run(validateLine, { getInvoicePayload: { results: p }, loopOverItems: { currentItem, index } })));
};

test('runs lists runs 1 to 9, each with its flow and what to check', () => {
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
  ]);
  for (const r of runs()) assert.ok(r.title && r.check, `run ${r.run}`);
});

test('run 3 posts a fresh invoice whose lines pass Validate Line', async () => {
  const b = await body(3, { tag: '7' });
  assert.equal(b.entityId, 'INV-ID-7');
  assert.equal(b.account.id, 'ACCT-7');
  assert.equal(b.dataPayload.account.id, 'ACCT-7');
  assert.equal(b.dataPayload.invoice.invoiceNumber, 'INV-TEST-7');
  assert.deepEqual(b.dataPayload.invoice.invoiceItems.map((l) => l.id), ['LINE-1-7', 'LINE-2-7']);
  assert.deepEqual(await validate(b), [{ valid: true }, { valid: true }]);
});

test('run 4 re-sends run 3', async () => {
  assert.deepEqual(await body(4, { tag: '7' }), await body(3, { tag: '7' }));
});

test('run 6 reuses run 3\'s account and stops on line 1 without an amount', async () => {
  const b = await body(6, { tag: '7' });
  assert.equal(b.account.id, 'ACCT-7');
  assert.equal(b.entityId, 'INV-ID-7-bad');
  assert.equal(b.dataPayload.invoice.invoiceNumber, 'INV-TEST-7-bad');
  assert.equal('amount' in b.dataPayload.invoice.invoiceItems[0], false);
  assert.deepEqual((await validate(b))[0], {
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

test('body needs a run from 1 to 9 and a plain tag', async () => {
  await assert.rejects(body(10, { tag: '7' }), /run/);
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
  assert.equal(spawnSync(process.execPath, [CLI, '10', '--tag', '1'], { encoding: 'utf8' }).status, 2);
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
