# Account Sync scaffolding: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a Rillet customer edit reaches a new "Account Sync" flow that logs the DealHub account and the name it would
set; payment events unchanged.

**Architecture:** Get Event returns a route; Rillet Webhook's branch becomes "Route Event" (Payments, Account, Else);
new async FIFO flow "Account Sync" with Get Customer (rillet v18) and a stub for DealHub.

**Tech Stack:** CommonJS code steps + node:test; `build-yaml.mjs` generates `rillet.yml`.

**Spec:** `docs/superpowers/specs/2026-12-01-rillet-account-sync-scaffolding-design.md`

## Global Constraints
- Step file headers ≤ 3 lines; lines ≤ 120 columns; messages whole.
- Multi-branch YAML shape: as QuickBooks' "Branch on Expression" (named conditions, `['and', ['equal', ref, value]]`).
- Payment events produce the same Invoke Flow call as before (flow name, `{ invoiceId }`).
- Node from `.nvmrc` in the same command. Import and publish: maintainer's calls.

## Review Focus
- A payment event still reaches Update Invoice Payments with `{ invoiceId }`.
- `CUSTOMER` events other than `UPDATED`, and unknown entities, are ignored and logged.
- A customer with references of other types only, or none, is skipped quietly.
- The reference type is matched case-insensitively (Rillet returned `Customer_Custom` for `CUSTOMER_CUSTOM`).
- A blank or missing customer name doesn't produce a misleading "would set name to """.

---

### Task 1: Get Event routes customer updates

**Files:** `integrations/rillet/steps/get-event.cjs`, its tests (in `steps/payments.test.mjs` or a new `steps/account-sync.test.mjs`).

**Interfaces:** Produces `{ route: "payments" | "account" | null, reason, flowInput }`; `flowInput` = `{ invoiceId }`
or `{ customerId }`; `shouldContinue` dropped (only the branch read it).

- [ ] Failing tests: payment update → `route: "payments"`, `{ invoiceId }`; `CUSTOMER`/`UPDATED` → `route: "account"`,
  `{ customerId }`; `CUSTOMER`/`CREATED` and `INVOICE`/`UPDATED` → `route: null`, logged as ignored; a routed event
  without `id` throws.
- [ ] Implement; run `node --test integrations/rillet/steps/*.test.mjs`.

### Task 2: Account Sync steps

**Files:** `steps/get-customer-input.cjs`, `steps/check-customer.cjs`, `steps/sync-account-name.cjs`, tests.

- [ ] Get Customer Input: exactly `{ customerId }` (as Get Payments Input, without a lever).
- [ ] Check Customer: `getCustomer.results` `{ found, customer }`; not found → throw (wrong org or environment);
  reference of type `External Reference Type` (case-insensitive) → `{ shouldContinue: true, accountId, customerId,
  name }`; none → `{ shouldContinue: false, reason: "customer_not_ours", customerId }`, logged.
- [ ] Sync Account Name (stub): logs `DealHub account <accountId>: would set name to "<name>" (no DealHub endpoint yet)`;
  returns `{ id: accountId, tranId: customerId, sent: false, reason: "no_dealhub_endpoint" }`; a blank name logs
  that the Rillet customer has no name and sends nothing.
- [ ] Tests first for each; run.

### Task 3: YAML, docs

**Files:** `build-yaml.mjs`, `yaml.test.mjs`, `README.md`, `TARGET.md`, regenerated `rillet.yml`.

- [ ] Failing yaml tests: Rillet Webhook's "Route Event" has branches Payments (Invoke Update Invoice Payments with
  `getEvent.results.flowInput`), Account (Invoke Account Sync, same data), Else empty; flow "Account Sync" exists,
  async, FIFO, steps in the design's order; every rillet step pins 18 (9 steps).
- [ ] Implement a `branchOn(name, cases)` helper; flow order: Account Sync after Update Invoice Payments.
- [ ] Regenerate; `npm test`, `iview check`, `prism integrations validate-yaml`.
- [ ] README build sheet (Rillet Webhook rows, new flow, setup line `customer:update`), TARGET change log.
- [ ] Commit (branch `feat/rillet-account-sync-scaffolding`).

Release (maintainer): merge, backup, replace-import, publish; rename a customer in Rillet; check the Account Sync log.
