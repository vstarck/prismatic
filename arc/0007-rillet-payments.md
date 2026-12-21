---
id: 0007
title: Rillet payments ⇄ DealHub
status: active
started: 2026-11-19
finished:
depends_on: [0005]
---

# 0007. Rillet payments ⇄ DealHub

Client request (2026-11-18), in this order: (1) a payment captured in Rillet is reflected in DealHub;
(2) a payment recorded in DealHub is sent to Rillet. PRD stories 12 and 11. Builds on the Rillet MVP (arc 0005):
invoices are created in Rillet as `REVENUE_RECOGNITION_ONLY`, with the DealHub invoice number as `CUSTOMER_CUSTOM` reference.

## Goal
A payment recorded on a synced invoice in either system shows up on
the matching invoice in the other, once, without echoing back.

## Out of scope
Refunds, credit memos and their payments, payment deletions/edits after sync, multi-invoice payments,
FX (cross-currency) payments.

## Exit criteria
- [x] Rillet → DealHub: a payment recorded in Rillet on a synced invoice appears on the DealHub invoice (end-to-end, DEV; 2026-11-26)
- [x] DealHub → Rillet: a payment recorded in DealHub appears on the Rillet invoice (end-to-end, DEV; 2026-12-09, PAY-2GEJ9QN2)
- [ ] Re-sent events and retries create no duplicate payments, in either direction
- [ ] A payment synced one way does not come back the other way (no echo)
- [ ] Mapping and dedup rules tested (`npm test`), build sheet and importable YAML committed

## Tasks

### Phase 0: blockers (decide the design)
- [x] **Spike: payments on a `REVENUE_RECOGNITION_ONLY` invoice** (one approved sandbox write, 2026-11-19): accepted
      (`200`, payment `UNCLEARED`); invoice `UNPAID` → `PARTIALLY_PAID`, `amount_due` reduced by the payment, invoice
      `updated_at` moves with it. Still unknown: how a payment clears. Details: `docs/apps/rillet.md`, Invoice payments
- [x] Rillet → DealHub mechanism: webhook `invoice-payment-updated` (sends the *invoice*, not the payment; re-read
      `GET /invoices/{id}/payments`; HMAC check in a code step; max 5 webhooks per org) vs polling
      `GET /invoice-payments?updated.gt=…` (descending, page to the end, move the watermark last).
      **Recommendation: polling, one scheduled flow per instance, modelled on NetSuite's "Process Payments NS"** (the
      PRD's default). Rillet webhooks are per organization, so unlike Xero (one URL per app) no central webhook router
      would be needed; the webhook can come later as an accelerator. See *Findings* and *Polling rate*.
      **Decided by the client (2026-11-19): webhook.** Their words: NetSuite polls only because it has no webhooks;
      "if system supports proper webhook setup we should follow that as first priority", "scheduler proved to be more
      problematic in the past". Polling notes below stay as background. Consequences: *Webhook design inputs*
- [x] DealHub side of (1): `POST /prismatic/syncPayment`, after `POST /prismatic/getPaymentsByInvoiceInternalId`
      (Xero and NetSuite use them; `docs/apps/dealhub-billy.md`, ERP payments). Not `createPaymentErp`. DealHub's devs own
      the endpoints and will make reasonable changes (maintainer, 2026-11-19): see *Requirements for DealHub*
- [ ] DealHub side of (2): event "Payment Sync" (flow name; `dataPayload.payment`, `dataPayload.invoiceSyncData.erpInternalId`),
      from the Xero and NetSuite code. Still needed: a real sample
- [ ] Dedup: Rillet payments have no external reference and no idempotency parameter. **Proposal:** the identity is the
      Rillet payment id, stored in DealHub as `paymentInternalId` (as Xero and NetSuite do); skip it when DealHub has it;
      `syncPayment` idempotent on it (R1). NetSuite's second marker (writing back onto the ERP payment) isn't possible:
      a Rillet payment takes only amount, date and account
- [ ] Echo: how a payment written by us is recognised when it comes back (Rillet webhook after our POST; DealHub event after our call).
      **Proposal:** Rillet → DealHub: DealHub sends no "Payment Sync" for a payment `syncPayment` created (R4).
      DealHub → Rillet: the Rillet webhook our own POST triggers can't be told apart in Prismatic (flow state is
      written only at the end of an execution, too late: 2026-11-20), so DealHub links the incoming payment to its
      in-flight one instead of creating a second (R7)
- [ ] `account_code` (required on Rillet payments): a bank account's code (`GET /bank-accounts`); each bank account has
      one subsidiary and one currency, so the code depends on both. Config var per subsidiary/currency, or per payment method?

### Phase 1: Rillet → DealHub
- [x] Component: Get Invoice (`GET /invoices/{id}` → `{ found, invoice }`, 404 → `found: false`; design
      `docs/superpowers/specs/2026-11-20-rillet-get-invoice-design.md`). Published as `rillet` v8 to DEV (component fd33527, 2026-11-20)
- [x] Component: List Invoice Payments (`GET /invoices/{id}/payments` → `{ payments }`; an unknown invoice gives
      200 `[]`, not 404: check with Get Invoice first; a 404 throws). v9 had a `found` flag; dropped in component 9612efe
      (2026-11-23), published as `rillet` v10 to DEV
- [x] Spike: capture a real delivery (done 2026-11-23: `docs/apps/rillet.md`, Webhooks, Observed). Scratch integration `integrations/rillet-webhook-capture/` (DealHub DEV, maintainer
      2026-11-23); runbook in its README. Events fired by the maintainer in Rillet's UI (payment, then its deletion)
- [x] Webhook signature check (code step or component trigger; key handling settled by the webhook spike)
- [x] Flow, steps, tests, YAML; mocked runs; end-to-end with DealHub (2026-11-26, deployed DEV instance)
- [x] Fix: a payment refused by DealHub poisons the later ones in the same run (2026-11-30). Fixed on main
      (`6057dc7`, `5502559`): Sync Payment re-reads DealHub before each payment. v12, verified on the DEV instance 2026-11-30. `get-missing-payments.cjs`
      computes every `invoice_balance` up front, assuming the earlier ones succeed; after a refusal the next gets a wrong
      balance (seen: 400 `invoice_balance cannot be negative`). Proposal: re-read DealHub's payments before each
      `syncPayment` (one extra call per missing payment)
- [ ] PRD Story 12: raise `PAYMENT_REMOVED_IN_ERP` / `PAYMENT_CHANGED_IN_ERP` visibly (today a log warning); needs a
      DealHub endpoint or the error email. Deprioritized (client, 2026-11-30): deleting payments in Rillet is not supported
      and should not happen; the log warning stays
- [ ] Balance and settlement types (2026-12-02): `getPaymentsByInvoiceInternalId` lists settlements with
      `applicationType` PAYMENT|VOID_PAYMENT|CREDIT|UNAPPLY_CREDIT (DealHub schema). Sync Payment subtracts every
      listed amount; if VOID_PAYMENT/UNAPPLY_CREDIT amounts are positive the balance comes out too low and every later
      payment gets 409. Check the sign on DEV (a void or an unapplied credit), then count by type if needed
- [ ] PRD Story 12: retry a refused payment only when DealHub's balance changed (today: every webhook for that invoice)
- [ ] PRD review (2026-12-01): refuse a negative Rillet payment amount (Get Missing Payments' pattern allows `-`); an
      alert when Rillet disables the webhook after repeated failed deliveries (today payments just stop)

### Phase 2: DealHub → Rillet
- [ ] Payload from DealHub's schema (`GET /prismatic/schema?object=PAYMENT`, 2026-12-02; `docs/apps/dealhub-billy.md`):
      Payment (state enum: send only successful states), SettlementApplication (the amount applied to this invoice,
      `entityId` → subsidiary mapping), InvoiceSyncData.erpInternalId (the Rillet invoice), AccountSyncData. No bank
      account or provider field: the cash account comes from our mapping. Envelope and triggering states still unknown
- [ ] Design inputs from the PRD review (2026-12-01): the Idempotency Key needs a version or attempt part (a resync
      after a manual deletion would otherwise replay the deleted payment within 24 h); round to the currency's
      decimals; DealHub timestamp → date in the tenant's timezone (a closed accounting period untested); cash account by
      currency and subsidiary (Rillet accepts a wrong one); Rillet's typed refusals → PRD reasons, never retried; a
      Delete Invoice Payment action for voids (Rillet's error on a cleared payment untested); the 1¢ rule (TARGET Q28)
- [x] Component: Create Invoice Payment (`POST /invoices/{id}/payments`). Built 2026-11-26 (DealHub `b9e043c`, live test
      `ba9c53c`; design `docs/superpowers/specs/2026-11-26-rillet-create-invoice-payment-design.md`). Published as `rillet` v14 to DEV
      (v13 shipped without it: missing from the builder surface); live-tested 2026-11-27
- [x] Component: Create Invoice Payment takes an Idempotency Key (sent as the `Idempotency-Key` header, honoured by
      Rillet: 2026-12-01), e.g. a UUID from the DealHub payment id, so a retried Payment Sync creates no second payment
      Built 2026-12-01 (DealHub `60b66c9`, `c8d7c56`, `19686a3`; design
      `docs/superpowers/specs/2026-12-01-rillet-payment-idempotency-key-design.md`): input + header, the client retries a
      keyed POST on 5xx, dropped connection and 409 (not on timeout). Published as `rillet` v15 to DEV (2026-12-01);
      live write test passed (same key twice → one payment)
- [ ] Flow, steps, tests, YAML; mocked runs; end-to-end with DealHub
- [x] Capture a real "Payment Sync" event: placeholder flow built 2026-12-08 (design `2026-12-08-rillet-payment-sync-placeholder-design.md`); scope outbound only (DealHub: bidirectional not a concern). Captured 2026-12-08 from DealHub's Campfire instance (`docs/apps/dealhub-billy.md`)
- [ ] Design inputs from DealHub's Campfire Payment Sync (review 2026-12-08; its payload paths are guesses, not a real event): checks before writing (invoice voided, currency mismatch, amount above Rillet's `amount_due`, `payment.state` successful only); book the amount applied to this invoice (SettlementApplication), not the whole payment; a deterministic per-DealHub-payment marker looked up before creating (Rillet payments take none: our Idempotency Key covers retries within its window); never a "first bank account" fallback
- [ ] Phase 2 design approved 2026-12-08 (`docs/superpowers/specs/2026-12-08-rillet-outbound-payments-design.md`): one direction per instance ("Payment Sync" None / Outbound / Inbound, default None), cash account per subsidiary (Rillet Bank Account column). Component part built (rillet v23 Subsidiary Mapping, DealHub `316da76`, `acc042c`): publish, then the integration plan
- [ ] Integration part built (plan `2026-12-08-rillet-outbound-payments-integration.md`): direction setting, Subsidiaries form from v23 (entities typed: the spike showed a hidden string var can't feed the form), Payment Sync flow; mocked runs 11–13. Released as v33 (2026-12-08; designer runs 11–13 passed). Outbound end to end on the instance 2026-12-09 (PAY-2GEJ9QN2)

## Findings (2026-11-19)
Sources: PRD stories 11–14, the sandbox spike (`docs/apps/rillet.md`, Invoice payments), DealHub's Xero and NetSuite code
(`docs/apps/dealhub-billy.md`, ERP payments).
- Payments work on `REVENUE_RECOGNITION_ONLY` invoices (PRD open item 1, answered by the spike): tell DealHub.
- A payment created through the API is `UNCLEARED`. The PRD ingests only successful payments unless "Ingest uncleared
  payments" is on, so with the toggle off, payments recorded in Rillet reach DealHub only once cleared (how: unknown).
- PRD: "Rillet keeps an idempotency key for 24 hours", "Idempotency-Key on each POST": not in the spec; payments have
  no idempotency parameter.
- PRD lost-callback check (same amount and date = same payment) would merge two real partial payments of the same
  amount on one day: a backstop at most.
- Polling can't see a deleted payment (no tombstone), so PRD's `PAYMENT_REMOVED_IN_ERP` needs the webhook.
- The cash account (`account_code`) depends on subsidiary and currency, not only on provider and type (PRD).
- Arc scope leaves out the PRD's outbound void (delete an uncleared Rillet payment) and the logging of later edits:
  a conscious gap, to confirm.
- Amounts come back normalized (`"100.00"` → `"100"`): compare as numbers. Paid = `total − amount_due`.
- Don't copy from Xero: delete-on-failure, logging secrets, answering the webhook only after the work, picking the
  first bank account.

## Polling rate (proposal)
- An idle run makes 1 Rillet call (`GET /invoice-payments?updated.gt=…`) and no DealHub call. Rillet's limit (600/min per
  key in production) doesn't constrain any interval; Prismatic compute (GB-seconds) does.
- Per instance per month: 1 min = 43,200 runs, 5 min = 8,640, 15 min = 2,880, 60 min = 720. At an estimated 1–2 s per
  idle run at 1 GB (not measured), 15 min ≈ 3k–6k GB-s; 1 min costs about 15 times that. DealHub's price per GB-s: unknown.
- Latency matters less than it looks: Rillet payments are `UNCLEARED` until bank reconciliation, and by the PRD's
  default only successful payments are ingested, so reconciliation (often days) sets the delay unless the customer
  turns on "Ingest uncleared payments".
- Proposal: a Schedule config var (PRD story 1 has a polling interval), default 15 min, 5 min allowed; below that, the
  webhook. Singleton executions on; the watermark moves only at the end of a complete run, with a few minutes of
  overlap (the DealHub check absorbs repeats). YAML keys for the schedule binding and singleton: UNVERIFIED.

## Webhook design inputs (2026-11-19)
From `docs/apps/rillet.md` (Webhooks) and the Xero review; to turn into a design.
- One webhook per customer's Rillet org, pointing at that instance's flow URL: no central router (Rillet webhooks are
  per org, unlike Xero's one URL per app). Set up by hand in Rillet's dashboard (no API), max 5 per org; Rillet generates
  the token, which goes into a config var on the instance.
- Signature: Prismatic's HMAC trigger can't verify Rillet's (it signs `timestamp.id.entity.event.body`); verify in a code
  step from the raw body, constant-time, never log the token. Guide and spec disagree on the key handling: settle with
  a real delivery.
- `invoice-payment-updated` sends the invoice, not the payment: re-read `GET /invoices/{id}/payments` and sync what
  DealHub lacks (as Xero does). Each event then repairs that whole invoice.
- Asynchronous flow (Rillet waits 30 s); dedup on `X-Rillet-Id`.
- Missed deliveries: Rillet retries (3 × 5 groups) then marks the webhook failed. A later event on the same invoice
  repairs it; a manual resync covers the rest. The main weakness of webhooks: keep a recovery path.
- Echo: our own outbound payments come back as events right away (the race Xero likely has). **Not solvable with
  Prismatic state** (corrected 2026-11-20): flow/cross-flow state is loaded at execution start and written only at the
  end of a successful execution, whole, last writer wins, so the webhook execution our POST triggers starts before the
  outbound execution writes the id. Only DealHub knows a payment is in flight: requirement R7.
- Deletions are visible (unlike polling): PRD's `PAYMENT_REMOVED_IN_ERP` becomes possible.
- Where: a "Rillet Webhook" flow inside the Rillet integration; every instance gets its own URL (endpoint type
  `flow_specific`), registered in that customer's Rillet org. No separate router integration. **Decided (client,
  2026-11-23): in-instance, one webhook URL per instance**, see *Webhook entry point*.
- Security: Rillet probably can't send Prismatic's `Api-Key` header (spike: check custom headers), so the flow runs
  without a Prismatic key and the HMAC check is the guard, as Prismatic's docs recommend. The check comes first, fails
  closed on an empty token, compares in constant time, accepts any of the comma-separated signatures (rotation), rejects
  stale timestamps, dedups `X-Rillet-Id`, never logs token, signatures or a rejected body. The payload is only a hint:
  re-read payments from Rillet, act only on invoices with our `CUSTOMER_CUSTOM` reference. Residual risk (accepted by the
  maintainer, 2026-11-19): a flood of requests still starts executions (cost, org-wide concurrency). Stricter than DealHub's
  integrations, where only Xero and QuickBooks verify signatures (`docs/apps/dealhub-billy.md`, inbound webhook security).
- Still open: whether the instance's webhook URL survives an integration version update. Check on the first DEV
  deployment of the real flow (maintainer, 2026-11-23).
- Constraint (maintainer, 2026-11-19): DealHub's way first; harden within their patterns. ~~Open: a flow inside the Rillet
  integration vs a Xero-style separate "Rillet - Webhooks" integration.~~ Decided: inside the instance (client, 2026-11-23).
- Local vs singleton (2026-11-20). Same in both: the outbound flow ("Payment Sync" router event → Rillet instance), the
  inbound processing (in the instance either way: it holds the Rillet and Billy connections), the signature code, the
  per-customer webhook registration and token. Singleton only: Rillet's webhook headers carry no organization id (body =
  the invoice), so the customer would have to be in the URL (`?customer=…`), i.e. per-customer URLs anyway; it needs
  every customer's token (copied, or looked up with an org-wide API key), a second integration and a hop; one failure
  hits all customers. Its one advantage: a URL that never changes, which matters only if instance flow URLs change on
  version updates (spike). Recommendation: both directions inside the Rillet instance.
- Next: a spike with a real delivery: register a sandbox webhook (Rillet admin UI) pointing at a scratch Prismatic flow
  that only records headers and body (needs approval: a sandbox setting change plus one payment event).

## Webhook entry point (decided 2026-11-23)
Client (daily, via the maintainer): in-instance, not a singleton; **one webhook URL per instance**, so a customer
registers one Rillet webhook (one URL, one token) for every event we handle. Maintainer chose option A:
- One "Rillet Webhook" flow is the instance's only Rillet entry point. It verifies the signature once, then handles
  the event by `X-Rillet-Entity`/`X-Rillet-Event`: inline while payments are the only event (`INVOICE`/`PAYMENT_UPDATED`),
  dispatching to other flows (cross-flow Invoke Flow, DealHub's "Integration Router" pattern) when invoices or customers
  follow. Unknown events: acknowledged and ignored.
- Rejected: option B, Prismatic's `instance_specific` endpoint type with a preprocess flow. It is integration-wide, so it
  would change how the Subskribe Generic Router reaches "Invoice Posted" and the other flows (it looks up each flow's own
  URL; whether those survive is UNVERIFIED), and its YAML keys are unknown (designer only).

## Question for the client
For Rillet → DealHub payments we can either poll each customer's Rillet on a schedule (like your NetSuite sync: no setup
in Rillet, default every 15 min, configurable) or use Rillet's webhook (near real time, but each customer registers our
URL in their own Rillet settings; no central router like Xero's is needed). Given your Xero and NetSuite experience,
which do you prefer, and what delay do your customers expect?

## Requirements for DealHub
Send to DealHub's developers (maintainer: they will make reasonable changes). R1–R8; R1 is the key one.
- R1 `syncPayment` is idempotent on (`invoiceInternalId`, `internalId`): a known Rillet payment id returns the existing
  DealHub payment and creates nothing.
- R2 `syncPayment` returns JSON with the DealHub payment id (today: a text body).
- R3 an amount above the balance plus one cent is rejected with a typed reason (`AMOUNT_MISMATCH`, PRD). Partly met
  (2026-11-30): DealHub refuses it with 400 `amount exceeds remaining balance`, untyped; tolerance untested.
- R4 no "Payment Sync" event for a payment that `syncPayment` created (echo).
- R5 a real "Payment Sync" payload sample, and the payment fields it guarantees (amount, currency, date, method).
- R7 echo: when `syncPayment` comes for an invoice that has a DealHub payment already sent to the ERP and not yet
  linked (same amount, no ERP id), link that payment to the incoming `internalId` instead of creating a new one.
- R6 confirm `getPaymentsByInvoiceInternalId` lists both ERP-created payments and payments we pushed to the ERP, with
  `paymentInternalId` set.
- R8 (optional, later; Phase 1 design 2026-11-23): a manual "Update Invoice Payments" router event for an invoice (e.g.
  its ERP internal id in `dataPayload`, as in their "Payment Sync"). We add the router input and a defined result for
  every stop path (not found, not ours) when they define it.

## Open questions
- ~~Can payments be recorded on `REVENUE_RECOGNITION_ONLY` invoices at all?~~ Yes (spike, 2026-11-19).
- Partial payments: allowed both ways? Overpayments? Rillet → DealHub: DealHub refuses them (400, 2026-11-30). Rillet's
  side: to test.
- Which side wins if the same payment is entered in both systems by hand?
- Is the Rillet webhook allowed in the client's org (5 per org; who configures it, where does the token live)?
  Partly answered (client, 2026-11-23): one webhook per customer org. Who configures it: still open. The token goes in the
  Rillet Connection's Webhook Token (our design, not the client's answer).
- DealHub: can a synced payment be updated (a second `syncPayment` with the same `internalId`, or another endpoint)?
  Rillet allows editing an `UNCLEARED` payment; today "Update Invoice Payments" only logs the amount drift.
- DealHub: is `syncPayment`'s `invoice_balance` informational, or does the backend check it (e.g. R3)? Xero sends the
  balance before the payment (current due + this payment, the same base for every payment of a run); we send it in
  order (current due + this and every later missing payment). Same value when one payment is missing.
  Observed 2026-11-25: after PAY-ZNBGZ1PQ ($1 on a $1,000 invoice; that run's only missing payment, Rillet `amount_due` 999, so we sent `invoice_balance` 1000), DealHub
  shows INV-000001 Partial, Payments & Credits -$1.00, Balance Due $999.00. So DealHub doesn't store our value as the
  new balance; whether it ignores it or reads it as the balance before the payment is still open.
  **Answered 2026-11-26:** DealHub checks it. After the maintainer removed a $992 payment in Rillet, `syncPayment` for
  `01a2182b-…` answered 409 "Invoice balance amount has been updated, please refresh first.": `invoice_balance` must equal
  DealHub's current balance (an optimistic lock). Ours comes from Rillet's `amount_due`, so it breaks whenever Rillet and
  DealHub disagree on other payments (a payment removed or edited in Rillet stays in DealHub).

## Log
- 2026-11-18: Planned at the client's request (Rillet → DealHub first, then DealHub → Rillet). Goal, scope and exit
  criteria drafted as proposals for the maintainer. Starting facts are in `docs/apps/rillet.md` (Invoice payments,
  Webhooks) and `docs/apps/dealhub-billy.md` (`createPayment`); TARGET.md Q4 and Q12.
- 2026-11-19: Maintainer approved the goal, scope and exit criteria as proposed, and one sandbox write for the spike;
  arc active. Spike done: a 100.00 USD payment (account `11111`, Mercury Checking US) on INV-TEST-1 (`0995bf9b-…`,
  `REVENUE_RECOGNITION_ONLY`, 1304.25) was accepted as `UNCLEARED`; the invoice went `PARTIALLY_PAID`, `amount_due`
  1204.25; the payment shows in both list endpoints. The arc's design can go ahead. Payment left in the sandbox.
- 2026-11-19: Reviewed DealHub's payment code (Xero webhooks + Process Webhook + Payment Sync, NetSuite Process Payments NS):
  the DealHub side of both directions exists (`syncPayment`, `getPaymentsByInvoiceInternalId`, event "Payment Sync").
  Maintainer: DealHub's devs own those endpoints and will make reasonable changes; requirements R1–R6 drafted. Recommended
  polling per instance (NetSuite's model); dedup and echo proposals in Phase 0. Security issues found in Xero webhooks
  (committed API key, logged token) to report.
- 2026-11-19: Polling rate worked out (15 min default proposed, 5 min allowed; *Polling rate*). Maintainer is still
  deciding and will raise polling vs webhook with the client, who runs both today (*Question for the client*).
- 2026-11-19: Client decided: webhooks for Rillet → DealHub ("scheduler proved to be more problematic in the past").
  Webhook design inputs recorded; next is a spike capturing a real Rillet webhook delivery.
- 2026-11-19: Maintainer: follow DealHub's way, secure as much as possible within it. Open: webhook flow in the
  integration (recommended) vs Xero-style router integration.
- 2026-11-20: Compared local (flow in the instance) vs singleton router for the Rillet webhook: recommended local.
  Corrected the echo proposal (Prismatic state can't close the race); added R7 for DealHub.
- 2026-11-20: Get Invoice added to the `rillet` component (DealHub commits 1c59f93, fd33527; builder surface + probe).
  Maintainer chose `found: false` on 404 (DealHub branches on conditions). Fresh review: ids `.`/`..` now rejected.
  Live read-only tests pass. To do: push DEV-51920, publish `rillet` v8.
- 2026-11-20: `rillet` v8 published to DEV (maintainer); record = live v8 (fd33527).
- 2026-11-20: List Invoice Payments added to the component (1b4247a); Get Invoice now shares the id check. Live:
  an unknown invoice id gives 200 `[]` on the payments endpoint (not 404). Open for the maintainer: drop the `found`
  flag on this action? To do: push DEV-51920, publish `rillet` v9.
- 2026-11-23: `rillet` v9 published to DEV (maintainer, 2026-11-20); record = live v9 (1b4247a). It ships with
  `found`; no flow reads it yet, so dropping it is free until Phase 1's flow does (the builder's surface
  tracks inputs only, so it wouldn't flag the change).
- 2026-11-23: Webhook spike prepared. Maintainer: capture flow in DealHub DEV (not the DaCodes sandbox); the maintainer
  fires the events in Rillet's UI (record a payment on INV-TEST-1, then delete it), so no API writes. Scratch
  integration with one code step that tries the four signature recipes and reports only which matched; `npm test`,
  `iview check` and `prism integrations validate-yaml` (DEV) pass.
- 2026-11-23: Maintainer chose to drop `found` from List Invoice Payments (it said `true` for unknown invoices): result
  `{ payments }`, a 404 throws (component 9612efe, probe updated). No flow used it. To do: push DEV-51920, publish v10.
- 2026-11-23: `rillet` v10 published to DEV (maintainer); record = live v10 (9612efe).
- 2026-11-23: Scratch capture integration imported into DEV (maintainer's go); curl smoke test: a code step gets the
  exact raw JSON bytes as `rawBody.data` (Buffer), custom header names arrive lowercased. Next: the maintainer registers
  the Rillet webhook (test URL; `invoice-payment-updated` + `invoice-updated`), sets the token, records and deletes a payment.
- 2026-11-23: Real delivery captured (1.00 payment on INV-TEST-1): `INVOICE`/`PAYMENT_UPDATED`, ISO timestamp, signature =
  Base64 HMAC-SHA256 keyed by the **Base64-decoded** token over `timestamp.id.entity.event.rawBody`; body = the invoice;
  no `invoice-updated` delivery. Also a browser GET hit the open URL and ran the flow: the real flow must reject
  unsigned requests first. Details: `docs/apps/rillet.md` (Webhooks, Observed). Deletion still to test.
- 2026-11-23: Deleting the payment fired the same `INVOICE`/`PAYMENT_UPDATED` (body = invoice, `amount_due` back to
  1204.25): add and delete look alike, so the flow re-reads payments and compares with DealHub. A Rillet payment
  missing from the list = deleted in Rillet (PRD's `PAYMENT_REMOVED_IN_ERP`; deletions after sync are out of scope:
  decide whether to log them). Spike done; still open: the URL surviving a version update (needs a deployed instance).
- 2026-11-23: Client approved the in-instance approach and asked for one webhook URL per instance (easier customer setup).
  Maintainer chose option A, one "Rillet Webhook" entry flow (see *Webhook entry point*); not Prismatic's
  instance-specific endpoint type. Echo task line updated to R7 (was the dropped flow-state proposal).
- 2026-11-23: Phase 1 design approved (`docs/superpowers/specs/2026-11-23-rillet-payments-webhook-design.md`) and
  planned (`docs/superpowers/plans/2026-11-23-rillet-payments-webhook.md`). Builder: probe `prepare` hook (a trigger
  probe signs its payload with the canary). Component v11 ready for publish (DealHub `abe8ed7`): trigger
  `rilletWebhook` and the connection's optional Webhook Token; `builder check rillet` passes.
- 2026-11-23: Consistency checks added (maintainer): an invoice the connection can't find fails the run (signed event ⇒
  the connection and the webhook are on different Rillet orgs or environments), and a synced payment whose amount
  changed in Rillet is logged. No body-vs-API comparison: it would fail on normal timing differences.
- 2026-11-23: Designer round-trip (scratch "DEV – Rillet Webhook Capture", rillet v11): trigger keys = the generator's;
  FIFO = flow `queueConfig { singletonExecutions: false, usesFifoQueue: true }`. Rejections answer HTTP 400 with the
  reason (the trigger runs in the request, even on an async flow); the execution shows no signature or raw body; the
  invoked flow saw only the verified event. Invoke Flow is an HTTP POST to the callee's URL. **FIFO is not enforced in
  the test instance** (direct calls ran in parallel too), so whether invoked runs queue moves to the DEV instance
  (plan Task 11/12). Cards: generated YAML (`rillet.yml`, `rillet-webhook-capture.yml`) now excluded as evidence.
- 2026-11-23: `rillet.yml` (Phase 1) imported over DEV "Rillet" (`--replace`, maintainer-approved; backup = the committed
  `rillet-export.yml`, unchanged in DEV); re-export parses identical. Test runs: run 8 fails at Check Invoice with the
  misconfiguration message (as designed); a signed delivery is refused 400 "no webhook token" (test config has none yet:
  fail closed); run 7 on INV-000001 (`47c0c27d-…`) passes every Rillet step, then **DealHub answers HTTP 501 to
  `getPaymentsByInvoiceInternalId`** (Billy connection of the test instance). Asked the maintainer / DealHub.
- 2026-11-23: `payment_date` = the Rillet date at noon UTC (was midnight: shows the day before in the Americas).
- 2026-11-23: Code blocks reworked for DealHub's developers (maintainer): steps ship as written, comments only where
  they give needed context (headers ≤ 3 lines; replaces the 2026-11-18 stripping rule); the new flow uses DealHub's
  `shouldContinue` / snake_case `reason`; Sync Payment builds the syncPayment body as Xero's does; Xero's
  `buildHmacHeaders` shape; success logs with counts and ids. Same values sent; needs a re-import into DEV.
- 2026-11-23: Reworked `rillet.yml` re-imported into DEV (`--replace`, approved; backup `c67487b` = DEV before).
  Re-export parses identical; test URLs unchanged by the re-import. Run 7 smoke test: every Rillet step passes with
  the reworked code, DealHub still answers 501 (waiting on their team).
- 2026-11-24: The 501 had two causes on DealHub's side of the setup, not in the endpoint: the Billy connection's Test
  Runner credentials (used by designer runs) had the wrong `baseUrl`/`tenantId`, corrected by the maintainer, and the
  feature was off for the tenant, enabled by the client. A signed `getPaymentsByInvoiceInternalId` for INV-000001
  now answers `200 []`. Phase 1 is unblocked; the DealHub message keeps the other questions.
- 2026-11-25: First payments in DealHub. `payment_bank_account_id` takes DealHub's own id (`BANK-…`), required by a
  DealHub flag (still on in the sandbox); interim config var `DealHub Bank Account Id` (TARGET Q22). A manual test
  created PAY-ZNBGZ1PQ for `01a20daf-…`; the next run skipped it (already in DealHub); with the config var set, the
  flow synced `01a212eb-…` (designer run 19:36:00). The next run (19:38:32) found 2 in DealHub, 0 missing. DealHub: PAY-ZNBGZ1PQ and PAY-Z4NZKX1G, Balance Due $998.00, equal to Rillet's `amount_due` 998. Still open: the success response body, `invoice_balance`
  semantics, DealHub's decision on the bank account requirement.
- 2026-11-26: End to end on the deployed DEV instance (v8, rilletdemo_q2r): a payment recorded in Rillet reached DealHub through
  the Rillet webhook, signature checked, and Update Invoice Payments. A wrong Webhook Token got 5 BAD_SIGNATURE deliveries within
  about 6 s (Rillet's quick retries), then nothing until the next event; that run synced both missing payments (INV-000001: 4 in
  DealHub). Webhook Token was hidden in the wizard until v8 (connection inputs). Next: the parallel replay (FIFO).
- 2026-11-26: v9 (DealHub-side `invoice_balance`, after the 409 "refresh first" from a payment deleted in Rillet). The parallel
  replay to the deployed instance confirmed FIFO: the second Update Invoice Payments run was queued, resumed after the first
  ended, and found 0 missing; the first synced the two payments the 409 had blocked.
- 2026-11-26: Final whole-branch review (fresh reviewer, both repos): ready to merge with fixes; no Critical; one Important
  (DealHub payments of any status count in the balance) taken to DealHub as a question; Minors deferred (ledger).
- 2026-11-26: `feat/rillet-payments-webhook` merged to main locally (fast-forward to `b7229f5`; suite on main 321 pass,
  1 skipped). The maintainer pushes DealHub's `DEV-51920`.
- 2026-11-26: Phase 2 started. Compared Xero's and NetSuite's "Payment Sync" (`docs/apps/dealhub-billy.md`): only those two
  implement it; NetSuite avoids duplicates and echo by writing DealHub's payment id onto its payment, which Rillet can't
  hold. Anchor first: rillet action Create Invoice Payment (inputs checked before the call, never retried on 5xx),
  built on `DEV-51920` (`b9e043c`, `ba9c53c`); final review ready to merge, 3 minors deferred (component ledger).
  Next: publish the component (maintainer); a real "Payment Sync" body (Invoice Posted executions, or a DealHub sandbox
  payment); the flow.
- 2026-11-27: Create Invoice Payment live test (rillet v14, test flow in "DEV Rillet ", designer runs by the maintainer;
  Rillet webhook paused so nothing reached the deployed instance or DealHub). Run 1, date `2026-11-27T00:00:00Z`:
  `VALIDATION_ERROR`, status null, no call. Run 2: payment `01a21e36-…` `UNCLEARED`, amount `"1"` USD, date
  `2026-11-27`, `account_code` 11111; INV-TEST-1 `amount_due` 1204.25 → 1203.25, invoice `updated_at` = the payment's
  (read-only GET). After re-enabling (maintainer): no new execution, so Rillet didn't deliver the event from the paused time (as far as seen).
- 2026-11-27: DealHub sandbox UI (maintainer): the payment button is disabled, titled "Payments are managed in the ERP for
  this tenant. New payments must be created there and sync in automatically." So the tenant has a mode where payments
  originate only in the ERP (Phase 1's direction) and nobody records one in DealHub: no "Payment Sync" can be triggered
  from the UI here. Inference (UNVERIFIED): a per-tenant setting choosing one payment direction; with it, a tenant runs
  only one direction, which would also remove the echo for that tenant. Questions to DealHub (TODO): the setting's name
  and whether it is either/or; can it be switched off on the sandbox to test Phase 2; do payments DealHub collects
  itself (card/ACH through its payment processing) still emit "Payment Sync" in that mode.
- 2026-11-27: The PRD (`stuff/integration.pdf`, git-ignored) explains the disabled button: the ERP V2 **payment direction**,
  a DealHub system setting (ERP Payment Integration overview), one of Outbound (DH → Rillet: the tenant collects in
  DealHub: Stripe card/ACH, payment links, manual offline entry), Inbound (Rillet → DH; "Manual payment entry is blocked
  when the direction is Inbound", Story 12) or Bidirectional (per account, or per invoice in an in-progress PRD; never both
  directions for one account or invoice, Story 13). "Prismatic reads it before each sync" (Part D; how: not said). Shown
  read-only in the wizard; a change after it is set is out of scope. So the sandbox tenant is on **Inbound**, Phase 1's
  direction; Phase 2 (Story 11) needs a tenant on Outbound or Bidirectional. Echo: in Outbound or Inbound only one
  direction runs; it matters only for Bidirectional, where DealHub routes each payment (Story 13 guards: no push of a
  payment from Rillet, no ingestion of a Rillet id already on a DealHub payment). PRD open item 8: the first customer's
  direction is still open (PerformYard, OpenAsset/Axomic).
- 2026-11-27: Instance lever `Payment Sync` (maintainer's idea: a local switch for testing, e.g. instead of pausing the
  Rillet webhook, which dropped the event): org-only picklist, default `As DealHub` (gates nothing), `Inbound only`,
  `Outbound only`, `Off`. Update Invoice Payments checks it in Get Input, before any call, and stops at Return Switched
  Off (200, logged); an unknown value fails the run. Payment Sync (Phase 2) will check it too and fail with the reason.
  Left for later (maintainer): a lever forgotten off stops syncing silently for Rillet → DealHub.
- 2026-11-27: v10 on the DEV instance; Payment Sync `Outbound only` trial (maintainer, 17:01:54): queued, resumed +4 s,
  Get Input → Inbound On (Else) → Return Switched Off, completed; nothing after it ran.
- 2026-11-30: Overpayment test (maintainer, DEV instance v11, Payment Sync `As DealHub`): $5 recorded in Rillet on
  INV-000001 (DealHub $2.00 due). The run first synced the `Outbound only` trial's $1 (left unsynced 2026-11-27; DealHub
  $2.00 → $1.00, 8 payments), then `syncPayment` for the $5 got **400 `amount exceeds remaining balance`**; run failed at
  Build Response, Rillet payment untouched. A second $5 failed the same way. So a correction done in Rillet by delete and
  re-create is refused by DealHub when the old payment leaves too little balance, and fails every later run on that
  invoice until fixed by hand. Cleanup: delete both $5 in Rillet (`01a22c80-…`, `01a22c85-…`).
- 2026-11-30: Second $5 in the same run → 400 `invoice_balance cannot be negative`: we sent 1 − 5 = −4, assuming the first
  $5 had synced. Bug in v9's up-front balances (task above). Xero (read from code, not run) re-reads each payment from
  Xero, so it avoids this only because it deletes the refused payment first; two valid payments arriving together cost
  one of them (409 → deleted in Xero). DealHub has no balance endpoint: "DealHub's balance" is Rillet `total` − DealHub's
  payments (assumes equal totals, no credits, every returned payment counts). Wished endpoints listed for DealHub (TODO).
- 2026-11-30: Client: "We do not support deleted payments in Rillet at this moment, it's not something that should
  happen." So a deletion after sync is out of scope by policy (Rillet still allows it on an uncleared payment): we keep
  the log warning and don't build `PAYMENT_REMOVED_IN_ERP`. The per-payment balance fix stays relevant: any refused
  payment (an overpayment, a currency DealHub rejects) used to make the later ones in the run fail too.
- 2026-11-30: v12 on the DEV instance, re-test on INV-000001 (DealHub $1.00 due; maintainer added $0.50 in Rillet). One run,
  ordered by id (same date): $5 `01a22c80-…` and $5 `01a22c85-…` → 400 `amount exceeds remaining balance` (the second no
  longer gets `invoice_balance cannot be negative`); $0.50 `01a22d03-…` synced after both refusals (v11 would have sent
  1 − 5 − 5 = −9). DealHub Balance Due $0.50. Run failed at Build Response naming the two $5, as designed.
- 2026-11-30: Bank account (TARGET Q22): DealHub has a List Bank Accounts endpoint on its roadmap; the maintainer asked
  for it as a `dealhub-billy` action. Until then every payment goes to the placeholder `DealHub Bank Account Id`.
- 2026-12-01: Rillet sandbox checks for Phase 2 (INV-TEST-1, approved; instance Payment Sync on Outbound only):
  overpayment by 1¢, EUR on a USD invoice and a non-bank `account_code` are refused with typed 400s; a USD payment on
  the UK/GBP bank account is accepted (Rillet doesn't match account to currency or subsidiary); the `Idempotency-Key`
  header is honoured on payments (same id twice). So DealHub → Rillet can map Rillet's refusals to PRD reasons
  (`AMOUNT_MISMATCH`, a currency reason, `CASH_ACCOUNT_NOT_MAPPED`) and dedup retries with the key; the cash account
  mapping must pick an account in the invoice's currency itself. Test payments deleted. Details: `docs/apps/rillet.md`.
- 2026-12-01: Create Invoice Payment: optional Idempotency Key built (DealHub `60b66c9`..`19686a3`), final review clean
  (2 minors deferred: retry tests don't assert the key is re-sent; live test header needs 2.00 due). Next: push, v15
  publish (approval), optional live write test.
- 2026-12-01: Pushed (maintainer), `rillet` v15 published to DEV from `19686a3` (approved; surface: + createInvoicePayment
  input idempotencyKey). Live write tests on INV-TEST-1 passed: 2 payments created (one per test, the keyed repeat
  made none), both deleted (204); invoice back to 1203.25 due.
- 2026-12-07: Sync payment failures on the instance: UK payments refused ("Payment bank account entity does not match
  invoice entity": the one configured account, Test1, belongs to ENT-1); getPaymentsByInvoiceInternalId 400 = an invoice
  DealHub doesn't know ("No synced Billy invoice found…": INV-TEST-1, or a payment before DealHub's callback linked it).
- 2026-12-07: v27 (unknown invoice: warn with DealHub's reason, Return Unknown Invoice), v28 (DealHub bank account per
  subsidiary on the Subsidiaries page; DHUK account `BANK-1X6X9NM` created by the maintainer; all UK payments synced),
  v29 (flow "Rillet Payments Sync", on-demand catch-up, `rillet` v21 List Payments Updated Since), v30 ("DealHub Bank
  Account Id" removed). Gap behind v29: webhook-only retries; PRD Story 12 and NetSuite poll. Phase 2 (schedule) open.
- 2026-12-09: Outbound end to end on the instance (v33, "Payment Sync" = Outbound, tenant switched by DealHub): DealHub
  payment PAY-2GEJ9QN2 ($1.00 USD, 2026-12-09, bank "DH UK - Default Account") on DH-UK0000000004 → Payment Sync run
  (12:59:15Z, 12 steps, SUCCESS: Get Invoice, List Banks, List Invoice Payments, Check Payment OK, not already recorded,
  Create Invoice Payment) → Rillet payment `01a25ae3-1099-…` ($1, 2026-12-09, UNCLEARED, account 11112 = the UK row's
  Rillet Bank Account); answer `{ id, tranId: <Rillet id>, message: "Success. … PARTIALLY_PAID." }`. Rillet's webhook
  for that write → Update Invoice Payments stopped at Return Switched Off (Inbound On → Else): no echo back to DealHub.
- 2026-12-09: Second outbound payment PAY-Q3TPPX7B ($3.33, DH-UK0000000004): same path (Payment Sync 12 steps; webhook
  → Update Invoice Payments stopped at the gate) → Rillet `01a25ae6-ccee-…` (account 11112, "Mercury Checking UK" in
  Rillet's UI). **DealHub side confirmed:** ERP Sync Status Success, ERP Internal ID = the Rillet payment id, message
  "Payment Sync run SUCCESSFULLY." (the router's text, not ours, as for invoices). Rillet shows $5.33 paid of $1,100.
  Each Payment Sync was followed ~1.5 min later by a 4-step "Dealhub Callback" run (the router's callback).
- 2026-12-21: Payment date clamp: `payment_date` = noon UTC of the Rillet date, or now when that is in the future
  (`sync-payment.cjs` `paymentDate`). Shipped in integration v42 (version id
  `SW50ZWdyYXRpb246YmUxZTBmNDMtYmZmYy00ODg3LTliZGMtNmZjYjk5M2UxYWY2`) with arc 0010's option C. Live check waits for
  the DEV sandbox.
