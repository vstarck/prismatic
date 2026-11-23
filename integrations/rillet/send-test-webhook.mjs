#!/usr/bin/env node
// Sends a signed Rillet webhook delivery to a URL: the repeatable form of the arc 0007 spike's smoke test, for the
// "Rillet Webhook" flow (designer test URL or an instance URL). Body: fixtures/rillet-payment-updated.json (invented
// data) with the given invoice id. Signed as Rillet signs (docs/apps/rillet.md, Webhooks) with RILLET_WEBHOOK_TOKEN
// (from the environment or ./.env). Never prints the token or a signature.
//
//   npm run rillet:webhook -- --url <https URL> --invoice-id <Rillet invoice id>
//     [--entity INVOICE] [--event PAYMENT_UPDATED] [--times N] [--parallel] [--age-seconds S] [--bad-signature]
//
// --times N sends the same delivery N times (same X-Rillet-Id, timestamp and signature: a replay); --parallel sends them
// at once. --age-seconds backdates the timestamp (600 → rejected as stale). --bad-signature signs with another key.

import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FIXTURE = new URL('./fixtures/rillet-payment-updated.json', import.meta.url);

/** The headers and body of one delivery. Same arguments, same delivery. */
export function buildDelivery({ token, invoiceId, entity = 'INVOICE', event = 'PAYMENT_UPDATED', eventId = randomUUID(), now = new Date(), badSignature = false }) {
  const body = JSON.stringify({ ...JSON.parse(readFileSync(FIXTURE, 'utf8')), id: invoiceId });
  const timestamp = now.toISOString();
  const key = badSignature ? randomBytes(32) : Buffer.from(token, 'base64');
  const signature = createHmac('sha256', key).update(`${timestamp}.${eventId}.${entity}.${event}.`).update(body).digest('base64');
  return {
    headers: {
      'Content-Type': 'application/json',
      'X-Rillet-Entity': entity,
      'X-Rillet-Event': event,
      'X-Rillet-Id': eventId,
      'X-Rillet-Timestamp': timestamp,
      'X-Rillet-Signature': signature,
    },
    body,
  };
}

const USAGE = `usage: send-test-webhook.mjs --url <https URL> --invoice-id <id> [--entity E] [--event V] [--times N] [--parallel]
                            [--age-seconds S] [--bad-signature]
Signs with RILLET_WEBHOOK_TOKEN (environment or ./.env). Prints one line per request: HTTP status and response start.
`;

async function main(args) {
  const flag = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const usage = (message) => {
    process.stderr.write(`${message}\n${USAGE}`);
    return 2;
  };
  if (args.includes('--help')) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (existsSync('.env')) process.loadEnvFile('.env');
  const token = process.env.RILLET_WEBHOOK_TOKEN;
  if (!token) return usage('RILLET_WEBHOOK_TOKEN is not set (environment or ./.env)');
  const url = flag('--url');
  if (!url || !URL.canParse(url) || new URL(url).protocol !== 'https:') return usage('--url must be an https URL');
  const invoiceId = flag('--invoice-id');
  if (!invoiceId) return usage('--invoice-id is required');
  const times = Number(flag('--times') ?? 1);
  const age = Number(flag('--age-seconds') ?? 0);
  if (!Number.isInteger(times) || times < 1 || times > 10) return usage('--times must be 1 to 10');
  if (!Number.isFinite(age)) return usage('--age-seconds must be a number');

  const delivery = buildDelivery({
    token,
    invoiceId,
    entity: flag('--entity'),
    event: flag('--event'),
    now: new Date(Date.now() - age * 1000),
    badSignature: args.includes('--bad-signature'),
  });
  const send = async (n) => {
    const res = await fetch(url, { method: 'POST', headers: delivery.headers, body: delivery.body });
    const text = (await res.text()).slice(0, 200).replace(/\s+/g, ' ');
    process.stdout.write(`#${n} HTTP ${res.status} ${text}\n`);
    return res.ok;
  };
  const runs = Array.from({ length: times }, (_, i) => i + 1);
  const ok = args.includes('--parallel') ? await Promise.all(runs.map(send)) : await runs.reduce(async (acc, n) => [...(await acc), await send(n)], []);
  return ok.every(Boolean) ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
