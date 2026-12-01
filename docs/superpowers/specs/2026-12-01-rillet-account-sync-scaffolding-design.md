# Rillet → DealHub account sync: scaffolding (design, short)

Arc 0008, Phase 1 skeleton. Maintainer, 2026-12-01: one field (the customer name), the plumbing first; DealHub's side is
stubbed until DealHub has an endpoint to read and update an account.

## Intent
A Rillet customer edit reaches a new flow that knows which DealHub account it belongs to and what it would change there.
Everything on Rillet's side is real; the two DealHub calls are code steps that log what they would do. When DealHub
names its endpoints, only those steps change.

## Goals, non-goals
- Goal: Rillet `CUSTOMER` / `UPDATED` → the DealHub account id and the customer's current name, logged as the update
  that would be sent; customers we didn't create are skipped quietly.
- Non-goals: any DealHub call; fields other than the name; echo and conflict handling (designed later, on this
  skeleton); DealHub → Rillet; a switch to turn account sync off (later, as "Payment Sync" did for payments).
- Anti-goal: payment events behaving differently from today.

## Facts it relies on
- Rillet sends `CUSTOMER` / `UPDATED` with `id` = the customer id and no fields, once `customer:update` is on the
  webhook (observed 2026-12-01).
- A Rillet customer created by Invoice Posted carries one external reference of the `External Reference Type` config var
  (`dealhub`), id = the DealHub account id. That reference is the link back.
- rillet v18 has Get Customer (`{ found, customer }`, 404 → `found: false`).

## Approaches
- **Route in the existing Rillet Webhook, work in a new flow (picked):** same pattern as payments; one Rillet webhook.
- One Rillet webhook and entry flow per entity: more setup per customer, uses more of Rillet's 5 webhooks (discussed
  2026-12-01; worth it only if isolation matters).

## Design
- **Rillet Webhook:** Get Event returns a `route` (`payments` | `account` | `null`) and `flowInput`
  (`{ invoiceId }` or `{ customerId }`). The branch "Payments Changed" becomes "Route Event" with two branches,
  "Payments" (Invoke Flow → Update Invoice Payments, unchanged) and "Account" (Invoke Flow → Account Sync); Else: ignored,
  logged as today.
- **New flow "Account Sync"** (Universal Webhook, async, Sequential FIFO; no router reads it):
  1. Get Input: exactly `{ customerId }` (as Get Payments Input).
  2. Get Customer (rillet v18).
  3. Check Customer: not found → throw (a signed event named it: wrong org or environment, as Check Invoice); no
     reference of our type → `shouldContinue: false`, `reason: customer_not_ours`; else `{ accountId, name }`.
  4. Is Ours? → Else: Return Skipped.
  5. Sync Name (stub): logs `DealHub account <accountId>: would set name to "<name>" (no DealHub endpoint yet)` and
     returns `{ accountId, name, sent: false, reason: "no_dealhub_endpoint" }`.
  6. Return `{ id: accountId, tranId: customerId }`.
- All rillet steps move to v18. README: build sheet rows and the Rillet setup line (`customer:update` on the webhook).

## Left to the builder
- Step ids and exact log wording; test layout (steps tests and yaml tests, as for Update Invoice Payments).
