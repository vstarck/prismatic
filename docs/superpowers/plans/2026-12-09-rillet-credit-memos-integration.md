# Rillet credit memos, part 2: integration flows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two flows: "Credit Memo Sync" creates a posted DealHub memo in Rillet once, and "Credit Memo Application Sync"
(FIFO) applies it to an invoice once. Both answer the router `{ id, tranId }` or `{ error }`.

**Architecture:**
- The memo flow reuses Invoice Posted's pieces:
  - Get Subsidiary, Account Sync and the three product-mapping steps;
  - its own "Check Lines" step has the same id and output shape, so Get New SKUs and Resolve Products read it
    unchanged.
- The application flow is three code steps (input, checks, response) around rillet Get Credit Memo, Get Invoice and
  Reconcile Credit Memo Applications.
- Every refusal is 200 `{ error }` before any Rillet write.

**Tech Stack:** Node 26 CommonJS steps, node:test (`steps/_harness.mjs`), `integrations/rillet/build-yaml.mjs` →
`rillet.yml`, `tools/iview`, `prism` (profile `dealhub-dev`).

**Spec:** `docs/superpowers/specs/2026-12-09-rillet-credit-memos-design.md`. Starts after part 1
(`2026-12-09-rillet-credit-memos-component.md`) is published as rillet v26 and its probe results are in
`docs/apps/rillet.md`.

## Global Constraints

- All rillet steps pin **version 26** (`C.rillet`). Flow names exactly `Credit Memo Sync` and
  `Credit Memo Application Sync` (the router routes by name).
- No stop step name contains "account" (the router labels the event by the last-ended step's name).
- Codes:
  - `VALIDATION_ERROR`, `MAPPING_INCOMPLETE`, `TAX_NOT_SUPPORTED`, `SUBSIDIARY_NOT_MAPPED`, `PRODUCT_NOT_MAPPED`;
  - `CREDIT_MEMO_NOT_FOUND_IN_ERP`, `INVOICE_NOT_FOUND_IN_ERP`, `CURRENCY_MISMATCH`, `BALANCE_MISMATCH`.

  Refusals answer **200** `{ error }`.
- Answers:
  - memo created → `{ id: <Rillet memo id>, tranId: <DealHub number>, message: "Success. Rillet created credit memo
    <number>." }`;
  - memo found → the same with `message: "Success. Rillet already had credit memo <number>."`;
  - applied → `{ id: <Rillet application id>, tranId: <settlement id>, message: "Success. Rillet applied <memo> to
    <invoice> (<amount> <currency>). Amount due now <due> <currency>." }`;
  - already applied → `message: "Success. Rillet already had this application of <memo> on <invoice>."`.
- Memo reference: type = config var "External Reference Type" (`dealhub`, as customers), id = the bare DealHub number.
  Rillet refuses `CUSTOMER_CUSTOM` on memos (probe, 2026-12-09; ledger ruling). Invoices keep `CUSTOMER_CUSTOM`.
- Idempotency Key `dealhub:credit-memo:<number>` is wired, and the memo flow has no queue (probe 2: the key is
  honoured). Rillet also refuses a duplicate memo number (`DuplicateExternalCreditMemoNumber`).
- Amounts are compared in minor units (as `check-payment.cjs`). Rillet amounts are strings with 2 decimals.
- Step files: header ≤ 3 comment lines; neighbours' helpers (`assert`, `toDate` as `build-invoice.cjs`, money as
  `build-line.cjs`); logs carry ids, amounts and codes only. Never hand-edit `rillet.yml`.
- Fixtures are sanitized from `.tmp/credit-memo/` bodies:
  - ids → `CM-0001`, `APP-0001`, `ENT-0001`, `TENANT-0001`, `ACCT-0001`, `INV-1001`;
  - ERP ids → `RCM-1`, `RIN-1`;
  - no names or emails.
- Prismatic writes (imports, publish, instance update) only with the maintainer's approval at that moment.

## Review Focus

- A memo that already has an application on another invoice → kept unchanged in the posted set. The reconcile endpoint
  would otherwise delete it (Task 3 test).
- A memo line with `startDate` = `endDate` (a one-day period) → the period is one day, never end before start (Task 2
  test).
- Amount `0.1 + 0.2`-style floats or numeric strings (`"50"`) → `"0.30"` / `"50.00"`, compared in cents (Task 3 test).
- A memo whose `remaining_amount` is 0 (already used elsewhere) → `BALANCE_MISMATCH`, no write (Task 3 test).
- Rillet returns the invoice's reference type as `Customer_Custom`, and the memo's as `dealhub` (any case) → both
  still count as ours (Task 3 test).

---

### Task 1: Shared steps read either payload

**Files:** Modify `steps/get-invoice-payload.cjs`, `steps/get-subsidiary.cjs`, `steps/check-lines.cjs`,
`steps/resolve-products.cjs`. Tests: `steps/invoice.test.mjs`, `steps/product.test.mjs` (existing).

**Interfaces:**
- Produces:
  - `getInvoicePayload.results.document` = `"invoice <invoiceNumber>"`, and `checkLines.results.document` (the same
    label).
  - `get-subsidiary.cjs` reads `(stepResults.getInvoicePayload ?? stepResults.getCreditMemoPayload).results` →
    `{ entity, document }`. Its messages say `<document>` where they said `invoice <number>`.
  - `resolve-products.cjs` names `checkLines.results.document` in `PRODUCT_NOT_MAPPED`.
  - Output shapes are otherwise unchanged.

- [ ] **Step 1: Failing tests.** Add to the existing tests:
  - Get Subsidiary with only `getCreditMemoPayload` `{ entity, document: "credit memo CM-0001" }` → the mapped
    subsidiary; with no entity → throws `MAPPING_INCOMPLETE: credit memo CM-0001 has no entity.`
  - Resolve Products with `checkLines.document` `"credit memo CM-0001"` → error starts
    `PRODUCT_NOT_MAPPED: credit memo CM-0001:`.

  The invoice messages stay byte-identical.
- [ ] **Step 2:** `node --test integrations/rillet/steps/` → the new tests FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `refactor(rillet): subsidiary and product steps name their document, for credit memos`.

### Task 2: Credit Memo Sync steps

**Files:**
- Create:
  - `steps/credit-memo-payload.cjs`, `steps/credit-memo-lines.cjs`, `steps/build-credit-memo.cjs`,
    `steps/credit-memo-response.cjs`;
  - `fixtures/credit-memo-sync.json` (shape `{ dataPayload, entityId, entity, customerExternalId }`).
- Test: `steps/credit-memo.test.mjs`.

**Interfaces:**
- Produces:
  - `getCreditMemoPayload.results` (reads `creditMemoSyncTrigger.results.body.data`). Either `{ valid: false,
    response: { error } }`, or `{ valid: true, … }` with:
    - `number`, `document: "credit memo <number>"`, `date` (`creditMemoDate`, else `postedDate`, as YYYY-MM-DD),
      `currency`;
    - `entity: { entityId, displayId, name }`, `customerExternalId`;
    - `lineItems` (raw), `charges` (chargeId → name), `catalog` (`{ planOfCharge, plans, products }`);
    - `idempotencyKey: "dealhub:credit-memo:<number>"`;
    - `accountSyncRequest`: as `get-invoice-payload.cjs`'s, with `eventType: "Credit Memo Sync"`, `syncSourceId`
      `<number>`, and `billingAddress`/`billingEmail` null.
  - `checkLines.results` (file `credit-memo-lines.cjs`, step name "Check Lines"). Either `{ valid: false,
    response: { error } }`, or `{ valid: true, document, skus, lines }`:
    - `lines: [{ id: lineNo, lineNo, charge, sku, amount: "80.00", start, end }]`, with `lineNo` = 1-based index as a
      string;
    - the SKU comes from chargeId → the plan whose `charges` holds it → `plan.productId` → `products[id].sku`, own keys
      only.
  - `buildCreditMemo.results` = Rillet's body:
    - `{ credit_memo_number, customer_id: syncAccount.results.id, subsidiary_id: getSubsidiary.results.subsidiaryId,
      credit_memo_date, external_references: [{ type: <config var "External Reference Type">, id: number }], items }`;
    - each item = `{ description: charge || "Line <n>", price: { product_id, quantity: 1, amount_per_unit: { amount,
      currency } }, revenue: { period: { start, end } } }`;
    - `revenue` is set only when both dates exist; the end is exclusive minus one day and never before the start, as
      `build-line.cjs`.
  - `buildCreditMemoResponse.results` = `{ response: { id, tranId, message } }`. It reads `findCreditMemo` `{ found,
    creditMemo }`, and `createCreditMemo` `{ creditMemo }` when that step ran.

- [ ] **Step 1: Failing tests** (fixture through the harness; config as `CONFIG_VARS`):
  - payload, the fixture → `valid`, `number: "CM-0001"`, `document`, the date from `creditMemoDate`, `currency: "USD"`,
    `idempotencyKey`, `accountSyncRequest.eventType` and `syncSourceId`. Refusals:
    - status `DRAFT` → `VALIDATION_ERROR: credit memo CM-0001 is DRAFT, not POSTED.`;
    - no `lineItems` → `MAPPING_INCOMPLETE: credit memo CM-0001 has no lines.`;
    - no account id or no currency → `MAPPING_INCOMPLETE` naming the field;
    - no body → `MAPPING_INCOMPLETE: the credit memo event has no body.`
  - lines:
    - the fixture → `skus` and one line with `amount: "80.00"`;
    - a one-day period (start = end) → `start` = `end`;
    - taxAmount 5 on line 2 → `TAX_NOT_SUPPORTED: credit memo CM-0001 line 2 has tax (5); Rillet credit memos need a
      tax rate DealHub doesn't send.`;
    - amount -1 → `VALIDATION_ERROR` naming the line;
    - all amounts 0 → `VALIDATION_ERROR: credit memo CM-0001 has a zero total.`;
    - a chargeId in no plan, or `"__proto__"` → `MAPPING_INCOMPLETE: credit memo CM-0001 line 1 has no plan for its
      charge.`;
    - a product without `sku` → `MAPPING_INCOMPLETE` naming the line;
    - 101 distinct SKUs → `VALIDATION_ERROR` (as check-lines).
  - build: the body exactly as in Interfaces, for the fixture with `syncAccount.results.id` `RCU-1`, `subsidiaryId`
    `SUB-1`, `productByLine { "1": "RP-1" }`.
  - response:
    - created `{ creditMemo: { id: "RCM-1" } }` → `{ id: "RCM-1", tranId: "CM-0001", message: "Success. Rillet created
      credit memo CM-0001." }`;
    - found → `"Success. Rillet already had credit memo CM-0001."`.
- [ ] **Step 2:** `node --test integrations/rillet/steps/credit-memo.test.mjs` → FAIL.
- [ ] **Step 3:** Implement the four steps.
- [ ] **Step 4:** Same command → PASS; `npm test`.
- [ ] **Step 5: Commit** `feat(rillet): Credit Memo Sync steps: event, lines, Rillet body, router answer`.

### Task 3: Credit Memo Application Sync steps

**Files:**
- Create: `steps/application-input.cjs`, `steps/check-application.cjs`, `steps/application-response.cjs`,
  `fixtures/credit-memo-application.json`.
- Test: `steps/credit-memo-application.test.mjs`.

**Interfaces:**
- Produces:
  - `getApplicationInput.results` (reads `creditMemoApplicationSyncTrigger.results.body.data`). Either `{ valid: false,
    response: { error } }`, or `{ valid: true, … }` with:
    - `settlementId`, `creditMemoId` (`creditMemoSyncData.erpInternalId`), `invoiceId` (`invoiceSyncData.erpInternalId`),
      `creditMemoNumber`, `invoiceNumber`;
    - `amount: "50.00"`;
    - `date` (`appliedOn` → YYYY-MM-DD, a future day → today);
    - `expectedInvoiceBalance` and `expectedCreditMemoBalance`: strings with 2 decimals, or null.
  - `checkApplication.results` (reads `getApplicationInput`, `getCreditMemo` `{ found, creditMemo }`, `getInvoice`
    `{ found, invoice }`) is one of:
    - `{ ok: true, alreadyApplied: false, creditMemoId, applications, label }`;
    - `{ ok: true, alreadyApplied: true, applicationId, label }`;
    - `{ ok: false, response: { error } }`.

    Here `applications` is the full set `[{ invoice_id, amount: { amount, currency }, application_date }]`. `label` is
    `{ creditMemoNumber, invoiceNumber, settlementId, amount, currency, dueAfter }`.
  - `buildApplicationResponse.results` = `{ response: { id, tranId, message } }`. It reads `checkApplication`, and
    `applyCreditMemo.results.creditMemo` (the application whose `invoice_id` is ours) when that step ran.

- [ ] **Step 1: Failing tests.** The base case:
  - memo `{ id: "RCM-1", customer_id: "RCU-1", remaining_amount: { amount: "80.00", currency: "USD" }, applications: [{
    id: "RA-9", invoice_id: "RIN-7", amount: { amount: "10.00", currency: "USD" }, application_date: "2026-12-01" }],
    external_references: [{ type: "dealhub", id: "CM-0001" }] }`;
  - invoice `{ id: "RIN-1", customer_id: "RCU-1", amount_due: { amount: "1000.00", currency: "USD" },
    external_references: [{ type: "Customer_Custom", id: "INV-1001" }] }`.

  Tests:
  - input:
    - the fixture → the Interfaces values;
    - `applicationType` `UNAPPLY_CREDIT` → `VALIDATION_ERROR: credit memo application APP-0001: application type
      UNAPPLY_CREDIT is not supported.`;
    - no memo ERP id → `CREDIT_MEMO_NOT_FOUND_IN_ERP: credit memo CM-0001 is not in Rillet yet: sync it, then resync
      the application.`;
    - no invoice ERP id → `INVOICE_NOT_FOUND_IN_ERP: invoice INV-1001 is not in Rillet yet …`;
    - amount 0 → `VALIDATION_ERROR`;
    - amount `0.1+0.2` → `"0.30"`; amount `"50"` → `"50.00"`.
  - check:
    - base → `applications` = `[RIN-7's application unchanged, { invoice_id: "RIN-1", amount: { amount: "50.00",
      currency: "USD" }, application_date }]`;
    - an existing 20.00 on RIN-1 → its amount becomes `"70.00"` with its date kept;
    - an existing 50.00 on RIN-1 → `alreadyApplied`, `applicationId`;
    - expected balances 1000 / 80 with Rillet at 950 / 30 → `alreadyApplied`;
    - expected balances 1000 / 80 with Rillet at 999 / 80 → `BALANCE_MISMATCH` naming both;
    - no expected balances and remaining 0 → `BALANCE_MISMATCH: credit memo CM-0001 has 0.00 USD left; the application
      is 50.00 USD.`;
    - amount due 49.99 → `BALANCE_MISMATCH` naming both;
    - memo or invoice not found, or without our reference → the `…_NOT_FOUND_IN_ERP` codes;
    - customers differ → `VALIDATION_ERROR`;
    - EUR invoice → `CURRENCY_MISMATCH`.
  - response:
    - applied (the reconciled memo has `{ id: "RA-1", invoice_id: "RIN-1" }`) → `{ id: "RA-1", tranId: "APP-0001",
      message: "Success. Rillet applied CM-0001 to INV-1001 (50.00 USD). Amount due now 950.00 USD." }`;
    - already applied → `id` = `applicationId`, with the already message;
    - reconciled memo without RIN-1 → throws `CREDIT_MEMO_APPLY_FAILED: Rillet kept no application of CM-0001 on
      INV-1001.`
- [ ] **Step 2:** `node --test integrations/rillet/steps/credit-memo-application.test.mjs` → FAIL.
- [ ] **Step 3:** Implement. First failure wins, in the order of the spec's Check Application.
- [ ] **Step 4:** Same command → PASS; `npm test`.
- [ ] **Step 5: Commit** `feat(rillet): Credit Memo Application Sync steps: input, Campfire's checks, full application set`.

### Task 4: The two flows, mocked runs, docs

**Files:** `build-yaml.mjs`, `yaml.test.mjs`, `mocked-runs.mjs` and its test, `README.md`, `TARGET.md`, `rillet.yml`,
`arc/0009-rillet-credit-memos.md`.

**Interfaces:** Consumes the step ids of Tasks 2–3 and the v26 action keys and inputs (part 1).

- **"Credit Memo Sync"** (async, no queue), steps in this order:
  1. `Credit Memo Sync Trigger`.
  2. `Get Credit Memo Payload`, then `Payload Valid` (Else: `Return Input Error`, ref `getCreditMemoPayload.results.response`).
  3. `Check Lines`, then `Lines Valid` (Else: `Return Line Error`).
  4. `Get Subsidiary`.
  5. `Sync Account` (invokeFlow `Account Sync`, data `getCreditMemoPayload.results.accountSyncRequest`), then
     `Account Synced` (Else: `Return Customer Error`, ref `syncAccount.results.failure`).
  6. `Find Credit Memo` (rillet `findCreditMemoByExternalReference`: `customerId` ← `syncAccount.results.id`, type
     cv `External Reference Type`, id ← `getCreditMemoPayload.results.number`), then `Credit Memo Exists`:
     - Yes: none.
     - Else:
       1. `Find Products`, `Get New SKUs`, `Has New SKUs` → `Add Field Values`, all as Invoice Posted.
       2. `Resolve Products`, then `Products Resolved` (Else: `Return Product Error`).
       3. `Build Credit Memo`.
       4. `Create Credit Memo` (rillet: `creditMemo` ← `buildCreditMemo.results`, plus `idempotencyKey` ←
          `getCreditMemoPayload.results.idempotencyKey`).
  7. `Build Credit Memo Response`, then `Return Credit Memo Response`.

  All stops answer 200.
- **"Credit Memo Application Sync"** (async, `FIFO`), steps in this order:
  1. `Credit Memo Application Sync Trigger`.
  2. `Get Application Input`, then `Input Valid` (Else: `Return Input Error`).
  3. `Get Credit Memo` (rillet, `creditMemoId` ← input).
  4. `Get Invoice` (rillet, `invoiceId` ← input).
  5. `Check Application`, then `Application OK` (Else: `Return Application Error`).
  6. `Already Applied`:
     - Yes: none.
     - Else: `Apply Credit Memo` (rillet `reconcileCreditMemoApplications`: `creditMemoId`, `applications` ←
       `checkApplication.results.*`).
  7. `Build Application Response`, then `Return Application Response`.

- [ ] **Step 1: Failing tests.**
  - `yaml.test.mjs`:
    - the order, inputs, stops and `queueConfig` above;
    - every rillet step pins 26;
    - flow count 11;
    - no stop name contains "account".
  - `mocked-runs.test.mjs`:
    - 14: a memo (`--tag`);
    - 15: run 14 again (found, not created);
    - 16: an unknown SKU (`PRODUCT_NOT_MAPPED`);
    - 17: an application of run 14's memo (`--rillet-memo <id> --rillet-id <invoice id> --invoice <number> --amount
      <n>`);
    - 18: run 17 again (already applied);
    - 19: run 17 for 999999 (`BALANCE_MISMATCH`);
    - 20: `UNAPPLY_CREDIT`.

    Bodies come from the two fixtures, with numbers `CM-TEST-<tag>` and settlement `APP-<tag>`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS; `node integrations/rillet/build-yaml.mjs --write`; `iview check` with no errors;
  `prism integrations validate-yaml integrations/rillet/rillet.yml` → valid.
- [ ] **Step 5: Docs.**
  - README: build sheet for both flows; the queue note (router reads at 100 s; a run still queued then gets a wrong
    callback; Resync).
  - TARGET: the Q23 answer; the credit memos row; change log.
  - Arc 0009 tasks and log.
- [ ] **Step 6: Commit** `feat(rillet): Credit Memo Sync and Credit Memo Application Sync flows (Campfire's way)`.

### Release (maintainer approval at each step)

1. Back up the DEV draft and commit it; replace-import; check the re-export == `rillet.yml` and that the existing flows'
   test URLs are unchanged.
2. Designer runs 14–20 on sandbox data. Runs 14, 17 and 18 write to Rillet: get approval first.
3. Publish (v35), then update the instance.
4. End to end:
   - The maintainer uses "Sync To ERP" on CM-000002, then applies it to DH-UK0000000004.
   - We read both runs and callbacks, and the invoice's settlements from DealHub (`getPaymentsByInvoiceInternalId`):
     the input for approach B.
   - Tick arc 0009's exit criteria.
