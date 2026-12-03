// Flow "Account Sync" (placeholder): DealHub's router sends Order Executed here; DealHub → Rillet isn't built yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStep } from './_harness.mjs';

const skip = loadStep('account-sync-placeholder.cjs');

const run = async (data) => {
  const logs = [];
  const logger = Object.fromEntries(['info', 'warn', 'error', 'debug'].map((l) => [l, (m) => logs.push(`${l} ${m}`)]));
  const { data: out } = await skip({ logger, configVars: {} }, { accountSyncTrigger: { results: { body: { data } } } });
  return { out, logs };
};

test('account-sync-placeholder: skips with error + ignoreCallback (no callback on the DEV router, as Xero)', async () => {
  const { out, logs } = await run({ entity: 'ACCOUNT', entityId: 'acc-1', dataPayload: { account: { name: 'Someone Ltd' } } });
  assert.deepEqual(out, { error: 'Account Sync (DealHub → Rillet) is not built yet', ignoreCallback: true });
  assert.deepEqual(logs, ['info Account Sync: not built yet, ACCOUNT acc-1 skipped']);
});

test('account-sync-placeholder: any body (or none) is skipped, never thrown; no account data in the log', async () => {
  for (const body of [undefined, null, 'x', {}, []]) {
    const { out, logs } = await run(body);
    assert.equal(out.ignoreCallback, true, JSON.stringify(body));
    assert.deepEqual(logs, ['info Account Sync: not built yet, event skipped'], JSON.stringify(body));
  }
});
