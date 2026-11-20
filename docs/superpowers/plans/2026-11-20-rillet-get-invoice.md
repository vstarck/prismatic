# Rillet component: Get Invoice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only "Get Invoice" action in the `rillet` component: `GET /invoices/{id}` → `{ found, invoice }`.

**Architecture:** One Spectral action in the existing invoice actions, using the shared client (`createRilletClient`) and
its `RilletApiError`. A 404 becomes `{ found: false, invoice: null }`; every other failure throws as the client maps it.
Builder surface and probe live in this repo (`components/rillet/`).

**Tech Stack:** TypeScript, Spectral, axios client with axios-retry, vitest + nock (component on Node 22: `nvm use` in the
component folder); builder and secrets scanner on the repo's Node 26.

**Spec:** `docs/superpowers/specs/2026-11-20-rillet-get-invoice-design.md`

## Global Constraints

- Component: `external/prismatic/components/rillet` (DealHub's repo, branch `DEV-51920`). Builder config:
  `components/rillet/` (this repo).
- Action key `getInvoice`, label "Get Invoice". Inputs: `connection` (existing `connectionInput`), `invoiceId`.
- 200 → `{ found: true, invoice }` (invoice as Rillet returns it); 404 → `{ found: false, invoice: null }`; anything else
  throws the client's `RilletApiError`. Blank id → `RilletApiError("VALIDATION_ERROR", null, …)` before any request.
- No `debug` input. No DealHub logic.
- Commits in DealHub's repo: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body,
  no trailers; scan with `node tools/secrets/secrets.mjs --repo external/prismatic` (from this repo's root) before committing.
- Component checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` (in the component, after `nvm use`).

## Review Focus

1. A 404 body (Rillet's problem details) must not appear in the output: `found: false, invoice: null` only. Test in Task 1.
2. A non-UUID id: Rillet may answer 400 (as for a non-UUID idempotency key) → throws `VALIDATION_ERROR`, never `found: false`. Test in Task 1.
3. An id with spaces around it is trimmed before the request. Test in Task 1.
4. 401 → `AUTH_FAILED` thrown (wrong key must not look like "invoice missing"). Test in Task 1.
5. A 5xx then 200 is retried and returns the invoice. Test in Task 1 (follow `client.test.ts` "retries a 5xx on GET").

---

### Task 1: The action, its tests and README row

**Files:**
- Modify: `src/endpoints/invoice.ts` (add `GET: (id: string) => \`/invoices/${encodeURIComponent(id)}\``)
- Create: `src/inputs/invoice/getInvoice.ts` (`invoiceId`: string, required, `clean` trims, comment: "The Rillet invoice
  id (UUID), e.g. the ERP internal id DealHub stores on the invoice.")
- Create: `src/actions/invoice/getInvoice.ts`; Modify: `src/actions/invoice/index.ts`, `src/actions/invoice/examplePayloads.ts` (`GET_INVOICE`)
- Create: `src/tests/actions/invoice/getInvoice.test.ts`; Modify: `src/tests/live/invoice.live.test.ts`
- Modify: `README.md` (row "Get Invoice": ⬜ → ✅)

**Interfaces:**
- Produces: action `getInvoice` (inputs `connection`, `invoiceId`) → `{ data: { found: boolean, invoice: Record<string, unknown> | null } }`.

- [ ] **Step 1: Write the failing tests** (`getInvoice.test.ts`, structure of `findInvoiceByExternalReference.test.ts`;
  `run(invoiceId = " 0199e21a-14c2-7abc-9d3e-223344556677 ")`):
  - `returns the invoice` — 200 `{ id, invoice_number, amount_due: { amount: "1304.25", currency: "USD" } }` → `{ found: true, invoice: <body> }`
  - `returns found: false on 404, without Rillet's error body` — 404 `{ title: "Not Found", detail: "…" }` → `{ found: false, invoice: null }`
  - `trims the id` — nock path `/invoices/0199e21a-14c2-7abc-9d3e-223344556677` matches the padded input
  - `encodes the id` — id `a/b c` → path `/invoices/a%2Fb%20c`
  - `fails without an id` — `"  "` → rejects `RilletApiError` reason `VALIDATION_ERROR`, `nock.isDone()` with no scope defined
  - `throws VALIDATION_ERROR on 400` — 400 → reason `VALIDATION_ERROR`
  - `throws AUTH_FAILED on 401` — 401 → reason `AUTH_FAILED`
  - `retries a 5xx` — 503 then 200 → `found: true`
- [ ] **Step 2: Run** `npm test -- getInvoice` (component, Node 22). Expected: FAIL (`getInvoice` not found).
- [ ] **Step 3: Implement** `getInvoice` (label "Get Invoice"; description: "Gets one invoice by its Rillet id. Returns
  found: false when Rillet has no such invoice (an invoice held for approval doesn't exist until approved)."). Catch only
  `RilletApiError` with `reason === "NOT_FOUND"`; rethrow everything else. `examplePayload` = `GET_INVOICE`.
- [ ] **Step 4: Example payload.** `GET_INVOICE` = `{ found: true, invoice }` shaped from a read-only sandbox
  `GET /invoices/25152699-…` (INV-TEST-7), with ids replaced by the file's fake UUIDs and no names or emails.
- [ ] **Step 5: Run** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Expected: all pass.
- [ ] **Step 6: Live test (read-only)** in `invoice.live.test.ts`: Find Invoice by External Reference (`CUSTOMER_CUSTOM`,
  `INV-ID-7`) then Get Invoice with its id → `found: true`, same `id`; and Get Invoice of an unknown UUID → `found: false`.
  Run `npm run test:live`. Expected: pass (or skipped without a key; then say so).
- [ ] **Step 7: README row**: `| ✅ Get Invoice | One invoice by Rillet id (\`found: false\` on 404) | \`GET /invoices/{id}\` |`.
- [ ] **Step 8: Commit** (DealHub repo, after the secrets scan):
  `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Get Invoice: one invoice by Rillet id, found: false on 404.`

### Task 2: Builder surface and probe

**Files:**
- Modify: `components/rillet/builder.json` (`surface.actions` += `"getInvoice"`)
- Create: `components/rillet/probes/action.getInvoice.json` (format of `action.findInvoiceByExternalReference.json`)

**Interfaces:**
- Consumes: Task 1's action and its committed component.

- [ ] **Step 1: Probe cases:** `found` (200, body with `{{PII}}` in `customer_name`), `not found` (404 → `expect: "success"`),
  `api error echoes the request` (422 → `expect: "error"`). URL `https://sandbox.api.rillet.com/invoices/<fake uuid>`.
- [ ] **Step 2: Run** `npm run builder -- check rillet` (this repo, Node 26). Expected: exit 0 (existing allow-list unchanged).
  If a new `dist:*` hit appears, stop and report it.
- [ ] **Step 3: Run** `npm test` (this repo). Expected: pass.
- [ ] **Step 4: Commit** (this repo): `feat(rillet): Get Invoice on the builder surface, with a probe`.

### Task 3: Release to DEV (maintainer)

- [ ] **Step 1:** Maintainer pushes `DEV-51920` and approves the publish.
- [ ] **Step 2:** Maintainer runs `npm run builder -- publish rillet --org dev --confirm dev`; agent runs `status`
  (record = live v8) and commits `components/rillet/published/dev.json`.
- [ ] **Step 3:** Arc 0007 task + log, `TODO.md`, session log. Commit.
