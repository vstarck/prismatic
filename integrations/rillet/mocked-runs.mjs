#!/usr/bin/env node
// Prints the trigger body of a mocked run (README "Mocked runs"), for the designer's test payload. Built from
// fixtures/invoice-posted.json (invented data) with a run tag, so a new tag means fresh records in Rillet (Rillet keeps
// everything; re-use a tag to test "found, not created again"). Read-only: it only prints.
//
//   npm run rillet:mocked -- --list              the runs and what to check
//   npm run rillet:mocked -- 3 --tag 7           run 3's body on stdout, the flow and checks on stderr
//   npm run rillet:mocked -- 5 --tag 7 --rillet-id <Rillet invoice id>
//   npm run rillet:mocked -- 6 --tag 7 | wl-copy (or xclip -selection clipboard)
//   npm run rillet:mocked -- 7 --rillet-id <Rillet invoice id>   (runs 7 and 8 need no tag)

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const getInvoicePayload = require('./steps/get-invoice-payload.cjs');
const FIXTURE = new URL('./fixtures/invoice-posted.json', import.meta.url);

const RUNS = [
  { run: 1, flow: 'Account Sync', title: 'new account (as Invoice Posted calls it)',
    check: '{ id, tranId: "ACCT-<tag>", accountSynced: true, ignoreCallback: true }; customer created in Rillet' },
  { run: 2, flow: 'Account Sync', title: 'same account again',
    check: 'same { id, tranId }; customer found, "up to date", not created again' },
  { run: 3, flow: 'Invoice Posted', title: 'new invoice',
    check: '200 { id, tranId: "INV-TEST-<tag>" }; Loop Over Items results = 2 Rillet items in line order (LINE-1-<tag> first)' },
  { run: 4, flow: 'Invoice Posted', title: 'same invoice re-sent',
    check: '200 from "Return Existing Invoice"; still one invoice and one customer in Rillet' },
  { run: 5, flow: 'Dealhub Callback', title: "router callback for run 3's invoice",
    check: 'Parse Callback output right; the Billy step fails and so does the run (no connection in the test config)' },
  { run: 6, flow: 'Invoice Posted', title: "bad line (line 1 has no amount), run 3's account",
    check: '400 { error: "MAPPING_INCOMPLETE: line 1 of invoice INV-TEST-<tag>-bad has no valid amount." }; "Return Line Error" ended last, right after Check Lines; Find Products and Add Field Values never ran (Account Sync did, before)' },
  { run: 7, flow: 'Update Invoice Payments', title: 'a Rillet invoice of ours (--rillet-id)',
    check: 'the payments DealHub lacks are synced ({ id, tranId }); run it again: Get Missing Payments returns none' },
  { run: 8, flow: 'Update Invoice Payments', title: 'an invoice Rillet does not have',
    check: 'fails at "Check Invoice": "Rillet invoice … not found: the Rillet Connection may point at another Rillet org or environment than the webhook"; DealHub not called' },
  { run: 9, flow: 'Account Sync', title: "run 1's account renamed (after run 1, same tag)",
    check: 'Decide Account Sync: update, changed [name]; Update Customer Fields updated: true; "Success. Rillet updated these fields: name."; Rillet Account Sync logs the echo' },
  { run: 10, flow: 'Invoice Posted', title: "new SKU (run 3's account, a product SKU no Rillet product carries)",
    check: '400 { error: "PRODUCT_NOT_MAPPED: invoice INV-TEST-<tag>-sku: SKU "TEST-SKU-<tag>" on line 1 (Enterprise Plan), line 2 (CHRG-UNKNOWN): added to Rillet\'s "DealHub SKU" field: …" }; the value is now in the field (delete it after the test); no invoice in Rillet' },
  { run: 11, flow: 'Payment Sync', title: 'a DealHub payment on a synced Rillet invoice (--rillet-id, --invoice, --amount)',
    check: '200 { id, tranId: <Rillet payment id>, message: "Success. Rillet recorded the payment on <invoice>. …" }; one UNCLEARED payment on the Rillet invoice; run it again: "already had this payment" or the same payment (Idempotency Key)' },
  { run: 12, flow: 'Payment Sync', title: 'run 11 in EUR', check: '200 { error: "CURRENCY_MISMATCH: payment PAY-TEST-<tag> is in EUR, …" }; Create Invoice Payment never ran' },
  { run: 13, flow: 'Payment Sync', title: 'run 11 for 999999', check: "200 { error: \"AMOUNT_MISMATCH: payment PAY-TEST-<tag> (999999.00 …) is more than Rillet's amount due …\" }; Create Invoice Payment never ran" },
];

/** The runs, with their flow and what to check. */
export const runs = () => RUNS.map((r) => ({ ...r }));

/** The trigger body of run `run`. `tag` tells runs apart; `rilletId` is the Rillet invoice id for runs 5 and 7. */
export const body = async (run, { tag, rilletId, invoice, amount } = {}) => {
  if (!RUNS.some((r) => r.run === run)) throw new Error(`run must be 1 to ${RUNS.length}, got ${run}`);
  if (run === 7) {
    if (!String(rilletId ?? '').trim()) throw new Error('run 7 needs --rillet-id <Rillet invoice id>');
    return { invoiceId: rilletId.trim() };
  }
  if (run === 8) return { invoiceId: '00000000-0000-0000-0000-000000000000' };
  if (!/^[A-Za-z0-9]+$/.test(String(tag ?? ''))) throw new Error('tag must be letters and digits, e.g. --tag 7');
  if (run === 6) return withoutFirstAmount(invoicePosted(tag, `${tag}-bad`));
  if (run === 5) return callback(tag, rilletId);
  if (run >= 11 && run <= 13) return paymentSync(run, tag, { rilletId, invoice, amount });
  if (run === 3 || run === 4) return invoicePosted(tag, tag);
  if (run === 10) return withSku(invoicePosted(tag, `${tag}-sku`), `TEST-SKU-${tag}`);
  if (run === 9) return renamed(await body(1, { tag }));
  // Runs 1 and 2: what Invoice Posted sends to "Account Sync" through Invoke Flow ("Sync Account").
  const trigger = { invoicePostedTrigger: { results: { body: { data: invoicePosted(tag, tag) } } } };
  const silent = { info() {}, warn() {}, error() {}, debug() {} }; // stdout carries only the body
  return (await getInvoicePayload({ logger: silent, configVars: {} }, trigger)).data.accountSyncRequest;
};

// Run 9: the Account Sync request of run 1, with a new account name.
const renamed = (request) => ({
  ...request,
  dataPayload: { ...request.dataPayload, account: { ...request.dataPayload.account, name: 'Acme Test Inc. (renamed)' } },
});

// The body the router posts to Invoice Posted: account ACCT-<account>, invoice INV-ID-<invoice> / INV-TEST-<invoice>.
function invoicePosted(account, invoice) {
  const b = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  b.entityId = `INV-ID-${invoice}`;
  b.account.id = `ACCT-${account}`;
  b.dataPayload.account.id = `ACCT-${account}`;
  b.dataPayload.invoice.invoiceNumber = `INV-TEST-${invoice}`;
  b.dataPayload.entity.entityId = 'ENT-WNKGYB2'; // DealHub DEV's ENT-1, mapped to Rillet US in the test config
  for (const line of b.dataPayload.invoice.invoiceItems) line.id = `${line.id}-${invoice}`;
  return b;
}

function withSku(b, sku) {
  for (const product of Object.values(b.dataPayload.products)) product.sku = sku;
  return b;
}

// The real Payment Sync event's shape (fixtures/payment-sync.json) on a synced Rillet invoice of DEV entity ENT-1.
function paymentSync(run, tag, { rilletId, invoice, amount }) {
  const id = String(rilletId ?? '').trim();
  const number = String(invoice ?? '').trim();
  if (!id || !number) throw new Error('runs 11-13 need --rillet-id <Rillet invoice id> and --invoice <invoice number>');
  const value = Number(amount);
  if (!(value > 0)) throw new Error('runs 11-13 need --amount <a positive number>');
  const b = JSON.parse(readFileSync(new URL('./fixtures/payment-sync.json', import.meta.url), 'utf8'));
  const { payment, settlementApplication: application, invoiceSyncData } = b.dataPayload;
  b.entityId = payment.paymentId = application.paymentId = `PAY-TEST-${tag}`;
  application.id = `APP-${tag}`;
  application.entityId = 'ENT-WNKGYB2'; // DealHub DEV's ENT-1, mapped in the test config
  application.invoiceNumber = invoiceSyncData.objectId = invoiceSyncData.erpExternalId = number;
  invoiceSyncData.erpInternalId = id;
  payment.amount = application.amount = run === 13 ? 999999 : value;
  if (run === 12) payment.currencyCode = 'EUR';
  return b;
}

function withoutFirstAmount(b) {
  delete b.dataPayload.invoice.invoiceItems[0].amount;
  return b;
}

// The body the router posts to Dealhub Callback after run 3 (Subskribe Generic Router shape).
function callback(tag, rilletId = '<Rillet invoice id>') {
  return {
    payload: { customerExternalId: 'TENANT-0001', status: 'SUCCESS', internalId: rilletId, externalId: `INV-TEST-${tag}` },
    entityId: `INV-ID-${tag}`,
    entity: 'INVOICE',
    flowName: 'Invoice Posted',
    status: 'SUCCESS',
    entityType: 'invoice',
  };
}

const USAGE = `usage: mocked-runs.mjs <run 1-13> [--tag <N>] [--rillet-id <id>] [--invoice <number>] [--amount <n>]
       mocked-runs.mjs --list
Prints a mocked run's trigger body (JSON) on stdout, its flow and what to check on stderr.
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes('--help')) {
    process.stdout.write(USAGE);
  } else if (args.includes('--list')) {
    for (const r of RUNS) process.stdout.write(`${r.run}  ${r.flow.padEnd(22)} ${r.title}\n   check: ${r.check}\n`);
  } else {
    const run = Number(args[0]);
    try {
      const out = await body(run, { tag: flag('--tag'), rilletId: flag('--rillet-id'), invoice: flag('--invoice'), amount: flag('--amount') });
      const r = RUNS.find((x) => x.run === run);
      process.stderr.write(`run ${run}: flow "${r.flow}" (${r.title})\ncheck: ${r.check.replaceAll('<tag>', flag('--tag') ?? '<tag>')}\n`);
      process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    } catch (err) {
      process.stderr.write(`${err.message}\n${USAGE}`);
      process.exit(2);
    }
  }
}
