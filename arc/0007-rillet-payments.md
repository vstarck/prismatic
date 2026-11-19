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
- [ ] Rillet → DealHub: a payment recorded in Rillet on a synced invoice appears on the DealHub invoice (end-to-end, DEV)
- [ ] DealHub → Rillet: a payment recorded in DealHub appears on the Rillet invoice (end-to-end, DEV)
- [ ] Re-sent events and retries create no duplicate payments, in either direction
- [ ] A payment synced one way does not come back the other way (no echo)
- [ ] Mapping and dedup rules tested (`npm test`), build sheet and importable YAML committed

## Tasks

### Phase 0: blockers (decide the design)
- [x] **Spike: payments on a `REVENUE_RECOGNITION_ONLY` invoice** (one approved sandbox write, 2026-11-19): accepted
      (`200`, payment `UNCLEARED`); invoice `UNPAID` → `PARTIALLY_PAID`, `amount_due` reduced by the payment, invoice
      `updated_at` moves with it. Still unknown: how a payment clears. Details: `docs/apps/rillet.md`, Invoice payments
- [ ] Rillet → DealHub mechanism: webhook `invoice-payment-updated` (sends the *invoice*, not the payment; re-read
      `GET /invoices/{id}/payments`; HMAC check in a code step; max 5 webhooks per org) vs polling
      `GET /invoice-payments?updated.gt=…` (descending, page to the end, move the watermark last). Recommend one
- [ ] DealHub side of (1): which call records a payment on a DealHub invoice: `dealhub-billy` `createPayment`
      (`POST /createPaymentErp`) or `dealhubCallback` with entity PAYMENT? Contract and fields (ask DealHub)
- [ ] DealHub side of (2): which Subskribe router event carries a payment, its payload (real sample), its flow name
- [ ] Dedup: Rillet payments have no external reference and no idempotency parameter. Decide the payment identity
      (e.g. invoice + amount + date, or a DealHub payment id kept somewhere) and how a retry is detected
- [ ] Echo: how a payment written by us is recognised when it comes back (Rillet webhook after our POST; DealHub event after our call)
- [ ] `account_code` (required on Rillet payments): a bank account's code (`GET /bank-accounts`); each bank account has
      one subsidiary and one currency, so the code depends on both. Config var per subsidiary/currency, or per payment method?

### Phase 1: Rillet → DealHub
- [ ] Component: list payments of an invoice / list payments updated since (+ webhook verification if chosen)
- [ ] Flow, steps, tests, YAML; mocked runs; end-to-end with DealHub

### Phase 2: DealHub → Rillet
- [ ] Component: Create Invoice Payment (`POST /invoices/{id}/payments`)
- [ ] Flow, steps, tests, YAML; mocked runs; end-to-end with DealHub

## Open questions
- ~~Can payments be recorded on `REVENUE_RECOGNITION_ONLY` invoices at all?~~ Yes (spike, 2026-11-19).
- Partial payments: allowed both ways? Overpayments?
- Which side wins if the same payment is entered in both systems by hand?
- Is the Rillet webhook allowed in the client's org (5 per org; who configures it, where does the token live)?

## Log
- 2026-11-18: Planned at the client's request (Rillet → DealHub first, then DealHub → Rillet). Goal, scope and exit
  criteria drafted as proposals for the maintainer. Starting facts are in `docs/apps/rillet.md` (Invoice payments,
  Webhooks) and `docs/apps/dealhub-billy.md` (`createPayment`); TARGET.md Q4 and Q12.
- 2026-11-19: Maintainer approved the goal, scope and exit criteria as proposed, and one sandbox write for the spike;
  arc active. Spike done: a 100.00 USD payment (account `11111`, Mercury Checking US) on INV-TEST-1 (`0995bf9b-…`,
  `REVENUE_RECOGNITION_ONLY`, 1304.25) was accepted as `UNCLEARED`; the invoice went `PARTIALLY_PAID`, `amount_due`
  1204.25; the payment shows in both list endpoints. The arc's design can go ahead. Payment left in the sandbox.
