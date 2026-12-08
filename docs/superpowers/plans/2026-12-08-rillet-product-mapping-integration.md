# Rillet product mapping, integration part (Invoice Posted) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Invoice Posted maps each line to the Rillet product carrying its DealHub SKU in the custom field named by
config var "Rillet SKU Field" (default `DealHub SKU`), adds new SKUs to that field, and fails with `PRODUCT_NOT_MAPPED`
until they're mapped; "Rillet Product Id" goes away.

**Architecture:** In the Else branch of "Invoice Exists", before the line loop: Check Lines (every line's checks plus
its SKU, before any Rillet write) → Find Products (rillet v22) → Get New SKUs → Has New SKUs → Add Field Values (rillet
v22) → Resolve Products → Products Resolved. The loop keeps only Build Line, which reads its product from Resolve
Products. Validate Line's checks move into Check Lines. The spec's "branch on the field" is Resolve Products' first rule (a
missing field skips Add Field Values via Get New SKUs and stops at Return Product Error): one stop step fewer.

**Tech Stack:** Node 26 CommonJS code steps, node:test (`npm test`), `integrations/rillet/build-yaml.mjs` → `rillet.yml`,
`tools/iview`, `prism integrations validate-yaml`.

**Spec:** `docs/superpowers/specs/2026-12-08-rillet-product-mapping-design.md` (section "Integration", rules in Goals,
Anti-goals and "No Rillet write before every line passed its checks").

## Global Constraints

- Every Rillet call goes through a rillet action; all rillet steps pin **version 22** (`C.rillet`).
- Step names (they set the ids code reads): `Check Lines` (`checkLines`), `Lines Valid`, `Return Line Error`,
  `Find Products` (`findProducts`), `Get New SKUs` (`getNewSkus`), `Has New SKUs`, `Add Field Values`
  (`addFieldValues`), `Resolve Products` (`resolveProducts`), `Products Resolved`, `Return Product Error`. No step name
  contains "account".
- Config var `Rillet SKU Field`: string, default `DealHub SKU`, `orgOnly: false`, no `meta` (as "Rillet Product Id"),
  description `Name of the Rillet product custom field that holds the DealHub SKU. Create it in Rillet, visible on
  Product; new SKUs are added to it as values.`; on the Configuration page in "Rillet Product Id"'s place.
- SKU = the line's `planId` → `dataPayload.plans[planId].productId` → `dataPayload.products[productId].sku`, own
  properties only (`Object.hasOwn`); valid = a string, trimmed 1–100 characters, no control characters
  (`/[\u0000-\u001f\u007f]/`). Matching is exact (Rillet's own duplicate check ignores case: clashes).
- Codes: `MAPPING_INCOMPLETE` (event or config), `VALIDATION_ERROR` (negative quantity, as today), `PRODUCT_NOT_MAPPED`.
  Both new stops answer `400` with `{ error }`.
- Step files: comment density and helpers as their neighbours (`assert`, the header comment of at most 3 lines checked
  by `yaml.test.mjs`); Node via `. ~/.nvm/nvm.sh; nvm use` at the repo root.
- Never edit `rillet.yml` by hand: `node integrations/rillet/build-yaml.mjs --write`.

## Review Focus

- A line whose `planId` is `"__proto__"` or `"constructor"` → `MAPPING_INCOMPLETE` "has no plan in the event", never a
  crash or a match (Task 1 test).
- Two lines with the same SKU, one unmapped → one `SKU "…"` entry naming both lines (Task 2 test).
- A SKU carried by one ACTIVE and one INACTIVE product → maps to the active one; two ACTIVE → `PRODUCT_NOT_MAPPED`
  naming both (Task 2 test).
- Add Field Values skipped (no new SKUs) → Resolve Products works with `addFieldValues` absent from the step results
  (Task 2 test).
- A bad line 2 and an unknown SKU on line 1 → stops at Return Line Error with line 2's error; no Find/Add step runs
  (Task 1 test on Check Lines' order; Task 3 YAML test on the step order).

---

### Task 1: Check Lines (validation + SKUs) and the event catalog

**Files (`integrations/rillet`):**
- Modify: `steps/get-invoice-payload.cjs` (adds `catalog`)
- Create: `steps/check-lines.cjs` (Validate Line's checks for every line + the SKU); Delete: `steps/validate-line.cjs`
- Modify: `fixtures/invoice-posted.json` (`dataPayload.products`: `PRODUCT-0001` → `{ id: "PRODUCT-0001", name: "Enterprise Package", sku: "RH-ENTERPISE", externalId: "RH-ENTERPISE" }`, the sandbox's real SKU on Enterprise Platform)
- Test: `steps/line.test.mjs` (Validate Line tests rewritten for Check Lines), `steps/invoice.test.mjs` (catalog), `mocked-runs.test.mjs` (`validate` uses Check Lines)

**Interfaces:**
- Produces:
  - `getInvoicePayload.results.catalog = { plans: { [planId]: productId | null }, products: { [productId]: sku | null } }` (own keys of the event's `dataPayload.plans` / `products`; absent maps → `{}`).
  - `checkLines.results` = `{ valid: true, skus: string[], lines: { id, lineNo, charge, sku }[] }` (skus distinct, first-seen order; `lineNo` = `invoiceLineNumber` or position; `charge` = `charges[chargeId]` or the `chargeId`) or `{ valid: false, response: { error } }`. Reads `getInvoicePayload.results` only.

- [ ] **Step 1: Write the failing tests**
  - `invoice.test.mjs`: `getInvoicePayload passes the plan → product → SKU catalog`: fixture → `catalog` deep-equals `{ plans: { 'PLAN-0001': 'PRODUCT-0001' }, products: { 'PRODUCT-0001': 'RH-ENTERPISE' } }`; without `plans`/`products` → `{ plans: {}, products: {} }`.
  - `line.test.mjs` (helper runs Check Lines on the fixture payload after `change(payload)`): every existing Validate Line case kept with its exact message (now naming the first failing line across the invoice); plus:
    - `checkLines returns each line's SKU and the distinct SKUs`: → `{ valid: true, skus: ['RH-ENTERPISE'], lines: [{ id: 'LINE-1', lineNo: '1', charge: 'Enterprise Plan', sku: 'RH-ENTERPISE' }, { id: 'LINE-2', lineNo: '2', charge: 'CHRG-UNKNOWN', sku: 'RH-ENTERPISE' }] }` (check the fixture's line numbers and adjust only `lineNo`).
    - `checkLines trims the SKU`: sku `'  RH-ENTERPISE '` → `skus: ['RH-ENTERPISE']`.
    - for `planId` `undefined`, `'PLAN-NONE'`, `'__proto__'`, `'constructor'`: → `MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no plan in the event.`
    - plan's product missing from `products` → `MAPPING_INCOMPLETE: line 1 of invoice INV-1001: its plan's product is not in the event.`
    - sku `null`, `''`, `'   '`, `'A'.repeat(101)`, `'AB\nC'`, `42` → `MAPPING_INCOMPLETE: line 1 of invoice INV-1001: its DealHub product has no valid SKU.`
    - `checkLines reports the first failing line in line order`: line 1 with an unknown plan, line 2 without amount → line 1's plan error; line 1 fine, line 2 without amount → `… line 2 … has no valid amount.`
  - `mocked-runs.test.mjs`: `validate(b)` runs Check Lines once on the payload; run 3 → `valid: true`; run 6 → `{ valid: false, response: { error: 'MAPPING_INCOMPLETE: line 1 of invoice INV-TEST-7-bad has no valid amount.' } }`.
- [ ] **Step 2:** `node --test integrations/rillet/steps/line.test.mjs integrations/rillet/steps/invoice.test.mjs integrations/rillet/mocked-runs.test.mjs` → FAIL (no `check-lines.cjs`, no `catalog`).
- [ ] **Step 3:** Implement `catalog` in `get-invoice-payload.cjs` and `check-lines.cjs` (`module.exports = async ({ logger, configVars }, stepResults) => ({ data })`): per line in order, Validate Line's checks first, then plan, product, SKU; the first failure stops. Move Validate Line's helpers (`firstInvalidField`, `isNumber`) here; delete `validate-line.cjs`. Header comment: what it checks and that no Rillet write happens before it passes.
- [ ] **Step 4:** Same command → PASS (invoice.test's `buildViaLoop` still uses Build Line with "Rillet Product Id": unchanged until Task 3 — make it call Check Lines once instead of Validate Line per line).
- [ ] **Step 5: Commit** `refactor(rillet): Check Lines validates every line and reads its SKU before any Rillet call`.

### Task 2: Get New SKUs and Resolve Products

**Files:** Create `steps/get-new-skus.cjs`, `steps/resolve-products.cjs`; Test: Create `steps/product.test.mjs`.

**Interfaces:**
- Consumes: Task 1's `checkLines.results`; rillet v22 results `findProducts.results = { fieldFound, field: { id, name } | null, results: { value, valueId, deactivated, products: { id, name, status }[] }[] }` and `addFieldValues.results = { field, added: { value, valueId }[], present: string[], clashes: { value, detail }[] }` (absent when skipped); `getInvoicePayload.results.invoice.invoiceNumber`; config var `Rillet SKU Field`.
- Produces:
  - `getNewSkus.results = { hasNewSkus: boolean, newSkus: string[] }`: the `results[].value` with `valueId: null`; `fieldFound: false` → `{ hasNewSkus: false, newSkus: [] }`.
  - `resolveProducts.results = { resolved: true, productByLine: { [lineId]: productId } }` or `{ resolved: false, response: { error } }`.

- [ ] **Step 1: Write the failing tests** (`product.test.mjs`; field `DealHub SKU`, invoice `INV-1001`, lines from a Check Lines-shaped fixture: line 1 `Enterprise Plan` SKU `A`, line 2 `Support` SKU `B`, line 3 `Add On` SKU `A`):
  - getNewSkus: values A (valueId V1), B (null) → `{ hasNewSkus: true, newSkus: ['B'] }`; all known → `{ hasNewSkus: false, newSkus: [] }`; `fieldFound: false` → `{ hasNewSkus: false, newSkus: [] }`.
  - `resolves each line to the one active product`: A → `[P1 ACTIVE, P9 INACTIVE]`, B → `[P2 ACTIVE]`, no `addFieldValues` in step results → `{ resolved: true, productByLine: { L1: 'P1', L2: 'P2', L3: 'P1' } }`.
  - `a missing field stops with MAPPING_INCOMPLETE`: → error `MAPPING_INCOMPLETE: Rillet has no field named "DealHub SKU" (config var "Rillet SKU Field"): create it in Rillet, visible on Product.`
  - `lists every unmapped SKU in one PRODUCT_NOT_MAPPED`: A unmapped (`valueId: null`, in `added`), B with two ACTIVE products `Data Storage`, `API Calls` → error exactly `PRODUCT_NOT_MAPPED: invoice INV-1001: SKU "A" on line 1 (Enterprise Plan), line 3 (Add On): added to Rillet's "DealHub SKU" field: choose it on a Rillet product, then resync; SKU "B" on line 2 (Support): 2 active Rillet products carry it (Data Storage, API Calls).`
  - one test per remaining reason, each the whole error for SKU B alone, reason text exactly:
    - known value, no products: `no Rillet product carries it in "DealHub SKU": choose it on a product, then resync`
    - `valueId: null`, in `present` (a concurrent add): same text as above
    - in `clashes` with detail `Value "b" already exists.`: `Rillet refused it as a duplicate of an existing value (Value "b" already exists.): change the SKU in DealHub or rename the Rillet value`
    - `deactivated: true` (with an active product): `deactivated in Rillet's "DealHub SKU" field`
    - only INACTIVE `Old Plan`: `its Rillet product Old Plan is inactive`
  - `reads the field name from the config var`: `Rillet SKU Field` = `SKU 2` → messages say `"SKU 2"`.
- [ ] **Step 2:** `node --test integrations/rillet/steps/product.test.mjs` → FAIL (modules missing).
- [ ] **Step 3:** Implement both steps; reasons checked in this order per SKU: clash, added, deactivated, active count (1 → mapped, > 1 → several), inactive only, none. Lines by SKU in line order; SKUs in `checkLines.results.skus` order. Field name = the config var, trimmed (an empty one already failed at Find Products: Field Name is required).
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5: Commit** `feat(rillet): Resolve Products maps each line's SKU to one active Rillet product`.

### Task 3: Build Line, the flow, the config var, docs

**Files (`integrations/rillet`):**
- Modify: `steps/build-line.cjs` (`product_id` = `resolveProducts.results.productByLine[line.id]`, own property; missing → throw `MAPPING_INCOMPLETE: line <n> of invoice <number> has no resolved product.`; drop the `Rillet Product Id` read and its helper if unused), `steps/_harness.mjs` (`CONFIG_VARS`: `'Rillet SKU Field': 'DealHub SKU'` replaces `'Rillet Product Id'`)
- Modify: `build-yaml.mjs` (`C.rillet.version` 22; the Else branch below; config var and page), `yaml.test.mjs`, `steps/line.test.mjs` + `steps/invoice.test.mjs` (Build Line and `buildViaLoop` pass `resolveProducts`), `mocked-runs.mjs` + `mocked-runs.test.mjs` (run 6's check text; new run 10)
- Docs: `README.md` (config var row; build sheet rows for the new steps, Validate Line rows removed; test config line), `TARGET.md` (Q10 answered 2026-12-08; config var table; change log), regenerate `rillet.yml`

**Interfaces:**
- Consumes: Task 1 (`checkLines`), Task 2 (`getNewSkus`, `resolveProducts`).
- Produces: Invoice Exists → Else steps, in order:
  `Check Lines` (code `check-lines.cjs`) → `Lines Valid` (ifTrue `checkLines.results.valid`; Else `Return Line Error`, 400, ref `checkLines.results.response`) → `Find Products` (rillet `findProductsByFieldValues`: `connection` cv Rillet Connection, `fieldName` cv `Rillet SKU Field`, `values` ref `checkLines.results.skus`) → `Get New SKUs` (code) → `Has New SKUs` (ifTrue `getNewSkus.results.hasNewSkus`; Yes `Add Field Values` = rillet `addFieldValues` with the same connection and fieldName, `values` ref `getNewSkus.results.newSkus`; Else none) → `Resolve Products` (code) → `Products Resolved` (ifTrue `resolveProducts.results.resolved`; Else `Return Product Error`, 400, ref `resolveProducts.results.response`) → `Loop Over Items` (body: `Build Line` only) → `Build Invoice` → `Create Invoice`.

- [ ] **Step 1: Write the failing tests**
  - `line.test.mjs`: `buildLine takes its product from Resolve Products` (`productByLine: { 'LINE-1': 'RP-1' }` → `product_id: 'RP-1'`); `buildLine fails without a resolved product` (`productByLine: {}` → rejects `/^Error: MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no resolved product\./`); the "empty product config var" test removed.
  - `invoice.test.mjs`: `buildViaLoop` runs Check Lines, then Build Line per line with `resolveProducts: { results: { resolved: true, productByLine } }` mapping every line to `RP-1`; existing body assertions unchanged plus `items[*].product_id === 'RP-1'`.
  - `yaml.test.mjs`: the step-file table (Check Lines, Get New SKUs, Resolve Products rows; no Validate Line); Invoice Exists Else order exactly as in Produces; loop body `['Build Line']`; `Lines Valid` Else `['Return Line Error']` → `['400', 'checkLines.results.response']`; `Has New SKUs` Yes `['Add Field Values']`, Else `[]`; `Products Resolved` Else `['Return Product Error']` → `['400', 'resolveProducts.results.response']`; Find Products and Add Field Values inputs as in Produces; every rillet step pins 22; config var `Rillet SKU Field` as in Global Constraints and no `Rillet Product Id`; Configuration page `['Rillet Connection', 'Rillet SKU Field', 'External Reference Type', 'DealHub API Key', 'Payment Sync']`.
  - `mocked-runs.test.mjs`: `runs` lists 1 to 10 (10: `Invoice Posted`); run 10 = run 3's body (`--tag`) with the product's sku `TEST-SKU-<tag>` and invoice `INV-TEST-<tag>-sku` (entityId `INV-ID-<tag>-sku`, line ids `…-<tag>-sku`); Check Lines on it → `skus: ['TEST-SKU-7']` for tag 7.
- [ ] **Step 2:** `npm test` → FAIL on those tests.
- [ ] **Step 3:** Implement Build Line, the harness config, `build-yaml.mjs`, `mocked-runs.mjs` (run 6 check: `"Return Line Error" ended last, right after Check Lines; no Rillet call`; run 10 check: `400 { error: "PRODUCT_NOT_MAPPED: invoice INV-TEST-<tag>-sku: SKU \"TEST-SKU-<tag>\" on line 1 (…), line 2 (…): added to Rillet's \"DealHub SKU\" field: …" }; the value is now in the field (delete it after the test); no invoice in Rillet`; usage text `<run 1-10>`).
- [ ] **Step 4:** `npm test` → all pass; `node integrations/rillet/build-yaml.mjs --write`; `node tools/iview/iview.mjs check integrations/rillet/rillet.yml` (no errors; `unverified-action` warnings for the two new actions are expected until an export has them); `npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` → valid.
- [ ] **Step 5:** README (build sheet, config var row, test config), TARGET (Q10, config var table, change log `2026-12-08: …`).
- [ ] **Step 6: Commit** `feat(rillet): Invoice Posted maps lines to Rillet products by the DealHub SKU custom field`.

### Release (maintainer approval at each step)

1. Sandbox prep (maintainer, Rillet UI): every DealHub SKU the DEV tenant invoices is on one active product
   (`RH-ENTERPISE` on Enterprise Platform; `Add On` on Data Storage; `Support`, `test` as wanted).
2. Backup: export the DEV draft (`SW50ZWdyYXRpb246NjA0MDQ5YTItMTMzYS00ZmU1LThiYjEtOWVmNDQ4YWUwNzA3`), compare with v30's
   source, commit. Replace-import; re-export == `rillet.yml`; existing test URLs unchanged.
3. Designer tests (test config: `Rillet SKU Field` = `DealHub SKU`): mocked run 6 (stops at Return Line Error, no
   Rillet step ran); mocked run 3 (lines on Enterprise Platform; then delete that test invoice in Rillet if it shouldn't
   stay); mocked run 10 (sandbox write: adds `TEST-SKU-<tag>` to the field, `PRODUCT_NOT_MAPPED`; then delete the value).
4. Publish; instance update: "Rillet Product Id" goes, "Rillet SKU Field" appears with its default. The next real
   invoice confirms it.
