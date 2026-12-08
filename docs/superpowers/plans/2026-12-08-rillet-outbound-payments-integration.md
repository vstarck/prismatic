# Rillet: DealHub → Rillet payments (integration part) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The "Payment Sync" flow records a DealHub payment on its Rillet invoice; the instance runs one payment
direction (None / Outbound / Inbound); the Subsidiaries page comes from the rillet component (v23) with a Rillet Bank
Account column.

**Architecture:** Three code steps (input, checks, response) around rillet v23 actions (Get Invoice, List Bank
Accounts, List Invoice Payments, Create Invoice Payment) replace the placeholder; every refusal is a 200 `{ error }`
before any write. The "Payment Sync" picklist gates both directions. "Entity Subsidiary Mapping" switches to the
component data source; a hidden string var computes the DealHub entity list for its Key Options.

**Tech Stack:** Node 26 CommonJS steps, node:test, `integrations/rillet/build-yaml.mjs` → `rillet.yml`, `tools/iview`,
`prism` (profile `dealhub-dev`).

**Spec:** `docs/superpowers/specs/2026-12-08-rillet-outbound-payments-design.md`.

## Global Constraints

- All rillet steps pin **version 23** (`C.rillet`).
- "Payment Sync" config var: `picklist`, `pickList: ['None', 'Outbound (DealHub -> Rillet)', 'Inbound (Rillet -> DealHub)']`,
  `defaultValue: 'None'`, org-only, `meta: { visibleToCustomerDeployer: false, visibleToOrgDeployer: true }`,
  description `The one payment direction this instance runs. None (default): no payment syncs until someone sets it on
  purpose. A tenant runs one direction.`
- Event (real, 2026-12-08): `body.data` = `{ entity, entityId, customerExternalId, dataPayload: { payment,
  settlementApplication, invoiceSyncData, accountSyncData } }`; see `docs/apps/dealhub-billy.md` "Real event".
- Codes (PRD Story 11): `PAYMENT_SYNC_OFF`, `VALIDATION_ERROR`, `INVOICE_NOT_FOUND_IN_ERP`, `CURRENCY_MISMATCH`,
  `AMOUNT_MISMATCH`, `CASH_ACCOUNT_NOT_MAPPED`. Refusals answer **200** `{ error }` (the router reads `error`).
- Success answer: `{ id: <Rillet payment id>, tranId: <Rillet payment id>, message }`, message `Success. Rillet recorded
  the payment on <invoice number>. Rillet invoice status: <PAID|PARTIALLY_PAID>.`; already recorded: `Success. Rillet
  already had this payment on <invoice number>.`
- Idempotency Key: `dealhub:payment:<settlementApplication.id>`.
- Step files: header ≤ 3 comment lines, neighbours' helpers (`assert`, `toDate` rounding as `build-invoice.cjs`, money
  rounding as `build-line.cjs`), no payload logging (ids, amounts, codes only). Never hand-edit `rillet.yml`.
- Saved Subsidiaries rows keep their keys: `DealHub Entity`, `Rillet Subsidiary`, `DealHub Bank Account`; new
  `Rillet Bank Account`.
- Prismatic writes (imports, a scratch integration, publish) only with the maintainer's approval at that moment.

## Review Focus

- A payment whose invoice's amount due is exactly the amount → recorded (not `AMOUNT_MISMATCH`); 1¢ over → refused
  (Task 4 test).
- `settlementApplication.amount` differing from `payment.amount` (a payment split over invoices) → the application's
  amount is booked (Task 4 test).
- A Subsidiaries row with the entity typed by display id (`ENT-1`) → found through the invoice's subsidiary (Task 4 test).
- A row whose Rillet Bank Account belongs to another subsidiary, or is INACTIVE → `CASH_ACCOUNT_NOT_MAPPED` (Task 4 test).
- "Payment Sync" still holding `As DealHub` (instances upgraded from v32) → both directions refuse with the expected
  values named (Task 2 test).

---

### Task 1: Spike: the Subsidiaries form wiring in a scratch integration

The open question: does a hidden `runCodeString` config var's value reach the component form's Key Options input?

- [ ] **Step 1:** In `.tmp/form-spike/` (git-ignored) build a minimal integration YAML with `build-yaml.mjs`'s helpers or
  by hand: "Rillet Connection", "DealHub API Key" (string), **"DealHub Entities"** (`dataType: string`, `dataSource:
  { component: code v11, key: runCodeString }`, inputs `code` = `steps/dealhub-entities.cjs` draft, `connection` = cv
  Rillet Connection, `contextValue` = cv DealHub API Key, all `meta` hidden), **"Entity Subsidiary Mapping"**
  (`dataSource: { component: rillet v23, key: subsidiaryMapping }`, inputs `connection`, `contextValue: ''`,
  `keyColumn: 'DealHub Entity'`, `keyOptions` = cv DealHub Entities, `extraColumns` = the DealHub Bank Account column
  JSON), one trivial flow. `prism integrations validate-yaml` → valid.
- [ ] **Step 2 (approval):** import it as a **new** integration "DEV – Rillet Form Spike"; the maintainer opens the
  designer's test configuration with the DEV DealHub API Key and reports: entity dropdown? bank dropdown? which page
  must "DealHub Entities" sit on (Configuration or Subsidiaries) and may it be hidden? Export it and record the keys
  Prismatic wrote in `docs/prismatic/yaml-format.md`.
- [ ] **Step 3:** Ledger the outcome as a ruling for Task 3: Key Options fed (page and visibility as found), or entities
  typed (Key Options unset, "DealHub Entities" not built). Delete the scratch integration (approval).

### Task 2: The payment direction setting

**Files:** Modify `integrations/rillet/build-yaml.mjs` (config var), `steps/get-payments-input.cjs`; Test
`steps/payments.test.mjs`, `yaml.test.mjs`.

**Interfaces:**
- Produces: `const DIRECTIONS = { none: 'None', outbound: 'Outbound (DealHub -> Rillet)', inbound: 'Inbound (Rillet -> DealHub)' }`
  (the same strings in each step that checks); `getInput.results` unchanged (`{ invoiceId, shouldContinue, reason? }`).

- [ ] **Step 1: Failing tests:** `payments.test.mjs`: `Inbound (Rillet -> DealHub)` → `shouldContinue: true`; `None`,
  `Outbound (DealHub -> Rillet)` and empty → `shouldContinue: false, reason: "inbound_switched_off"` and an info log
  naming the setting; `As DealHub` and `Off` → throws `Payment Sync has an unknown value: expected None, Outbound
  (DealHub -> Rillet) or Inbound (Rillet -> DealHub)`. `yaml.test.mjs`: the var as in Global Constraints.
- [ ] **Step 2:** `node --test integrations/rillet/steps/payments.test.mjs integrations/rillet/yaml.test.mjs` → FAIL.
- [ ] **Step 3:** Implement; header comment: one direction per instance (design 2026-12-08), not DealHub's routing.
- [ ] **Step 4:** Same command → PASS; `npm test`; `node integrations/rillet/build-yaml.mjs --write`.
- [ ] **Step 5: Commit** `feat(rillet): Payment Sync setting is the instance's one direction (None, Outbound, Inbound)`.

### Task 3: The Subsidiaries page from the component

**Files:** Modify `build-yaml.mjs` (the two config vars; `C.rillet` 23); Create `steps/dealhub-entities.cjs`; Delete
`steps/subsidiary-form.cjs` and `steps/subsidiary-form.test.mjs`; Create `steps/dealhub-entities.test.mjs`; Modify
`yaml.test.mjs`.

**Interfaces:**
- Consumes: Task 1's ruling.
- Produces: config var "DealHub Entities" (if fed) whose value is a JSON string `[{ value: entityId, label: "<name>
  (<displayId>)" }]` or `"[]"`; "Entity Subsidiary Mapping" on rillet `subsidiaryMapping` v23.

- [ ] **Step 1: Failing tests:** `dealhub-entities.test.mjs` (fetch stubbed as `subsidiary-form.test.mjs` did): with a key,
  `GET <DEV host>/entities` → `{ result: '[{"value":"ENT-WNKGYB2","label":"ENT-1 (ENT-1)"}, …]' }`; without a key →
  `{ result: "[]" }` and no request; HTTP 401 or a network error → `{ result: "[]" }` and a warning without the key.
  `yaml.test.mjs`: "Entity Subsidiary Mapping" `dataSource` `{ component: rillet v23, key: subsidiaryMapping }`, inputs
  `keyColumn` `DealHub Entity`, `extraColumns` = `[{"title":"DealHub Bank Account","description":"BANK-…: the DealHub
  bank account for payments on this subsidiary's invoices. Empty: none is sent."}]`, `keyOptions` per the ruling;
  "DealHub Entities" var per the ruling; no step file `subsidiary-form.cjs`; every rillet step pins 23.
- [ ] **Step 2:** `node --test integrations/rillet/steps/dealhub-entities.test.mjs integrations/rillet/yaml.test.mjs` → FAIL.
- [ ] **Step 3:** Implement (move `listEntities` and the DEV host constant from `subsidiary-form.cjs`; `rilletForm`
  helper as in git `1bc1416` plus the new inputs).
- [ ] **Step 4:** Same command → PASS; `npm test`; build `--write`; `iview check` no errors; `validate-yaml` valid.
- [ ] **Step 5: Commit** `feat(rillet): Subsidiaries page from the rillet component (v23), with the Rillet Bank Account column`.

### Task 4: Payment Sync steps

**Files:** Create `steps/payment-sync-input.cjs`, `steps/check-payment.cjs`, `steps/payment-sync-response.cjs`,
`fixtures/payment-sync.json` (sanitized from `stuff/payment-sync.json` `data.body.data`: ids replaced by `PAY-0001`,
UUIDs `00000000-…`, entity `ENT-0001`, customer `TENANT-0001`, invoice `INV-1001` / erpInternalId `RIN-1`, account
`ACCT-0001`, amounts 110 kept); Test `steps/payment-sync.test.mjs` (replace the placeholder tests); Delete
`steps/payment-sync-placeholder.cjs`.

**Interfaces:**
- Produces:
  - `getPaymentInput.results` = `{ valid: true, invoiceId, invoiceNumber, amount: "110.00", currency: "USD", date:
    "YYYY-MM-DD", entityId, paymentNumber, idempotencyKey }` or `{ valid: false, response: { error } }` (reads
    `paymentSyncTrigger`, config var "Payment Sync").
  - `checkPayment.results` = `{ ok: true, alreadyRecorded: false, create: { invoiceId, amount, currency, date,
    accountCode, idempotencyKey }, invoiceNumber, status }` | `{ ok: true, alreadyRecorded: true, payment, invoiceNumber }`
    | `{ ok: false, response: { error } }` (reads `getPaymentInput`, `getInvoice` `{ found, invoice }`, `listBankAccounts`
    `{ accounts }`, `listInvoicePayments` `{ payments }`, config var "Entity Subsidiary Mapping").
  - `buildPaymentResponse.results` = `{ response: { id, tranId, message } }` (reads `checkPayment`, `createInvoicePayment`
    `{ payment }` when it ran).

- [ ] **Step 1: Failing tests** (`payment-sync.test.mjs`, fixture through the harness; config `Payment Sync` = Outbound,
  mapping rows `[{ "DealHub Entity": "ENT-0001", "Rillet Subsidiary": "SUB-1", "Rillet Bank Account": "11111" }]`,
  invoice `{ id: "RIN-1", subsidiary_id: "SUB-1", status: "UNPAID", amount_due: { amount: "1000", currency: "USD" },
  external_references: [{ type: "Customer_Custom", id: "INV-1001" }] }`, accounts `[{ account_code: "11111",
  subsidiary_id: "SUB-1", currency: "USD", status: "ACTIVE" }]`, payments `[]`):
  - input: the fixture → `{ valid: true, invoiceId: "RIN-1", invoiceNumber: "INV-1001", amount: "110.00", currency:
    "USD", date: <fixture appliedOn as YYYY-MM-DD>, entityId: "ENT-0001", paymentNumber: "PAY-0001", idempotencyKey:
    "dealhub:payment:<application id>" }`; settlement amount 60 with payment amount 110 → `"60.00"`; `Payment Sync`
    None / Inbound → `PAYMENT_SYNC_OFF: DealHub → Rillet payments are off in this instance (Payment Sync = <value>).`;
    `As DealHub` → `PAYMENT_SYNC_OFF` naming the expected values; `applicationType` `VOID_PAYMENT` → `VALIDATION_ERROR:
    payment PAY-0001: application type VOID_PAYMENT is not supported.`; state `FAILED` → `VALIDATION_ERROR: payment
    PAY-0001 is FAILED, not SUCCEED.`; no `invoiceSyncData.erpInternalId` → `INVOICE_NOT_FOUND_IN_ERP: invoice INV-1001
    is not in Rillet yet: sync the invoice, then resync the payment.`; amount 0 or missing currency/appliedOn/entityId →
    `VALIDATION_ERROR` naming the field.
  - check: all good → `ok, create { invoiceId: "RIN-1", amount: "110.00", currency: "USD", date, accountCode: "11111",
    idempotencyKey }`, `status: "PARTIALLY_PAID"`; amount due 110 → `status: "PAID"`; `found: false` and a foreign
    invoice (no `CUSTOMER_CUSTOM` with `INV-1001`) → `INVOICE_NOT_FOUND_IN_ERP: Rillet invoice RIN-1 is not invoice
    INV-1001 of this integration.`; currency EUR → `CURRENCY_MISMATCH: payment PAY-0001 is in USD, Rillet invoice INV-1001
    in EUR.`; amount due 109.99 and no matching payment → `AMOUNT_MISMATCH: payment PAY-0001 (110.00 USD) is more than
    Rillet's amount due on INV-1001 (109.99 USD).`; amount due 0 and a payment `{ id: "RP-9", amount: { amount: "110" },
    date }` → `{ ok, alreadyRecorded: true, payment }`; row typed `ENT-1` (display id) → found through `Rillet
    Subsidiary` = invoice subsidiary; no row / no bank code / code of another subsidiary / INACTIVE →
    `CASH_ACCOUNT_NOT_MAPPED: no active Rillet bank account of the invoice's subsidiary is set for entity ENT-0001 (Subsidiaries page, column Rillet Bank Account).`
  - response: created `{ payment: { id: "RP-1" } }` → `{ response: { id: "RP-1", tranId: "RP-1", message: "Success.
    Rillet recorded the payment on INV-1001. Rillet invoice status: PARTIALLY_PAID." } }`; already recorded →
    `{ id: "RP-9", tranId: "RP-9", message: "Success. Rillet already had this payment on INV-1001." }`.
- [ ] **Step 2:** `node --test integrations/rillet/steps/payment-sync.test.mjs` → FAIL.
- [ ] **Step 3:** Implement the three steps (amount compared in minor units; the row match as `get-subsidiary.cjs`
  (`normalize`) then as `sync-payment.cjs` `bankAccountFor`).
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5: Commit** `feat(rillet): Payment Sync steps: input, checks before writing, router answer`.

### Task 5: The Payment Sync flow, mocked runs, docs

**Files:** `build-yaml.mjs` (flow), `yaml.test.mjs`, `mocked-runs.mjs` + test, `README.md`, `TARGET.md`, `rillet.yml`.

**Interfaces:** Consumes Task 4's step ids. Produces flow "Payment Sync" (async, no queue, last), steps in order:
`Payment Sync Trigger` → `Get Payment Input` → `Input Valid` (ifTrue `getPaymentInput.results.valid`; Else `Return Input
Error`, 200, ref `getPaymentInput.results.response`) → `Get Invoice` (rillet `getInvoice`, `invoiceId` ref
`getPaymentInput.results.invoiceId`) → `List Bank Accounts` (rillet) → `List Invoice Payments` (rillet, same invoiceId)
→ `Check Payment` → `Payment OK` (ifTrue `checkPayment.results.ok`; Else `Return Payment Error`, 200, ref
`checkPayment.results.response`) → `Already Recorded` (ifTrue `checkPayment.results.alreadyRecorded`; Yes: none; Else:
`Create Invoice Payment` = rillet `createInvoicePayment` with `invoiceId`, `amount`, `currency`, `date`, `accountCode`,
`idempotencyKey` refs `checkPayment.results.create.*`) → `Build Payment Response` → `Return Payment Response` (200, ref
`buildPaymentResponse.results.response`).

- [ ] **Step 1: Failing tests:** `yaml.test.mjs` for the order, inputs and stops above; stop and branch counts updated;
  no step name contains "account"; `mocked-runs.test.mjs`: runs 11 (`--rillet-id <invoice id> --invoice <number>
  --amount <n>`: a payment on a synced invoice), 12 (run 11 in EUR → CURRENCY_MISMATCH), 13 (run 11 with amount
  999999 → AMOUNT_MISMATCH), bodies from `fixtures/payment-sync.json` with application id `APP-<tag>`.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement. **Step 4:** `npm test` PASS; build `--write`; `iview check`;
  `validate-yaml` valid.
- [ ] **Step 5:** README (build sheet "Payment Sync", config var rows, instance checklist: set "Payment Sync" on
  purpose; Subsidiaries rows' Rillet Bank Account), TARGET (config table, Q22 note, change log), arc 0007.
- [ ] **Step 6: Commit** `feat(rillet): Payment Sync records DealHub payments on their Rillet invoices`.

### Release (maintainer approval at each step)

Backup the DEV draft (== v32 source), replace-import, re-export == `rillet.yml`, 9 test URLs unchanged. Designer: test
config "Payment Sync" = Outbound, Subsidiaries rows (US → 11111, UK → 11112) with saved rows intact; mocked runs 11–13
on a real synced invoice (run 11 writes one Rillet payment: approval). Publish v33; instance: "Payment Sync" = Inbound
while DealHub's tenant is inbound, Rillet Bank Account per row; once DealHub switches the tenant: Outbound, then one
DealHub payment end to end (DealHub shows Success with the Rillet payment id).
