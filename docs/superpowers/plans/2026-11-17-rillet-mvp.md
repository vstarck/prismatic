# Rillet integration MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new "Rillet" integration in DealHub DEV with flows Invoice Posted, Create Account Rillet and Dealhub Callback (happy paths, fixed mapping), tested with mocked payloads, ready to hand to DealHub.

**Architecture:** The `rillet` component gains Create Invoice (v5). The flows are built by hand in the DEV designer from
self-contained code-step files in `integrations/rillet/steps/` (unit tested in our repo with `node:test`) plus component
steps (rillet, cross-flow, branch, stop-execution, dealhub-billy). A build sheet in `integrations/rillet/README.md`
lists every step, input and config var. The finished integration is exported and committed.

**Tech Stack:** Spectral 10.39.3, TypeScript 7, Vitest 5 + nock (component, Node 22); `node:test` for step files and the
builder on prism 11.4.0 (our repo, Node 26); Prismatic low-code designer.

**Spec:** `docs/superpowers/specs/2026-11-17-rillet-mvp-design.md` (approved 2026-11-17). Read it first.

## Global Constraints

- Flow names exactly: `Invoice Posted`, `Create Account Rillet`, `Dealhub Callback`. Last steps exactly: Stop Execution
  `Return Invoice Response` / `Return Account Response`, each with `jsonBody` = `{ id, tranId }`.
- Account flow: webhook trigger, **synchronous**. Invoice Posted: webhook trigger, asynchronous. Dealhub Callback: cross-flow trigger.
- Every flow ends with a Stop Execution step (statusCode `200`, contentType `application/json`).
- Rillet invoice: `scope: "REVENUE_RECOGNITION_ONLY"`; **no invoice-level `tax_amount`**; amounts are
  `{ amount: "<string rounded to the currency's decimals>", currency: invoice.currency }`; dates `YYYY-MM-DD` from Unix
  seconds **in UTC**; service period end = `periodEndDate − 86400 s`.
- External references (ADR 0009, amended 2026-11-17): customers → config var `External Reference Type` (default `dealhub`),
  id `account.id`; invoice and each line → exactly one `{ type: "CUSTOMER_CUSTOM", id }` (constant), ids `entityId` / `invoiceItems[].id`.
- ACCOUNT callback: `entity: "ACCOUNT"`, `entityId: account.id`,
  `{ customerExternalId, status: "SUCCESS", internalId: <Rillet customer id>, externalId: account.id, message }`.
- Code steps: one self-contained file each (pasted whole into the designer, no `require` of our files),
  `module.exports = async ({ logger, configVars }, stepResults) => ({ data })`. Messages never quote customer data
  (names, emails, addresses); ids and invoice numbers are fine. Failures throw with the PRD's typed reason as prefix
  (`MAPPING_INCOMPLETE:`, `CUSTOMER_NOT_FOUND_IN_ERP:`, `INVOICE_PENDING_APPROVAL_IN_ERP:`).
- No `debug` inputs on component steps; `dealhub-billy` `debugInput` = `"false"`.
- No PII or secrets in git: fixtures use invented values and `example.com`; scanner (`npm run secrets -- --staged`) clean before each commit.
- Commits: DealHub repo `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.` (no body, no
  trailer, repo-local author); our repo Conventional Commits + the session's Co-Authored-By trailer.
  No pushes.
- **Maintainer approval required before:** the live Create Invoice sandbox write, publishing component v5, creating the
  integration in DEV and each publish of it. Stop and ask at those steps.
- Node: component scripts after `nvm use` in the component folder (22); our repo (tests, builder, prism) on Node 26.

## Review Focus

1. **Re-sent event:** customer or invoice already in Rillet → no second create; the response carries the found ids
   (tests in Tasks 5 and 6; designer re-run in Task 8).
2. **Incomplete contact address** (no street, city, zip or country) → address omitted, customer still created, not a Rillet 422 (test in Task 5).
3. **Amounts with float noise or 0-decimal currencies** (`0.1 + 0.2`, JPY) → rounded strings (`"0.30"`, `"1235"`) (test in Task 6).
4. **Invoke Flow result shape** is UNVERIFIED (`{ id }` or wrapped in `data`) → the customer id is read from both, else a clear
   `CUSTOMER_NOT_FOUND_IN_ERP` error (test in Task 6; confirmed in Task 8).
5. **Invoice held for approval** (`202`) → never reported as SUCCESS; throws `INVOICE_PENDING_APPROVAL_IN_ERP` (test in Task 6).

---

### Task 1: Create Invoice action (component)

**Files** (relative to `external/prismatic/components/rillet/`):
- Create: `src/actions/invoice/createInvoice.ts`, `src/inputs/invoice/createInvoice.ts`, `src/tests/actions/invoice/createInvoice.test.ts`, `src/tests/live/invoice.write.live.test.ts`
- Modify: `src/endpoints/invoice.ts` (add `CREATE: "/invoices"`), `src/actions/invoice/index.ts`, `src/actions/invoice/examplePayloads.ts` (`CREATE_INVOICE`), `README.md` (row ⬜ → ✅, wording below)

**Interfaces:**
- Consumes: `createRilletClient`, `RilletApiError`, `connectionInput` (as in `createCustomer.ts`).
- Produces: action key `createInvoice`; inputs `connection`, `invoice` (code/json, required), `idempotencyKey` (string,
  optional, sent as query `idempotency_key` only when non-blank); result
  `{ data: { held: false, invoice } }` on 200, `{ data: { held: true, proposal } }` on 202.

- [ ] **Step 1: Write the failing tests** (copy the harness/nock setup of `createCustomer.test.ts`; `BODY` = a
  REVENUE_RECOGNITION_ONLY body with `customer_id`, `invoice_number: "INV-1001"`, `invoice_date: "2026-11-06"`, one item, `external_references: [{ type: "dealhub", id: "INV-ID-1" }]`):
  - `sends a JSON string input as the body and returns the invoice` → nock `POST /invoices` 200 `{ id: "0199…", ...BODY }` → `{ held: false, invoice: { id } }`
  - `sends an object input as the body`
  - `returns a held proposal on 202` → 202 `{ invoice_id: "0199…", status: "PENDING" }` → `{ held: true, proposal: { status: "PENDING" } }`
  - `sends the idempotency key as a query parameter` (`" key-1 "` → query `{ idempotency_key: "key-1" }`); blank key → no query
  - `rejects invalid JSON without echoing it, before any request` (message matches `/Invoice/`, not the input)
  - `rejects a body that is not an object` (`"[1]"`, `"42"`, `"null"`)
  - `rejects a body without items` (`{}`, `{ items: [] }`) → message matches `/items/`
  - `passes Rillet errors through without detail` (422 `{ detail: "Bad line for Jane Doe" }`) → `{ reason: "VALIDATION_ERROR", status: 422 }`, message without `"Jane Doe"`
- [ ] **Step 2: Run, expect FAIL** — `nvm use && npx vitest run src/tests/actions/invoice/createInvoice.test.ts` → fails (action missing).
- [ ] **Step 3: Implement** `createInvoice` like `createCustomer` (`toInvoiceBody` = parse + object check + non-empty
  `items` array). Branch on `response.status === 202`. Label "Create Invoice"; description: "Creates an invoice from
  Rillet's request body. Returns `held: true` with the proposal when an approval workflow holds it. Not idempotent:
  find by external reference first." Input `comments` name `scope`, `customer_id`, `invoice_number`, `invoice_date`, `items`, `external_references`.
- [ ] **Step 4: Live write test (opt-in, not run here)** — `invoice.write.live.test.ts` modelled on
  `customer.write.live.test.ts`: skipped unless `RILLET_LIVE_WRITE=1`, sandbox only. Env `RILLET_TEST_CUSTOMER_ID`,
  `RILLET_TEST_SUBSIDIARY_ID`, `RILLET_TEST_PRODUCT_ID` (add to `.env.example`, empty). Creates one USD invoice
  (`invoice_number` and reference `TEST-INV-<Date.now()>`, one line 100.00, tax 0.00), then finds it with
  `findInvoiceByExternalReference`. Header comment: invoices stay in the sandbox.
- [ ] **Step 5: Verify** — `npm test && npm run typecheck && npm run lint && npm run build` → all green; README row:
  `✅ Create Invoice | Create an invoice from Rillet's request body; a held invoice returns the proposal (held: true). Not idempotent: find by external reference first | POST /invoices?idempotency_key (200 invoice, 202 proposal)`.
- [ ] **Step 6: Commit (DealHub repo)** — from our repo root `node tools/secrets/secrets.mjs --repo external/prismatic` clean, then
  `git commit -m "DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Create Invoice action."`

### Task 2: Ship Create Invoice (builder, live run, v5)

**Files:** Modify `components/rillet/builder.json` (append `"createInvoice"` to `surface.actions`). Create `components/rillet/probes/action.createInvoice.json`.

**Interfaces:** Consumes Task 1's action key and inputs.

- [ ] **Step 1: Probe** — cases like `action.createCustomer.json`: `created` (200), `held` (202, `expect: success`),
  `api error echoes the request` (422 with `{{PII}}` in `detail`, `expect: error`), `invalid json is not echoed` (no http).
- [ ] **Step 2: Verify** — repo root, Node 26: `npm run builder -- check rillet` → exit 0; `npm run builder -- surface rillet --org dev` → `+ createInvoice`.
- [ ] **Step 3: Commit (our repo)** — `feat(rillet): ship createInvoice (surface, probe)`.
- [ ] **Step 4: STOP — ask the maintainer** to approve one live sandbox write (Create Invoice) and to provide the three
  `RILLET_TEST_*` ids for `.env`. Then: `RILLET_LIVE_WRITE=1 npm run test:live -- invoice.write` → PASS; record the invoice id in the log.
- [ ] **Step 5: STOP — maintainer publishes** (`builder publish rillet --org dev --confirm dev` after pushing `DEV-51920`);
  then `npm run builder -- status rillet --org dev` → record = live v5; commit `published/dev.json` as `chore(rillet): record v5 published to dev`.

### Task 3: Step test harness, fixtures, and moving the DEV-only steps

**Files:**
- Modify: `tools/run-tests.mjs` (also walk `integrations/`, same skip rules)
- Move (`git mv`) to `integrations/rillet-dev/steps/`: `get-payload.cjs`, `build-customer.cjs`, `build-account-response.cjs`,
  `create-customer.cjs`, `create-invoice.cjs`, `find-customer.cjs`, `get-dummy-payload.cjs`, `get-dummy-account-input.cjs`,
  `get-dummy-error.cjs`, `validate-rillet-settings.cjs`; update the paths in `integrations/rillet-dev/README.md`.
  (Report Error files stay in `integrations/rillet/steps/` for later.)
- Create: `integrations/rillet/fixtures/invoice-posted.json`, `integrations/rillet/steps/_harness.mjs`

**Interfaces:**
- Produces: `invoice-posted.json` = the body the router posts (router `getPayload`): `{ dataPayload, account, entityId,
  entity: "INVOICE", customerExternalId }`, invented values, same keys and types as `stuff/invoice-event.json`
  (`Payload` → `dataPayload`, `Id` → `entityId`, `CustomerExternalId` → `customerExternalId`). Pinned values the tests use:
  `account.id: "ACCT-0001"`, `account.name: "Acme Test Inc."`, `entityId: "INV-ID-0001"`, `customerExternalId: "TENANT-0001"`,
  `invoice.invoiceNumber: "INV-1001"`, `invoice.currency: "USD"`, `invoiceDate: 1793952000`, `dueDate: 1796544000`,
  `billingContact` complete (US, with `state`, `email: "billing@example.com"`), two `invoiceItems`:
  `{ id: "LINE-1", chargeId: "CHRG-1", quantity: 1, amount: 1200, taxAmount: 103.95, periodStartDate: 1793952000, periodEndDate: 1825488000 }` and
  `{ id: "LINE-2", chargeId: "CHRG-UNKNOWN", quantity: 2, amount: 0.3, taxAmount: 0 }` (no period);
  `dataPayload.plans` with one plan whose charge `{ id: "CHRG-1", name: "enterprise", displayName: "Enterprise Plan" }`.
- Produces: `_harness.mjs` exports `loadStep(relPath)` (CommonJS load via `createRequire`), `fixture(name)` (deep copy),
  `run(step, stepResults, configVars = { "External Reference Type": "dealhub", "Rillet Subsidiary Id": "SUB-1", "Rillet Product Id": "PROD-1" })`
  → the step's `data`, with a silent `logger`.

- [ ] **Step 1:** Extend `run-tests.mjs`; add `integrations/rillet/steps/harness.test.mjs` with one test
  `fixture has the router shape` (keys above present, `invoiceItems.length === 2`).
- [ ] **Step 2:** `npm test` → the new test runs and passes, existing count + 1.
- [ ] **Step 3:** `git mv` the files, fix `rillet-dev/README.md` paths; `npm run secrets -- --staged` clean.
- [ ] **Step 4: Commit** — `test(rillet): step test harness and router-shaped invoice fixture; move DEV-only steps`.

### Task 4: Dealhub Billy component card

- [ ] **Step 1:** `npm run cards`; confirm `docs/prismatic/components/dealhub-billy.md` lists `dealhubCallback` with input keys
  `connectionInput`, `customerExternalId`, `debugInput`, `entity`, `entityData`, `entityId` (seen in the Xero exports). If no
  card appears, find out why from `tools/cards/config.json` sources before going on.
- [ ] **Step 2: Commit** — `docs(cards): dealhub-billy card` (only card diffs).

### Task 5: Create Account Rillet steps

**Files:** Create in `integrations/rillet/steps/`: `get-account-input.cjs`, `build-customer.cjs`, `build-account-response.cjs`, and `account.test.mjs`.

**Interfaces** (step ids as the designer derives them from the names in Task 7):
- `getAccountInput` reads `stepResults.createAccountRilletTrigger.results.body.data`. Accepts the Invoice Posted invoke
  shape `{ id, encodedId, account, billingContact, shippingContact, customerExternalId }` and NetSuite's direct shape (same
  keys minus `id`). Returns `{ accountId: account.id, name, customerExternalId, billingContact, shippingContact }`.
- `buildCustomer` reads `getAccountInput`; returns the Rillet customer body: `name`, `external_references: [{ type: configVars["External Reference Type"], id: accountId }]`,
  `billing_addresses: [address]` only when street, city, zip and country are all present (`line1`, `city`, `postal_code`,
  `country`, `state` when present — exact Rillet keys from `CustomerRequest` in `docs/apps/rillet/openapi.json` via `jq`),
  `emails: [{ email, type: "MAIN_SENDER" }]` when present. Start from `rillet-dev/steps/build-customer.cjs` (`toAddress`,
  `buildEmails`); drop payment terms (not in the spec).
- `buildAccountResponse` reads `findCustomer.results` (`{ found, customer }`: a component action's `data` becomes the
  step's results) and `createCustomer.results` (the customer; absent when found); returns `{ response: { id, tranId: accountId }, callback: { customerExternalId, status: "SUCCESS", internalId: id, externalId: accountId, message } }`,
  message `"Rillet customer found."` or `"Rillet customer created."`.

- [ ] **Step 1: Failing tests** (`account.test.mjs`, fixture-built trigger bodies):
  - `getAccountInput reads the invoke shape` and `… the direct shape` → `accountId: "ACCT-0001"`, `customerExternalId: "TENANT-0001"`
  - `getAccountInput fails without an account id` → throws `/^MAPPING_INCOMPLETE:/`
  - `buildCustomer maps name, reference, address and email` → `external_references: [{ type: "dealhub", id: "ACCT-0001" }]`, one billing address, `emails[0].type === "MAIN_SENDER"`
  - `buildCustomer omits an incomplete address` (no `zipcode`) → no `billing_addresses`, still a `name`
  - `buildCustomer fails on a blank name without quoting data` → `/^MAPPING_INCOMPLETE:/`
  - `buildAccountResponse uses the found customer` (create absent) and `… the created customer` → `{ response: { id: "CUS-1", tranId: "ACCT-0001" } }`, `callback.status === "SUCCESS"`
- [ ] **Step 2:** `npm test` → these fail (files missing).
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5: Commit** — `feat(rillet): Create Account Rillet code steps`.

### Task 6: Invoice Posted steps

**Files:** Create in `integrations/rillet/steps/`: `get-invoice-payload.cjs`, `build-invoice.cjs`, `build-invoice-response.cjs`, `invoice.test.mjs`.

**Interfaces:**
- `getInvoicePayload` reads `stepResults.invoicePostedTrigger.results.body.data`; returns `{ invoiceId: entityId,
  customerExternalId, invoice, charges: { [chargeId]: displayName || name }, accountFlowInput: { id: account.id, encodedId: account.id, account, billingContact, shippingContact, customerExternalId } }`.
- `buildInvoice` reads `getInvoicePayload` and `syncAccount.results` (Invoke Flow); customer id = `results.id ?? results.data?.id`,
  else throw `CUSTOMER_NOT_FOUND_IN_ERP:`. Returns the body: `scope`, `customer_id`, `subsidiary_id` (config var),
  `invoice_number`, `invoice_date`, `due_date` (when present), `external_references` (invoiceId), `items[]`: `product_id`
  (config var), `description` (charge name, else `"Line <invoiceLineNumber or index+1>"`), `quantity`, `total_amount`,
  `tax_amount`, `revenue.period` (when both dates), `external_references` (line id). Reuse `money`/`toMinor`/`currencyDecimals`
  from `rillet-dev/steps/get-payload.cjs`; `toDate` in UTC.
- `buildInvoiceResponse` reads `findInvoice.results` (`{ found, invoice }`), `createInvoice.results` (`{ held, invoice | proposal }`, absent when found),
  `getInvoicePayload`; returns `{ id: invoice.id, tranId: invoice.invoiceNumber }`; `held: true` → throw `INVOICE_PENDING_APPROVAL_IN_ERP: invoice <number> waits for approval in Rillet.`

- [ ] **Step 1: Failing tests** (`invoice.test.mjs`):
  - `getInvoicePayload builds the account flow input` → `accountFlowInput.id === "ACCT-0001"`, `charges["CHRG-1"] === "Enterprise Plan"`
  - `buildInvoice maps the fixture` → `scope: "REVENUE_RECOGNITION_ONLY"`, `customer_id: "CUS-1"`, `subsidiary_id: "SUB-1"`,
    `invoice_date: "2026-11-06"`, `external_references: [{ type: "CUSTOMER_CUSTOM", id: "INV-ID-0001" }]`, no top-level `tax_amount`, item 1 `external_references: [{ type: "CUSTOMER_CUSTOM", id: "LINE-1" }]`,
    item 1 `{ product_id: "PROD-1", description: "Enterprise Plan", total_amount: { amount: "1200.00", currency: "USD" }, tax_amount: { amount: "103.95", currency: "USD" }, revenue: { period: { start: "2026-11-06", end: "2027-11-05" } } }`,
    item 2 `description: "Line 2"`, `total_amount.amount === "0.30"`, no `revenue`
  - `buildInvoice rounds per currency` (JPY, amount 1234.6 → `"1235"`)
  - `buildInvoice reads the customer id from a wrapped invoke result` (`{ data: { id: "CUS-1" } }`) and `fails without one` → `/^CUSTOMER_NOT_FOUND_IN_ERP:/`
  - `buildInvoiceResponse uses the found invoice`, `… the created invoice` → `{ id: "RIN-1", tranId: "INV-1001" }`
  - `buildInvoiceResponse refuses a held invoice` → `/^INVOICE_PENDING_APPROVAL_IN_ERP:/`
- [ ] **Step 2:** `npm test` → fail. **Step 3:** implement. **Step 4:** `npm test` → pass.
- [ ] **Step 5: Commit** — `feat(rillet): Invoice Posted code steps`.

### Task 7: Dealhub Callback step and the build sheet

**Files:** Create `integrations/rillet/steps/parse-callback.cjs`, `integrations/rillet/steps/callback.test.mjs`, `integrations/rillet/README.md`. Modify `integrations/rillet/TARGET.md` (§12 change log line).

**Interfaces:**
- `parseCallback` reads `stepResults.dealhubCallbackTrigger.results.body.data` (router shape
  `{ payload, entityId, entity, flowName, status, entityType }`); returns `{ id: entityId, entity, customerExternalId: payload.customerExternalId, payload }`;
  on `status === "FAILURE"`, `payload.message = "<flowName> execution FAILED, message: <message as text>"` (objects → their `message`, else JSON).

- [ ] **Step 1: Failing tests:** `passes a SUCCESS payload through`; `prefixes a FAILURE message with the flow name`; `turns an object error into text`.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5: Build sheet** `integrations/rillet/README.md` (dry tables, like `rillet-dev/README.md`): integration name
  "Rillet", category "Accounting & Finance", org "DealHub - EU - Dev"; config page "Configuration" with the four vars of
  spec §5.3 plus the scoped "Dealhub Billy Connection" (select the existing scoped var, as in Xero); then per flow, in
  order: step name → component/action → inputs (`cv:` / `ref:` / value) → source file. Step names must yield the ids used
  in Tasks 5–7 (`createAccountRilletTrigger`, `getAccountInput`, `findCustomer`, `customerExists` branch, `buildCustomer`,
  `createCustomer`, `buildAccountResponse`, `sendAccountCallback` (`onError: ignore`, `debugInput: "false"`), `Return Account Response`;
  `invoicePostedTrigger`, `getInvoicePayload`, `syncAccount` (Invoke Flow → `Create Account Rillet`, data = `ref:getInvoicePayload.results.accountFlowInput`),
  `findInvoice`, `invoiceExists` branch, `buildInvoice`, `createInvoice`, `buildInvoiceResponse`, `Return Invoice Response`;
  `dealhubCallbackTrigger`, `parseCallback`, `dealhubCallback` (`onError: ignore`), `Return Callback Response`).
  Input keys only from the cards (`cross-flow.md`, `stop-execution.md`, `dealhub-billy.md`) and the component source.
  Add the mocked-run payloads (fixture; the router callback body) and the DealHub hand-off checklist from spec §6.5.
- [ ] **Step 6:** `npm test` green; `npm run secrets -- --staged` clean. **Commit** — `docs(rillet): MVP build sheet, Dealhub Callback step`.

### Task 8: Build in DEV, mocked runs, export (with the maintainer)

- [ ] **Step 1: STOP — ask the maintainer** to approve creating "Rillet" in DealHub DEV. The maintainer builds it from the
  build sheet (pasting the step files); I check each flow with them.
- [ ] **Step 2: Mocked runs** in the designer, test config: Rillet sandbox connection, sandbox subsidiary/product ids.
  1. Create Account Rillet with the invoke-shape body → customer created (sandbox write, approved for Create Customer), response `{ id, tranId: "ACCT-…" }`. Re-run → found, no second customer.
  2. Invoice Posted with the fixture → invoice created; **record the actual shape of `syncAccount.results`** (Review Focus 4). Re-run → found, no second invoice.
  3. Dealhub Callback with the router's callback body → `parseCallback` output correct; `dealhubCallback` failing without a Billy connection is ignored.
  Use unique ids per run (`ACCT-<n>`, `INV-ID-<n>`, `INV-<n>`) so earlier sandbox records don't mask creates.
- [ ] **Step 3: Check the open items** on the created sandbox invoice: totals vs the fixture (no double tax), dates, period. Note results in `docs/apps/rillet.md`.
- [ ] **Step 4: Export** → `integrations/rillet/rillet-export.yml`; `node tools/iview/iview.mjs check` (0 errors), `npm run secrets`, search the YAML by hand for endpoint keys; `npm run cards` (rillet card appears). Commit `feat(rillet): MVP integration export (DEV)`.
- [ ] **Step 5:** Arc 0005 tasks/log, TARGET change log, memory log. Commit `docs(rillet): MVP ready for DealHub hand-off`.
