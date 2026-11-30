# Rillet: DealHub balance read per payment (design, short)

Arc 0007 Phase 1 fix (Rillet → DealHub). Approved by the maintainer 2026-11-30.

## Intent
Update Invoice Payments sends each missing Rillet payment to DealHub's `syncPayment` with `invoice_balance`, which
DealHub checks against its own balance (409 "refresh first" otherwise). Since v9, Get Missing Payments computes every
payment's balance up front, assuming each earlier payment in the run succeeds. When DealHub refuses one, every later
payment in the run carries a wrong balance and is refused too. Seen 2026-11-30 on INV-000001 (DealHub $1.00 due): the
first $5 got 400 `amount exceeds remaining balance`, the second $5 was sent with 1 − 5 = −4 and got 400
`invoice_balance cannot be negative`. A later payment that fits (e.g. $0.50) would be refused the same way, on every
run while the refused one stays in Rillet.

## Goals, non-goals
- Goal: each payment is sent with DealHub's balance as it is just before that payment, whatever happened to the
  earlier ones in the run.
- Non-goals: retrying a refused payment only when DealHub's balance changed (PRD Story 12), raising
  `PAYMENT_REMOVED_IN_ERP` visibly, a DealHub balance endpoint (none exists; asked in TODO).
- Anti-goal: touching the Rillet payment or DealHub's data on a refusal (Xero deletes; we never do).

## Constraints
- DealHub has no balance endpoint: "DealHub's balance" = Rillet invoice `total` − DealHub's payments on the invoice
  (`getPaymentsByInvoiceInternalId`), as in v9. Its assumptions stay (equal totals, no credits, every returned payment
  counts): `docs/apps/dealhub-billy.md`.
- Code steps are self-contained (`build-yaml.mjs` inlines each file): shared helpers are copied, as `buildHmacHeaders`
  already is.
- Sync Payment never throws: a failure returns `shouldContinue: false` and Build Response fails the run at the end.
- One run per instance at a time (FIFO, confirmed 2026-11-26), so nothing else writes DealHub payments for us mid-run.

## Approaches
- **Re-read DealHub's payments in Sync Payment, before each `syncPayment` (picked):** always DealHub's actual state;
  one extra DealHub call per missing payment (usually one per run).
- Read earlier loop iterations' results to subtract only the payments that synced: no extra call, but relies on
  Prismatic loop result behaviour we haven't verified.
- Stop the run at the first refusal: simplest, but a valid later payment waits forever behind a refused one.

## Design
- **Sync Payment** (`sync-payment.cjs`), per payment:
  1. `POST /prismatic/getPaymentsByInvoiceInternalId` `{ invoiceInternalId }`, signed as today. Network error →
     `dealhub_unreachable`; non-2xx → `dealhub_http_<status>`; not an array, or a payment with a malformed amount →
     `dealhub_bad_payments`. All via `fail`, never a throw.
  2. A DealHub payment whose `paymentInternalId` equals this Rillet payment id → already synced: logged, returns
     `shouldContinue: true`, no POST.
  3. `invoice_balance` = Rillet `total` (Check Invoice result) − the sum of DealHub's payment amounts, exact decimal
     sum (`addDecimals`, copied from Get Missing Payments).
  4. `syncPayment` as today with that balance.
- **Get Missing Payments**: drops `invoiceBalance` from its items and the DealHub-amount check that only served it.
  Keeps: validation, which payments are missing, the order, the deletion/edit warnings, and the malformed-total check
  (fails the run early when something is to be synced).
- YAML: the two code steps' contents only; flow structure unchanged. Build pins and version tests unchanged.

## Left to the builder
- Exact log wording; test layout in `payments.test.mjs` / `dealhub.test.mjs`.
