# Rillet component: Idempotency Key on Create Invoice Payment (design, short)

Arc 0007 Phase 2 (DealHub → Rillet), component task. Approved by the maintainer 2026-12-01, retries included.

## Intent
Phase 2 creates Rillet payments from DealHub's "Payment Sync". A retried event, a re-run or a lost answer must not
record a payment twice. Rillet payments have no external reference to search by, so a duplicate can't be found
afterwards. Rillet honours the `Idempotency-Key` header on `POST /invoices/{id}/payments` (sandbox, 2026-12-01: same
key and body twice → the same payment id, one payment), as its guide says for every POST; the spec doesn't list it on
payments (`docs/apps/rillet.md`, Idempotency).

## Goals, non-goals
- Goal: "Create Invoice Payment" takes an optional Idempotency Key; with it, repeating the call (by the client's own
  retries or a later run within 24 h) returns the first payment instead of creating another.
- Non-goals: the Phase 2 flow and which key it passes (proposal: `dealhub:payment:<DealHub payment id>`); keys on other
  actions; moving "Create Invoice" from its `idempotency_key` query parameter to the header.
- Anti-goal: an unkeyed POST retried (it may have been applied: a second payment).

## Constraints
- Rillet's guide ([Getting started](https://docs.api.rillet.com/docs/getting-started.md), Idempotency): responses kept
  24 h; a failed create isn't saved (a retry is checked again); a repeat arriving while the first is processing → 409.
- Keys are UUIDs; "Create Invoice" already cleans its key with `toIdempotencyKey` (a UUID kept, any other string → UUID v8
  of it). Same behaviour here, so a self-describing string works.
- Messages and logs never carry input values (component rule).
- Release loop: the action is already on the builder surface; publish needs the maintainer's push and approval.

## Approaches
- **Header + keyed POST retried by the client (picked):** what the key is for, as the guide recommends; limited to
  requests that carry the key.
- Header only: smaller; a lost answer still fails the run and relies on the next run repeating the key.

## Design
- Input `idempotencyKey` ("Idempotency Key", string, optional, trimmed), on "Create Invoice Payment". Help text: stable
  self-describing string or UUID; kept by Rillet 24 h; after that a repeat creates a second payment; leave empty only if
  the caller lists the invoice's payments first.
- Set → header `Idempotency-Key: toIdempotencyKey(key)`; empty → no header, behaviour unchanged.
- `shouldRetry` (client): a POST carrying an `Idempotency-Key` header is retried like an idempotent method (network
  error without timeout, 5xx), and also on **409** (my call: the guide's 409 means "the first is still processing", so a
  later attempt gets the saved result; a 409 for another reason costs a few seconds of retries, then fails as today).
  Unkeyed POSTs unchanged; 429 unchanged.
- Action description and component README row: drop "Not idempotent", say what the key does.
- Live test (opt-in, sandbox write): with a key, two calls return the same payment id; the test deletes nothing (as the
  existing write test), cleanup by hand with approval.

## Left to the builder
- How `shouldRetry` reads the header from the Axios config (case-insensitive); test layout.
