# Idempotency Key on Create Customer: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** concurrent Create Account Rillet runs for one DealHub account create one Rillet customer.

**Architecture:** the component's Create Customer sends an optional `Idempotency-Key` (as Create Invoice Payment does);
the integration derives it from the DealHub account id and pins rillet v17.

**Tech Stack:** TypeScript/Spectral + vitest/nock (component); CommonJS code steps + node:test, `build-yaml.mjs` (integration).

**Spec:** `docs/superpowers/specs/2026-12-01-rillet-customer-idempotency-key-design.md`

## Global Constraints
- Header name `Idempotency-Key`, value `toIdempotencyKey(key)`; empty or blank key → no header.
- Help text one sentence; messages never quote values.
- DealHub repo commits: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no trailers.
- Node from `.nvmrc` in the same command. No push, publish or import without the maintainer.

## Review Focus
- An unkeyed Create Customer sends no header and is still not retried on 5xx.
- A keyed Create Customer retried on 409 returns the customer.
- The key is per account (`dealhub:account:<accountId>`), not per invoice.
- Every rillet step in `rillet.yml` pins v17; the component surface in `published/dev.json` has the new input.

---

### Task 1: Component: Create Customer takes an Idempotency Key

**Files:** `external/prismatic/components/rillet/src/inputs/customer/createCustomer.ts`,
`src/actions/customer/createCustomer.ts`, `README.md` (Create Customer row, Foundation idempotency line);
test `src/tests/actions/customer/createCustomer.test.ts`.

- [ ] **Step 1: Failing tests:** "sends the key as the Idempotency-Key header" (`reqheaders` UUID v8 of
  `dealhub:account:ACME-1`), "sends no Idempotency-Key without a key" (`badheaders`, key `undefined` and `"  "`),
  "retries a 409 when keyed and returns the customer" (409 then 201, scope requires the header).
- [ ] **Step 2: Run, watch them fail:** `npx vitest run src/tests/actions/customer/createCustomer.test.ts`.
- [ ] **Step 3: Implement:** input `idempotencyKey` (label "Idempotency Key", optional, `clean: toTrimmedString`,
  example `dealhub:account:ACME-1001`, comment "Recommended. A stable string per customer, e.g. the other system's
  account id: concurrent or repeated creates within 24 h return one customer."); `client.post(..., body, key ? { headers } : {})`;
  description drops "Not idempotent".
- [ ] **Step 4:** `npm test && npm run typecheck && npm run lint && npm run build`; then from the repo root
  `npm run -s builder -- check rillet` and `surface rillet --org dev` (expect `+ action:createCustomer.input:idempotencyKey`).
- [ ] **Step 5: Commit** (DealHub repo).

### Task 2: Integration: pass the key, pin rillet v17

**Files:** `integrations/rillet/steps/get-account-input.cjs`, `steps/account.test.mjs`, `build-yaml.mjs`,
`yaml.test.mjs`, `README.md` (Create Customer row, Get Account Input), `TARGET.md` (change log), regenerated `rillet.yml`.

- [ ] **Step 1: Failing tests:** account test expects `idempotencyKey: 'dealhub:account:<id>'` from Get Account Input;
  yaml test: Create Customer's inputs include `idempotencyKey` = ref `getAccountInput.results.idempotencyKey`; every
  rillet step pins 17.
- [ ] **Step 2: Run, watch them fail.**
- [ ] **Step 3: Implement**, regenerate `rillet.yml`.
- [ ] **Step 4:** `npm test`, `iview check`, `prism integrations validate-yaml` (after v17 is published: the input key
  must be on the published surface).
- [ ] **Step 5: Commit** (our repo, branch `feat/rillet-customer-idempotency`).

Release (maintainer's calls): push `DEV-51920`, publish rillet v17, merge the branch, backup, replace-import, publish
the integration, then one new-account invoice end to end.
