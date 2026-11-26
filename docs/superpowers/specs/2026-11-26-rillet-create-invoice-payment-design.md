# Rillet component: Create Invoice Payment (design, short)

Arc 0007 Phase 2 (DealHub → Rillet), first task. Approved by the maintainer 2026-11-26.

## Intent
Phase 2 records a DealHub payment on the matching Rillet invoice. Its flow ("Payment Sync", reached by DealHub's
router by name, as in Xero and NetSuite: `docs/apps/dealhub-billy.md`, Payment Sync) ends in one Rillet call. That
call is the anchor: it depends on Rillet only, so it is built before the open DealHub questions (payload sample,
dedup, echo) are answered.

## Goals, non-goals
- Goal: a `rillet` action that creates one payment on one invoice, with its inputs checked before the call.
- Non-goals: the "Payment Sync" flow, dedup and echo (the flow's job), editing or deleting payments, bank account
  mapping (the flow supplies `account_code`).
- Anti-goal: a silently shifted payment date (a datetime cut to a day in the wrong time zone).

## Constraints
- Rillet: `POST /invoices/{id}/payments`, body `amount` (`{ amount, currency }`), `date`, `account_code`, all required,
  nothing else; answers 200 with the payment (`UNCLEARED`); no idempotency parameter (`docs/apps/rillet.md`,
  Invoice payments and Idempotency).
- Component conventions (DealHub repo `external/prismatic`, branch `DEV-51920`): actions under `src/actions/invoice/`,
  shared inputs, the Rillet client, `RilletApiError` for validation, messages never quote input values; DealHub's
  commit format; the maintainer publishes.

## Approaches
- **Separate inputs (picked):** Invoice ID, Amount, Currency, Date, Account Code. The body is three fixed fields;
  each becomes a mappable field in the designer and the action checks it.
- One JSON body, like Create Invoice: fits a large body with optional parts, not this one, and leaves checks to each
  caller's code step.

## Design
- Action `createInvoicePayment`, label "Create Invoice Payment", in `src/actions/invoice/`, registered with the other
  invoice actions. Calls `invoiceEndpoints.PAYMENTS(invoiceId)` with
  `{ amount: { amount, currency }, date, account_code }`.
- Inputs, all required: the shared Invoice ID (`assertInvoiceId`: not blank, not `.`/`..`); Amount; Currency; Date;
  Account Code.
- Checks before any call (validation errors name the input, never its value):
  - Amount: a positive decimal, string or number; sent as a string.
  - Currency: 3 letters; sent uppercase.
  - Date: `YYYY-MM-DD` only, and a real calendar date; a datetime is refused, not truncated.
  - Account Code: not blank (trimmed).
- Returns `{ payment }`: Rillet's answer as is. Rillet errors throw as in the other actions.
- Description states it is not idempotent (Rillet has no key for payments): check the invoice's payments first.
- Tests: unit tests with the mocked client (body sent, each check, the answer); a live write test, opt-in and skipped
  by default like `invoice.write.live.test.ts` (running it = one sandbox write, approved per run).
- No retry: the client already retries a POST only on 429 (`shouldRetry`), never on 5xx or a lost answer, so a
  payment Rillet may have applied is not sent twice. A test pins it.

## Left to the builder
Input labels and comments, example payload, the exact decimal pattern (consistent with the component's existing
amount handling, if any), test file names.
