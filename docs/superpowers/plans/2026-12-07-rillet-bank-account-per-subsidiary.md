# DealHub bank account per subsidiary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Payments from Rillet use the DealHub bank account of the invoice's subsidiary, set per row on the Subsidiaries page.

**Architecture:** The Subsidiaries form (`steps/subsidiary-form.cjs`) gets an optional third column. Check Invoice passes
on the Rillet invoice's `subsidiary_id`; Sync Payment matches it to the "Entity Subsidiary Mapping" rows, then falls back
to "DealHub Bank Account Id", then to none.

**Tech Stack:** Node 26 CommonJS code steps, node:test (`npm test`), `build-yaml.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-07-rillet-bank-account-per-subsidiary-design.md`

## Global Constraints

- Column title, verbatim: `DealHub Bank Account`; hint: `BANK-…: the DealHub bank account for payments on this subsidiary's invoices. Empty: the DealHub Bank Account Id setting.`
- The column is optional: `required` stays `['DealHub Entity', 'Rillet Subsidiary']`.
- Rows read as Get Subsidiary reads them: an array, or JSON text (Prismatic's API stores it as text).
- Code matches the surrounding steps (comment density, names); DealHub's developers review it. Run with Node 26 (`. ~/.nvm/nvm.sh; nvm use`).

## Review Focus

- Saved mapping as JSON text, not an array → rows still read (Task 2 test).
- A row with the bank account blank or spaces → treated as empty, fallback applies (Task 2 test).
- Two entities on the same subsidiary, same bank account → one account, no failure (Task 2 test).
- Mapping not valid JSON → the payment fails with a message, the run does not throw from Sync Payment (Task 2 test).
- Invoice with no `subsidiary_id` → fallback applies (Task 2 test).

---

### Task 1: Subsidiaries form column

**Files:**
- Modify: `integrations/rillet/steps/subsidiary-form.cjs` (schema `properties`, header comment)
- Test: `integrations/rillet/steps/subsidiary-form.test.mjs`

**Interfaces:**
- Produces: rows `{ "DealHub Entity", "Rillet Subsidiary", "DealHub Bank Account"? }` in "Entity Subsidiary Mapping".

- [ ] **Step 1: Write the failing test** `subsidiary-form: each row has an optional DealHub Bank Account` asserting
  `schema.items.properties['DealHub Bank Account']` deep-equals `{ type: 'string', title: 'DealHub Bank Account', description: <hint> }`
  and `schema.items.required` is still `['DealHub Entity', 'Rillet Subsidiary']`; with and without the Rillet connection.
- [ ] **Step 2:** `node --test integrations/rillet/steps/subsidiary-form.test.mjs` → FAIL (property undefined).
- [ ] **Step 3:** Add the property to `schema.items.properties`, after "Rillet Subsidiary".
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5: Commit** `feat(rillet): optional DealHub bank account per Subsidiaries row`.

### Task 2: Sync Payment picks the bank account by subsidiary

**Files:**
- Modify: `integrations/rillet/steps/check-invoice.cjs` (return `subsidiaryId`)
- Modify: `integrations/rillet/steps/sync-payment.cjs` (replace the "Interim" bank account lines)
- Test: `integrations/rillet/steps/payments.test.mjs` (check-invoice), `integrations/rillet/steps/dealhub.test.mjs` (sync-payment)
- Docs: `integrations/rillet/README.md` (rows 5 Check Invoice, 11.1 Sync Payment, the Sync Payment body paragraph,
  the Subsidiaries config var row), `integrations/rillet/TARGET.md` (change log; Q22 note: temporary until DealHub's
  bank-account flag decision); regenerate `rillet.yml` (`node integrations/rillet/build-yaml.mjs --write`).

**Interfaces:**
- Consumes: Task 1's row shape.
- Produces: `checkInvoice.results.subsidiaryId: string | null` (`invoice.subsidiary_id ?? null`; `null` on the not-ours path).
  In `sync-payment.cjs`: `bankAccountFor(configVars, subsidiaryId) → { bankAccountId: string | null, error: string | null }`.

- [ ] **Step 1: Write the failing tests.**
  - check-invoice: the "ours" test expects `subsidiaryId: 'sub-us'` (add `subsidiary_id: 'sub-us'` to `INVOICE`); not-ours expects `subsidiaryId: null`.
  - sync-payment (`loopItem.checkInvoice.results.subsidiaryId = 'sub-uk'`; mapping rows for `sub-us` → `BANK-US`, `sub-uk` → `BANK-UK`):
    - `syncPayment uses the bank account of the invoice's subsidiary` → body has `payment_bank_account_id: 'BANK-UK'` even when "DealHub Bank Account Id" is `BANK-US`; mapping given as an array and as JSON text.
    - `syncPayment falls back to DealHub Bank Account Id when the subsidiary's rows have none` → rows with no column, `''`, `'  '`, or no row for the subsidiary, or `subsidiaryId: null` → `BANK-FALLBACK`; with the config var empty too → no `payment_bank_account_id` (body = `SYNC_BODY`).
    - `syncPayment uses one account when two rows of the subsidiary agree` → two `sub-uk` rows, `BANK-UK` and ` BANK-UK ` → `BANK-UK`.
    - `syncPayment fails the payment when the subsidiary has two bank accounts` → `BANK-UK`, `BANK-UK2` → data `{ shouldContinue: false, reason: 'bank_account_ambiguous', paymentId: 'p1' }`, log `error syncPayment failed for Rillet payment p1: subsidiary sub-uk has 2 DealHub bank accounts in the Subsidiaries page (BANK-UK, BANK-UK2)`, no syncPayment call.
    - `syncPayment fails the payment when the mapping is not a valid table` → mapping `'{not json'` → reason `mapping_invalid`, log `… : config var "Entity Subsidiary Mapping" is not a valid table`, no throw.
- [ ] **Step 2:** `node --test integrations/rillet/steps/payments.test.mjs integrations/rillet/steps/dealhub.test.mjs` → the new tests FAIL.
- [ ] **Step 3:** `check-invoice.cjs` returns `subsidiaryId`; `sync-payment.cjs` gets `bankAccountFor` (rows as Get Subsidiary's `rows()`, but returning an error instead of throwing) and uses it before building the body; ambiguity and an invalid table go through the existing `fail(reason, detail)`, before the DealHub re-read.
- [ ] **Step 4:** Same command → PASS; then `npm test` (all pass), `node integrations/rillet/build-yaml.mjs --write`, `node tools/iview/iview.mjs check integrations/rillet/rillet.yml` (no errors), `npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` → `valid: true`.
- [ ] **Step 5:** README and TARGET as listed above.
- [ ] **Step 6: Commit** `feat(rillet): Sync Payment uses the subsidiary's DealHub bank account`.

### Release (maintainer approval at each step)

Backup export of the draft (`SW50ZWdyYXRpb246NjA0MDQ5YTItMTMzYS00ZmU1LThiYjEtOWVmNDQ4YWUwNzA3`) compared with v27's
source and committed; replace-import; re-export == `rillet.yml`; 7 test URLs unchanged; designer test of Update Invoice
Payments on DH-UK0000000003 (`37b27512-25ce-3c3c-b458-a47d65a34155`) once the DHUK row has its bank account; publish.
