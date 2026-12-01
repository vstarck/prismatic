# Rillet: Idempotency Key on customer creation (design, short)

Arc 0005. Approved by the maintainer 2026-12-01 after the PRD adversarial review.

## Intent
Two Invoice Posted runs for a new DealHub account can both miss Find Customer and both create a Rillet customer
(async flow, no queue; `POST /customers` has no idempotency in Rillet's spec). Every later Find Customer for that
account then fails ("several"). FIFO is ruled out (DealHub's router reads each run once after 100 s; Prismatic has no
concurrency control on the synchronous Create Account Rillet). Rillet honours `Idempotency-Key` on `POST /customers`,
sequentially and concurrently (sandbox, 2026-12-01: the concurrent duplicate gets 409, one customer).

## Goals, non-goals
- Goal: concurrent creates for one DealHub account give one Rillet customer.
- Non-goals: customers that exist in Rillet without our reference (TARGET Q6); keys on other actions.
- Anti-goal: an unkeyed Create Customer behaving differently from today.

## Design
- Component: Create Customer takes an optional `idempotencyKey` input, cleaned and sent exactly as Create Invoice
  Payment's (`toIdempotencyKey`, header `Idempotency-Key`). The client already retries a keyed POST on 409, 5xx and a
  dropped connection, so the losing run of a race gets the winning run's customer. Help text: one sentence.
- Integration: Get Account Input returns `idempotencyKey: dealhub:account:<accountId>`; Create Customer passes it. All
  rillet steps move from v14 to v17 (v15/v16: payment key and readability, surface otherwise unchanged).
- Same key, different body (sandbox, 2026-12-01): 409 for as long as the key lives, never the first customer. So
  the losing run gets the first customer only when both bodies match; otherwise it fails after the retries and a
  resync links it. No duplicate either way. A failed create (4xx) isn't stored under the key.
- Key scope: Rillet keeps keys per API key, i.e. per Rillet org; one DealHub tenant per org, so the account id is
  enough. After 24 h the key expires, but by then Find Customer finds the customer.

## Approaches
- **Idempotency-Key on create (picked):** no slowdown, fixes the race at the source.
- FIFO on Invoice Posted: breaks DealHub's status reporting for bursts (router's 100 s single read).
- Ask DealHub to create accounts on order creation (PRD Q15): right long-term, not in our hands.
