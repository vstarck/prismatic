# Rillet invoice standard fields (rillet v34, integration v40) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Below the Invoice custom fields form, an admin adds rows mapping DealHub invoice standard fields (PO number, …) to Rillet invoice metadata; Invoice Posted writes them with the custom fields, in the same call.

**Architecture:** Component: the DealHub module gains `listDealhubStandardFields` (from the same `/prismatic/schema` call), and Metadata Field Mapping gains a `rows` input whose `standard` mode returns an array form (two dropdowns per row). `custom` (default) is unchanged. Integration: a second config var "Invoice Standard Field Map" on the Custom Fields page; Map Custom Fields reads it, taking values from the trigger body's `dataPayload.invoice`, after the custom rows.

**Tech Stack:** TypeScript, spectral 10, vitest + nock, biome (component); CommonJS steps, node:test, `build-yaml.mjs` (integration); our `npm run builder`.

**Spec:** `docs/superpowers/specs/2026-12-18-rillet-standard-fields-design.md` (approved 2026-12-18).

**Repos:** component in `external/prismatic/components/rillet` (branch `DEV-51920`); everything else in ours, branch `feat/rillet-standard-fields` from `main`.

**Execution:** native (maintainer, 2026-12-18): inline in this session, one fresh whole-branch review at the end.

## Global Constraints

- DealHub repo commits: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailers; never push. Don't commit or delete the untracked READMEs there.
- Component code: biome line width 100; `npx biome format .` reports no fixes before committing. `nvm use` in the component folder (Node 22).
- Our commits: Conventional Commits with the Co-Authored-By trailer; `rillet.yml` only via `node integrations/rillet/build-yaml.mjs --write`. prism runs on the repo's Node 26.
- `rows: "custom"` (the default) returns exactly what v33 returns: every existing metadataMapping test passes unchanged.
- The data source never throws on a Rillet or DealHub problem; never shows the Billy secret.
- Standard fields offered: top-level `<Root>.properties` of type `string` or `number`; never `customFields`, `customAttributes`, objects, arrays, booleans, integers; never personal data (`generatedBy`).
- Stored shape: `[{ "DealHub Field": "<field name>", "Rillet Field": "<metadata key>", "Notes"?: "<admin text>" }]`; a row with either side empty means nothing; Notes are never read by the sync.
- Values: own property of `dataPayload.invoice`; string as is, finite number as `String(n)`; single line, trimmed, ≤ 256 characters (longer → warning naming the field, never the value).
- Order: custom rows first, then standard rows in saved order; a Rillet key already taken → the existing "`<x>` not sent: `<key>` already takes `<y>`" warning.
- One write: standard and custom values go in the same Update Invoice Metadata call. Nothing ever fails the invoice.
- Push, publish, replace-import and instance changes: maintainer's approval each time; back up DEV before any replace.

## Review Focus

- A number field worth `0` (e.g. `totalDiscount`) → `"0"` is written, not skipped as falsy (Task 4 test).
- A typed DealHub field `constructor` or `__proto__` (DealHub couldn't be listed) → nothing written, no prototype value (Task 4 test).
- A saved standard row whose DealHub field left the schema → still selectable, marked "(not in DealHub now)" (Task 3 test); at sync, absent → silent (Task 4 test).
- A note with line breaks, and one over 256 characters → one line; the long one warned by field name (Task 4 test).
- The same Rillet key from a custom row and a standard row → the custom value wins, the standard one warned (Task 4 test).

---

### Task 1: Playground: table or accordion for the added rows

**Files:**
- Create: `.tmp/playground/standard-fields/{table,accordion}.json` (git-ignored)

**Interfaces:**
- Produces: the root Control's `options` for Task 3 (`{}` for the table, or `{ layout: "Accordion", elementLabelProp: "DealHub Field" }`), recorded in arc 0010's log.

- [ ] **Step 1:** Write both variants (schema + uiSchema + data with two rows: Purchase Order Number → PO Number, Note → (empty)), `oneOf` columns with real titles (longest: "Reversed By Credit Memo Number").
- [ ] **Step 2 (maintainer):** paste each into Prismatic's JSON Forms playground; screenshot. Pick: table if both dropdowns read well, else accordion.
- [ ] **Step 3:** Log the choice in arc 0010; note the observation in `docs/prismatic/low-code/config-and-connections.md` §4 (Observed, playground, date).

### Task 2: DealHub module: `listDealhubStandardFields`

**Files:**
- Modify: `external/prismatic/components/rillet/src/dealhub/customFields.ts`
- Test: `external/prismatic/components/rillet/src/tests/dealhub/customFields.test.ts`

**Interfaces:**
- Consumes: `BillyFields`, `DealhubObject` (same file).
- Produces: `listDealhubStandardFields(billy: BillyFields, object: DealhubObject): Promise<{ fields: Array<{ title: string; const: string }>; problem: string; answered: boolean }>`; exported `readableLabel(name: string): string`.

- [ ] **Step 1: Write the failing tests** (`describe("listDealhubStandardFields")`, nock the schema as in `listDealhubCustomFields`' tests):
  - `"offers top-level string and number fields, sorted by title"`: properties `{ purchaseOrderNumber: {type:"string"}, note: {type:"string"}, status: {type:"string", enum:["POSTED"]}, total: {type:"number"}, dueDate: {type:"integer"}, voidsViaCreditMemo: {type:"boolean"}, billingContact: {type:"object"}, invoiceItems: {type:"array"}, customFields: {type:"object"}, customAttributes: {type:"object"}, generatedBy: {type:"string"} }` → `fields` equals `[{title:"Note",const:"note"}, {title:"Purchase Order Number",const:"purchaseOrderNumber"}, {title:"Status",const:"status"}, {title:"Total",const:"total"}]`, `answered: true`, `problem: ""`.
  - `"readableLabel splits camelCase and keeps acronyms"`: `purchaseOrderNumber` → `"Purchase Order Number"`, `taxTransactionCode` → `"Tax Transaction Code"`, `erpId` → `"ERP Id"`, `currency` → `"Currency"`.
  - `"connection not set up / HTTP 500 / network error → no fields, a reason, answered false"` (texts: `"(The DealHub connection is not set up yet.)"`, `"(Couldn't list DealHub fields: HTTP 500.)"`, `"(Couldn't list DealHub fields: network error.)"`).
  - `"a schema without the root → answered false; the root without properties → no fields, answered true"`.
  - `"never sends or returns the secret"` (as the custom fields test).
- [ ] **Step 2: Run** `npm test -- dealhub/customFields` → new tests FAIL.
- [ ] **Step 3: Implement** in `customFields.ts`: extract the fetch + root lookup shared with `listDealhubCustomFields` into a private `schemaRoot(billy, object)` (`listDealhubCustomFields` output unchanged: its tests stay green); `PERSONAL_FIELDS = ["generatedBy"]` with a comment (INV-000015/16: a user's email); `readableLabel` with a small acronym map (`erp` → `ERP`). Header comment: the module now knows two things (custom field names, standard field names); same contract.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npx biome format .` → clean.
- [ ] **Step 5: Commit** (DealHub repo) `… - DealHub module lists an object's standard fields.`

### Task 3: Metadata Field Mapping, `rows: "standard"`

**Files:**
- Modify: `external/prismatic/components/rillet/src/inputs/metadataMapping.ts`, `src/dataSources/metadataMapping.ts`
- Test: `src/tests/dataSources/metadataMapping.test.ts`
- Modify (ours): `components/rillet/probes/dataSource.metadataMapping.json` (one standard-mode success case)

**Interfaces:**
- Consumes: `listDealhubStandardFields` (Task 2); the Task 1 layout choice.
- Produces: input `rows` (label "Rows", model `custom` | `standard`, default `custom`); standard mode's result `{ schema: { type: "array", items: { type: "object", properties: { [keyTitle]: Column, "Rillet Field": Column } } }, uiSchema, data: Row[] }`.

- [ ] **Step 1: Write the failing tests** (`describe("metadataMapping, standard rows")`, helper `runStandard(inputs, configVars)` with `rows: "standard"`, `keyColumn: "DealHub Field"`, nock schema properties `purchaseOrderNumber`, `note`):
  - `"an array of DealHub Field → Rillet Field, both dropdowns"`: `schema.type === "array"`; item properties' `oneOf`: DealHub `[{title:"Note",const:"note"},{title:"Purchase Order Number",const:"purchaseOrderNumber"}]`, Rillet = the active INVOICE definitions (as custom mode); no `required`.
  - `"nothing saved → data []; saved rows come back as data"` (saved as array and as JSON text, `savedRowsConfigVar: "Invoice Standard Field Map"`).
  - `"a saved DealHub field no longer listed stays selectable, marked"`: saved `{DealHub Field:"oldField",…}` → option `{title:"oldField (not in DealHub now)",const:"oldField"}`; a gone Rillet key → `"(not an active Rillet field now)"`.
  - `"DealHub can't be listed → the DealHub column typed, the reason in a Label"`; `"Rillet can't be listed → the Rillet column typed, the reason in a Label"`.
  - `"the root Control lays out the rows"`: `uiSchema` has one Control with `scope: "#"`, `options.layout: "Accordion"`, `elementLabelProp: "DealHub Field"` (the key column title), its `detail` a VerticalLayout: a HorizontalLayout of the two column Controls, then the Notes Control with `options: { multi: true }` (spec amendment 2026-12-18).
  - `"each row has an optional Notes text"`: item property `Notes` `{ type: "string", title: "Notes" }`, not required; saved notes come back in `data`.
  - `"custom is the default: no rows input → the v33 object form"` (one assertion that `schema.type === "object"`; the existing suite covers the rest).
  - `"never shows the DealHub secret"` in standard mode.
- [ ] **Step 2: Run** `npm test -- metadataMapping` → new tests FAIL; existing ones PASS.
- [ ] **Step 3: Implement**: input `rows` in `inputs/metadataMapping.ts` (comments: "custom: one fixed row per DealHub custom field (stored as an object). standard: rows the admin adds, a DealHub standard field each (stored as a list)."); in the data source, branch early on `rows === "standard"` into a `standardForm(...)` helper in the same file; `savedRows(value, keyTitle): Array<Record<string, string>>` (array or its JSON text, objects only, else `[]`); reuse `gone`, `listMetadataFields`, the problems Labels. Doc comment on `metadataMapping` names both modes and stored shapes.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npx biome format .` → clean; ours: add the probe case, then `npm run builder -- check rillet` → PASS and `npm run builder -- surface rillet --org dev` → `+ input:metadataMapping.rows` only.
- [ ] **Step 5: Commit** DealHub `… - Metadata Field Mapping: rows the admin adds for DealHub standard fields.`; ours `feat(rillet): metadataMapping standard rows probe`. Hand over: maintainer pushes `DEV-51920` and runs `npm run builder -- publish rillet --org dev --confirm dev` (v34); commit `components/rillet/published/dev.json`.

### Task 4: Integration: the second form; Map Custom Fields reads it; pin v34

**Files:**
- Modify: `integrations/rillet/build-yaml.mjs` (`metadataForm`, the Custom Fields page, `C.rillet.version: 34`), `integrations/rillet/rillet.yml` (regenerated), `integrations/rillet/steps/map-custom-fields.cjs`, `integrations/rillet/yaml.test.mjs`
- Create: `integrations/rillet/steps/standard-fields.test.mjs`
- Modify (docs): `integrations/rillet/TARGET.md` (change log), `integrations/rillet/README.md` (build sheet), `integrations/rillet/field-mapping.md` (PO, note: mappable)

**Interfaces:**
- Consumes: rillet v34's `rows` input (Task 3).
- Produces: config var `Invoice Standard Field Map`; Map Custom Fields' output unchanged (`{ hasMetadata, metadata, warnings }`).

- [ ] **Step 1: Write the failing tests** in `standard-fields.test.mjs` (helper: the custom-fields fixture with `purchaseOrderNumber`, `note`, `total` set on `dataPayload.invoice`; run `mapCustomFields` with both `getInvoicePayload` and `invoicePostedTrigger` results; config var `'Invoice Standard Field Map': [{ 'DealHub Field': 'purchaseOrderNumber', 'Rillet Field': 'metadata.po' }]`):
  - `"a standard field goes to its Rillet key"` → `metadata["metadata.po"] === "123456"`, no warnings.
  - `"an invoice without the field writes nothing and warns nothing"` (PO absent, `null`, `""`).
  - `"numbers go as text, 0 included"` (`totalDiscount: 0` → `"0"`, `exchangeRate: 1.25` → `"1.25"`).
  - `"objects, arrays and booleans are skipped silently"`.
  - `"Notes never reach Rillet or the logs"` (a row with `Notes: "secret text"` → metadata holds only the mapped value; no logged line contains "secret text").
  - `"inherited names write nothing"` (`constructor`, `__proto__`, `toString`).
  - `"inherited names as Rillet keys: no false conflict"` (custom and standard rows with Rillet key `toString` → written, no "already takes" warning; `__proto__` as a Rillet key → written as an own key, not dropped).
  - `"a note: line breaks become spaces; over 256 characters is warned by name"`.
  - `"custom rows first: a Rillet key taken by a custom field → the standard one warned"`.
  - `"rows with an empty side, an empty var, JSON text or malformed JSON"` (malformed → warning "the Invoice Standard Field Map is not valid JSON").
  - `"the log names what is written"` (one info line listing keys).
  - In `yaml.test.mjs`: the Custom Fields page elements now include, after `Invoice Custom Field Map`, an htmlElement and `{ type: 'configVar', value: 'Invoice Standard Field Map' }`; the var's data source inputs carry `rows: 'standard'`, `keyColumn: 'DealHub Field'`, `savedRowsConfigVar: 'Invoice Standard Field Map'`; the invoice custom form's inputs unchanged plus `rows: 'custom'`.
- [ ] **Step 2: Run** `node --test integrations/rillet/steps/standard-fields.test.mjs integrations/rillet/yaml.test.mjs` → new tests FAIL.
- [ ] **Step 3: Implement**: `metadataForm(key, rilletEntityType, dealhubObject, { rows = 'custom', keyColumn = 'DealHub Custom Field' } = {})`; the page text after the invoice form: `<p>Other DealHub invoice fields, such as the PO number: add a row for each one to send.</p>`; pin v34; regenerate `rillet.yml`. In `map-custom-fields.cjs`: `standardRows(value, warnings)` (key `DealHub Field`), `standardValue(invoice, name): string` (own property; string / finite number → text; else `""`), invoice from `stepResults.invoicePostedTrigger?.results?.body?.data?.dataPayload?.invoice`; append standard rows after custom rows in the existing loop's conflict/length rules; `metadata` and `source` built with `Object.create(null)` and the conflict check by `Object.hasOwn` (was `in`: inherited names gave false conflicts, `__proto__` was dropped); header comment updated (both maps, one write).
- [ ] **Step 4: Run** `npm test` → PASS; `node tools/iview/iview.mjs check integrations/rillet/rillet.yml` → no new findings; `npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` → valid.
- [ ] **Step 5: Commit** `feat(rillet): invoice standard fields → Rillet metadata (rillet v34)`; docs in the same commit (TARGET change log entry dated 2026-12-18, README build sheet row, field-mapping.md rows for `purchaseOrderNumber` and `note` → "✅ when mapped").

### Task 5: Review, release and checks

- [ ] **Step 1:** Whole-branch review (fresh reviewer, both repos' diffs); fix; merge `feat/rillet-standard-fields` into main (maintainer says when).
- [ ] **Step 2 (approval):** back up the DEV draft (export == `rillet.yml` at main before the merge, commit), replace-import, re-export == `rillet.yml` (0 diffs), flow test URLs unchanged.
- [ ] **Step 3 (approval):** designer: the page shows the custom form, the text, the adder; add Purchase Order Number → a Rillet invoice metadata field (maintainer creates "PO Number", INVOICE, if missing); Finish works; re-send a designer Invoice Posted run with a PO → written; without → nothing, no warning.
- [ ] **Step 4 (approval):** publish v40; maintainer updates the instance and maps PO Number.
- [ ] **Step 5:** End to end: a DealHub invoice with a PO, posted → Rillet metadata shows it; DealHub SUCCESS. Record in arc 0010 (log), TODO, today's memory log.
