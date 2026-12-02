# Rillet component: Update Customer Fields (design, short)

Arc 0008 (DealHub → Rillet account updates). Approved by the maintainer 2026-12-02.

## Intent
Change given fields of a Rillet customer without wiping the rest. Rillet's `PUT /customers/{id}` is a full replace
(omitted fields become null), except `metadata` and the address fields, which are kept when omitted (spec,
`UpdateCustomerRequest` = `CustomerRequest` + `metadata`; `Customer` adds `id`, `updated_at`, `family_id`,
`parent_customer_id`).

## Design
- Inputs: `customerId` (as Get Customer); `fields`: a JSON object (string or code step object) of top-level
  `CustomerRequest` keys to set. Unknown keys and `metadata` → `VALIDATION_ERROR` before any call; an empty object too.
- `GET /customers/{id}`; 404 → `{ found: false, updated: false, customer: null }`.
- Body = the current customer's `CustomerRequest` keys minus `address`, `billing_addresses`, `shipping_address`,
  `shipping_addresses` (kept by Rillet when omitted), overlaid with `fields` (shallow: a given list replaces the list).
- No key of `fields` differs from the current value (deep equality) → no `PUT`, `{ found: true, updated: false,
  customer }` (compare before writing: the echo design's first half).
- Else `PUT` → `{ found: true, updated: true, customer }` (Rillet's answer).
- `PUT` is idempotent: the client retries it on 5xx. A concurrent edit between GET and PUT is lost (last write wins);
  callers run FIFO.

## Tests
Unit (nock): merge body exact; unchanged → no PUT; address keys omitted unless given; given addresses sent; 404;
unknown key, `metadata`, empty object, non-object refused before any call; PUT 4xx/5xx behaviour. Builder surface +
probe. Live (opt-in, approved writes): rename a sandbox customer and back; also shows whether an API PUT fires
`customer-updated` (echo probe, via the DEV instance's webhook).
