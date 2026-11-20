# Rillet component: List Invoice Payments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only "List Invoice Payments" action: `GET /invoices/{id}/payments` → `{ found, payments }`.

**Architecture:** One Spectral action next to Get Invoice, using the shared client. The invoice-id guard and the
`invoiceId` input move into shared modules used by both actions. Builder surface and probe in this repo.

**Tech Stack:** TypeScript, Spectral, axios client (axios-retry), vitest + nock (component, Node 22 via `nvm use`);
builder on Node 26.

**Spec:** `docs/superpowers/specs/2026-11-20-rillet-list-invoice-payments-design.md`

## Global Constraints

- Component: `external/prismatic/components/rillet` (DealHub's repo, branch `DEV-51920`); builder config `components/rillet/`.
- Action key `listInvoicePayments`, label "List Invoice Payments". Inputs `connection`, `invoiceId`.
- 200 → `{ found: true, payments }` (as returned; missing key → `[]`); 404 → `{ found: false, payments: [] }`; other
  failures throw. Blank, `.`, `..` → `VALIDATION_ERROR` before any request. No filter, no reordering, no paging.
- Get Invoice's behavior must not change (its 10 tests stay as they are).
- No `debug` input. DealHub commits: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no
  body, no trailers; scan with `node tools/secrets/secrets.mjs --repo external/prismatic --staged` first.
- Component checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Live tests: export this repo's
  `.env`, `RILLET_ENVIRONMENT=sandbox npm run test:live`.

## Review Focus

1. A 404 body must not reach the output (`payments: []` only). Test in Task 1.
2. Payments come back in Rillet's order and untouched, `FAILED` ones included (no filtering). Test in Task 1.
3. A 200 without a `payments` key gives `[]`, never `undefined`. Test in Task 1.
4. The shared guard keeps Get Invoice's behavior: its existing tests pass unchanged. Run in Task 1.
5. 401 → `AUTH_FAILED` thrown, not `found: false`. Test in Task 1.

---

### Task 1: The action, shared guard and input, tests, README

**Files:**
- Create: `src/util/invoiceId.ts` — `assertInvoiceId(invoiceId: string): void`, throws
  `RilletApiError("VALIDATION_ERROR", null, …)` for blank (`"Invoice ID is required."`) and `.`/`..`
  (`"Invoice ID is not a valid id."`), the messages Get Invoice uses today.
- Move: `src/inputs/invoice/getInvoice.ts` → `src/inputs/invoice/invoiceId.ts` (same `invoiceId` input); update Get Invoice's import.
- Modify: `src/actions/invoice/getInvoice.ts` (use `assertInvoiceId`), `src/endpoints/invoice.ts`
  (`PAYMENTS: (id: string) => \`/invoices/${encodeURIComponent(id)}/payments\``)
- Create: `src/actions/invoice/listInvoicePayments.ts`; Modify: `actions/invoice/index.ts`, `examplePayloads.ts` (`LIST_INVOICE_PAYMENTS`)
- Create: `src/tests/actions/invoice/listInvoicePayments.test.ts`; Modify: `src/tests/live/invoice.live.test.ts`; `README.md` row

**Interfaces:**
- Produces: action `listInvoicePayments` (inputs `connection`, `invoiceId`) →
  `{ data: { found: boolean, payments: Record<string, unknown>[] } }`.

- [ ] **Step 1: Write the failing tests** (`listInvoicePayments.test.ts`, structure of `getInvoice.test.ts`, path `/invoices/${ID}/payments`):
  - `returns the payments in Rillet's order` — 200 `{ payments: [p1 (SUCCESSFUL), p2 (FAILED), p3 (UNCLEARED)] }` → `{ found: true, payments: [p1, p2, p3] }`
  - `returns an empty list` — `{ payments: [] }` → `{ found: true, payments: [] }`
  - `treats a response without payments as empty` — `{}` → `{ found: true, payments: [] }`
  - `returns found: false on 404, without Rillet's error body` → `{ found: false, payments: [] }`
  - `trims the id`, `encodes the id` (`a/b c` → `/invoices/a%2Fb%20c/payments`)
  - `test.each(["  ", ".", ".."])` `rejects the id %j before any request` → `VALIDATION_ERROR`, `nock.pendingMocks()` empty
  - `throws AUTH_FAILED on 401`; `retries a 5xx` (503 then 200)
- [ ] **Step 2: Run** `npx vitest run src/tests/actions/invoice/listInvoicePayments.test.ts`. Expected: FAIL (action missing).
- [ ] **Step 3: Implement** the helper, the input move, Get Invoice's switch to the helper, the endpoint and the action
  (description: "Lists the payments on one invoice, as Rillet returns them (successful, uncleared and failed). Returns
  found: false when Rillet has no such invoice."). Catch only `RilletApiError` `NOT_FOUND`.
- [ ] **Step 4: Example payload** `LIST_INVOICE_PAYMENTS` = `{ found: true, payments: [ … ] }` shaped from a read-only
  `GET /invoices/0995bf9b-…/payments` (INV-TEST-1), ids replaced by the file's fake UUIDs.
- [ ] **Step 5: Run** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Expected: all pass; the 10 Get
  Invoice tests unchanged and passing.
- [ ] **Step 6: Live tests (read-only):** Find Invoice by External Reference (`CUSTOMER_CUSTOM`, `INV-ID-1`) → List
  Invoice Payments → `found: true`, a payment with `status: "UNCLEARED"` and `amount.amount === "100"`; unknown UUID →
  `{ found: true, payments: [] }` (observed during execution: Rillet answers 200, not 404; see the spec's Design). Expected: 5 passed (with the existing 3).
- [ ] **Step 7: README row** `| ✅ List Invoice Payments | Payments on one invoice, as returned (\`found: false\` on 404) | \`GET /invoices/{id}/payments\` |`.
- [ ] **Step 8: Commit** (DealHub repo, scan first):
  `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - List Invoice Payments: payments on one invoice, found: false on 404.`

### Task 2: Builder surface and probe

**Files:** Modify `components/rillet/builder.json` (`listInvoicePayments` after `getInvoice`); Create
`components/rillet/probes/action.listInvoicePayments.json` (cases: `found` 200 with a payment, `not found` 404 →
success, `api error echoes the request` 422 → error; `{{PII}}` in bodies).

- [ ] **Step 1:** Add to the surface; run `npm run -s builder -- check rillet`. Expected: FAIL `probe-missing action:listInvoicePayments`.
- [ ] **Step 2:** Add the probe; rerun. Expected: all sections PASS, allow-list unchanged. Then `npm test` (this repo): pass.
- [ ] **Step 3: Commit** (this repo): `feat(rillet): List Invoice Payments on the builder surface, with a probe`.

### Task 3: Release to DEV (maintainer)

- [ ] **Step 1:** Maintainer pushes `DEV-51920` and runs `npm run builder -- publish rillet --org dev --confirm dev`.
- [ ] **Step 2:** Agent runs `status` (record = live v9) and `surface rillet --org dev` (no changes), commits
  `components/rillet/published/dev.json`; arc 0007, `TODO.md`, session log.
