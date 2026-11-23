import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildDelivery } from './send-test-webhook.mjs';

const CLI = fileURLToPath(new URL('./send-test-webhook.mjs', import.meta.url));
// A fake token made at runtime (the secret scanner must not see a literal).
const TOKEN = randomBytes(32).toString('base64');

/** Independent recompute of Rillet's observed recipe (docs/apps/rillet.md, Webhooks). */
const expected = ({ headers, body }) =>
  createHmac('sha256', Buffer.from(TOKEN, 'base64'))
    .update(`${headers['X-Rillet-Timestamp']}.${headers['X-Rillet-Id']}.${headers['X-Rillet-Entity']}.${headers['X-Rillet-Event']}.${body}`)
    .digest('base64');

test('buildDelivery signs per the observed recipe', () => {
  const d = buildDelivery({ token: TOKEN, invoiceId: 'inv-1' });
  assert.equal(d.headers['X-Rillet-Signature'], expected(d));
  assert.equal(d.headers['X-Rillet-Entity'], 'INVOICE');
  assert.equal(d.headers['X-Rillet-Event'], 'PAYMENT_UPDATED');
  assert.equal(d.headers['Content-Type'], 'application/json');
  assert.match(d.headers['X-Rillet-Id'], /^[0-9a-f-]{36}$/);
  assert.ok(Math.abs(Date.parse(d.headers['X-Rillet-Timestamp']) - Date.now()) < 5000);
  const body = JSON.parse(d.body);
  assert.equal(body.id, 'inv-1');
  assert.ok(body.external_references.some((r) => r.type === 'Customer_Custom'));
});

test('same delivery for --times', () => {
  const now = new Date('2026-11-23T10:00:00Z');
  const a = buildDelivery({ token: TOKEN, invoiceId: 'inv-1', eventId: 'evt-1', now });
  const b = buildDelivery({ token: TOKEN, invoiceId: 'inv-1', eventId: 'evt-1', now });
  assert.deepEqual(a, b);
});

test('age-seconds shifts the timestamp', () => {
  const now = new Date(Date.now() - 600_000);
  const d = buildDelivery({ token: TOKEN, invoiceId: 'inv-1', now });
  assert.equal(d.headers['X-Rillet-Timestamp'], now.toISOString());
  assert.equal(d.headers['X-Rillet-Signature'], expected(d));
});

test('badSignature fails verification', () => {
  const d = buildDelivery({ token: TOKEN, invoiceId: 'inv-1', badSignature: true });
  assert.notEqual(d.headers['X-Rillet-Signature'], expected(d));
  assert.equal(Buffer.from(d.headers['X-Rillet-Signature'], 'base64').length, 32, 'still a well-formed signature');
});

test('entity and event can be set', () => {
  const d = buildDelivery({ token: TOKEN, invoiceId: 'c-1', entity: 'CUSTOMER', event: 'UPDATED' });
  assert.equal(d.headers['X-Rillet-Entity'], 'CUSTOMER');
  assert.equal(d.headers['X-Rillet-Signature'], expected(d));
});

const cli = (args, env = {}) =>
  spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env }, cwd: '/' });

test('CLI without token exits 2 and prints no secret', () => {
  const r = cli(['--url', 'https://hooks.example.com/trigger/X', '--invoice-id', 'inv-1']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /RILLET_WEBHOOK_TOKEN/);
});

test('CLI refuses a non-https URL and a missing invoice id, and prints neither token nor signature', () => {
  for (const args of [['--url', 'http://hooks.example.com/x', '--invoice-id', 'inv-1'], ['--url', 'https://hooks.example.com/x']]) {
    const r = cli(args, { RILLET_WEBHOOK_TOKEN: TOKEN });
    assert.equal(r.status, 2, args.join(' '));
    assert.ok(!(r.stdout + r.stderr).includes(TOKEN));
  }
  assert.equal(cli(['--help']).status, 0);
});
