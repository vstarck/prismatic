# Find Invoice by External Reference Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the read-only action `findInvoiceByExternalReference` to the Rillet component and ship it as v2 to "DealHub - EU - Dev".

**Architecture:** A copy of the `findCustomerByExternalReference` pattern (action + inputs + endpoint constant + example payload) in
`external/prismatic/components/rillet/src/`, using `createRilletClient`. The builder (`components/rillet/` in our repo) ships it
through a surface entry and a probe file.

**Tech Stack:** Spectral 10.39.3, TypeScript 7, Vitest 5 + nock, tsdown; builder on prism 11.4.0.

**Spec:** the approved design in this session (arc 0005 log, 2026-11-16): behaviour table below.

## Global Constraints

- Agnostic: return Rillet's invoice unchanged; no DealHub names or mapping.
- **No `debug` input** (`pii-in-console` is unfixed).
- `GET /invoices` with `external_reference_type`, `external_reference_id` (both required together, spec) and `limit: 2`.
- 0 → `{ found: false, invoice: null }`; 1 → `{ found: true, invoice }`; ≥2 → `RilletApiError("VALIDATION_ERROR", null,
  "Several Rillet invoices hold external reference <type> <id>.")`; HTTP errors → the client's `RilletApiError` (no `detail`).
- Component description: `"Rillet accounting API: customers, invoices and payments"`.
- Commits in DealHub's repo: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailer,
  author from repo-local config. Our repo: Conventional Commits + Co-Authored-By. No pushes. Publish only with the maintainer's go.
- Run component scripts with `nvm use` in the component folder (Node 22); the builder from our repo root (Node 26).

## Review Focus

1. Inputs with surrounding spaces (`" INV-1 "`): trimmed before the query, so the query matches (test in Task 1).
2. Rillet answers without an `invoices` key (`{}`): treated as none found, no crash (test in Task 1).
3. An invoice held for approval (202 creation proposal) is not listed: `found: false`. Documented limit, not handled here (TARGET note in Task 3).
4. A 4xx whose `detail` carries customer data: the message must not contain it (probe error case in Task 2).
5. An empty input after trimming: Spectral's `required` doesn't catch whitespace-only; reject before any request (test in Task 1).

---

### Task 1: The action (component)

**Files:**
- Create: `src/actions/invoice/findInvoiceByExternalReference.ts`, `src/actions/invoice/index.ts`, `src/actions/invoice/examplePayloads.ts`,
  `src/inputs/invoice/findInvoiceByExternalReference.ts`, `src/endpoints/invoice.ts`
- Modify: `src/actions/index.ts` (spread `invoiceActions`), `src/index.ts` (description)
- Test: `src/tests/actions/invoice/findInvoiceByExternalReference.test.ts`, `src/tests/live/invoice.live.test.ts`

(paths relative to `external/prismatic/components/rillet/`)

**Interfaces:**
- Produces: action key `findInvoiceByExternalReference`; inputs `connection`, `externalReferenceType`, `externalReferenceId`;
  result `{ data: { found: boolean, invoice: Record<string, unknown> | null } }`; `invoiceEndpoints.LIST = "/invoices"`.

- [ ] **Step 1: Write the failing tests** (harness + nock, like `findCustomerByExternalReference.test.ts`; nock on
  `GET /invoices` with query `{ external_reference_type: "INVOICE_CUSTOM", external_reference_id: "INV-1001", limit: "2" }`,
  inputs sent as `" INVOICE_CUSTOM "` and `" INV-1001 "`):
  - `returns the invoice when exactly one matches` → `{ found: true, invoice: { id: "inv_1", invoice_number: "1001" } }`
  - `returns found: false when none matches` (`{ invoices: [] }`) → `{ found: false, invoice: null }`
  - `treats a response without invoices as none found` (`{}`) → `{ found: false, invoice: null }`
  - `fails when several invoices hold the reference` → rejects `{ reason: "VALIDATION_ERROR" }`
  - `passes Rillet errors through without detail` (422 `{ detail: "Unprocessable invoice Jane Doe" }`) → rejects
    `{ reason: "VALIDATION_ERROR", status: 422 }` and `message` not containing `"Jane Doe"`
  - `rejects a blank reference before any request` (`externalReferenceId: "   "`, no nock scope) → rejects, message matches `/External Reference ID/`
- [ ] **Step 2: Run** `npm test` → the 6 new tests fail (action not found).
- [ ] **Step 3: Implement** the files above. Inputs: same as the customer inputs (`clean` trims) with examples `INVOICE_CUSTOM` / `INV-1001`
  and comments naming invoices; the action throws `RilletApiError("VALIDATION_ERROR", null, "External Reference Type and External Reference ID are required.")`
  when either is empty after trimming. Description in `src/index.ts`. Live test: unknown reference → `{ found: false, invoice: null }`, skipped without `RILLET_API_KEY`.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` → all pass (24 tests); `npm run test:live` if `.env` exists.
- [ ] **Step 5: Scan and commit** (DealHub repo): `node tools/secrets/secrets.mjs --staged --repo external/prismatic` clean, then
  `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Find Invoice by External Reference action.`

### Task 2: Ship it through the builder (our repo)

**Files:**
- Modify: `components/rillet/builder.json` (`surface.actions: ["healthCheck", "findInvoiceByExternalReference"]`)
- Create: `components/rillet/probes/action.findInvoiceByExternalReference.json`

**Interfaces:**
- Consumes: Task 1's action key and inputs (component commit made).

- [ ] **Step 1: Write the probe**: success case (200, one invoice whose `customer_name` and `bill_to.email` hold `{{PII}}`),
  error case (422, `detail` holding `{{PII}}`). URL `https://sandbox.api.rillet.com/invoices?external_reference_type=INVOICE_CUSTOM&external_reference_id=INV-1001&limit=2`.
- [ ] **Step 2: Run** `npm run builder -- check rillet` → exit 0 (if bundle allow hashes moved, re-triage, don't blanket-allow).
- [ ] **Step 3: Run** `npm run builder -- surface rillet --org dev` → `+ action:findInvoiceByExternalReference` with its 3 inputs, nothing removed.
- [ ] **Step 4: Commit** `feat(rillet): ship findInvoiceByExternalReference (surface, probe)`.

### Task 3: Publish v2 and record (needs the maintainer's go)

- [ ] **Step 1:** maintainer pushes `DEV-51920` (optional; otherwise the unpushed warning) and approves the publish.
- [ ] **Step 2:** `npm run builder -- publish rillet --org dev --confirm dev` (first publish on prism 11) → `published rillet v2 to dev`.
- [ ] **Step 3:** `npm run builder -- status rillet --org dev` → record v2 = live v2; commit `chore(rillet): record v2 published to dev`.
- [ ] **Step 4:** TARGET §4: idempotency correction (Rillet honours `idempotency_key` only on invoice creation, query param) and the
  202-proposal limit of Find Invoice (Review Focus 3); arc 0005 log; component README row ✅.
