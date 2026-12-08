# Rillet product mapping, component part (rillet v22) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two `rillet` component actions: "Find Products by Field Values" (read-only) and "Add Field Values" (write),
released as rillet v22, so the integration can map invoice lines to Rillet products by a custom field.

**Architecture:** Both actions find a Rillet custom field by exact name (`GET /fields`, shared helper). Find lists every
product page and reports, per requested value, its value id, whether it's deactivated and which products carry it. Add
POSTs only the missing values and sorts Rillet's duplicate refusals into "present" (a concurrent add) or "clash"
(Rillet's case-insensitive check). The component reports facts; the integration (a later plan) decides errors.

**Tech Stack:** TypeScript, Spectral, vitest + nock, biome (DealHub repo `external/prismatic`, branch `DEV-51920`);
our repo's component builder (`components/rillet/builder.json`, probes).

**Spec:** `docs/superpowers/specs/2026-12-08-rillet-product-mapping-design.md` (sections Component, Verified during
design).

## Global Constraints

- Action keys and labels: `findProductsByFieldValues` "Find Products by Field Values"; `addFieldValues` "Add Field Values".
- Inputs (both actions): `connection`; `fieldName` "Field Name" (string, required, `clean: toTrimmedString`); `values`
  "Values" (`type: "code"`, `language: "json"`, required: an array of strings or a JSON array string, like Create
  Invoice's body). After trimming and de-duplicating (first occurrence wins, order kept): 1–100 non-empty strings, else
  `invalidInput` before any request.
- Matching is exact and case-sensitive (field name, value names). Rillet's duplicate check ignores case and trims.
- Error messages name the input, never its value (`invalidInput`'s rule). Rillet's `detail` never goes into a message.
- Page size 100, page cap 50 (as List Payments Updated Since). No `debug` input. No idempotency key.
- Component code: biome line width 100, `npx biome format .` reports no fixes; Node 22 in the component (`nvm use`).
- DealHub commits: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no
  trailers; never pushed by us. Run `node tools/secrets/secrets.mjs --repo external/prismatic` before committing there.
- An action ships only if listed in `components/rillet/builder.json` `surface.actions` with
  `components/rillet/probes/action.<key>.json`.
- Sandbox writes only in the opt-in live test, run once with the maintainer's approval.

## Review Focus

- `values` with blanks, surrounding spaces and repeats (`[" Add On", "Add On", ""]`) → `["Add On"]`; all blank →
  rejected (Task 1 test).
- A product with no `fields` key, or `fields: null` → carries nothing, no crash (Task 1 test).
- A deactivated value → Find reports `deactivated: true` with its products; Add never re-adds it (Task 1, 2 tests).
- Field Name differing only by case from Rillet's (`dealhub sku`) → `fieldFound: false` / Add throws (Task 1, 2 tests).
- A product carrying the value id under another field id → not counted (Task 1 test).

---

### Task 1: Shared field helpers + "Find Products by Field Values"

**Files (DealHub repo `external/prismatic/components/rillet`):**
- Create: `src/endpoints/field.ts` (`export const fieldEndpoints = { LIST: "/fields", values: (id: string) => `/fields/${id}/values` }`), `src/endpoints/product.ts` (`export const productEndpoints = { LIST: "/products" } as const`)
- Create: `src/util/stringList.ts`, `src/util/field.ts`
- Create: `src/inputs/field/fieldValues.ts` (inputs `fieldName`, `values`)
- Create: `src/actions/product/findProductsByFieldValues.ts`, `src/actions/product/index.ts`, `src/actions/product/examplePayloads.ts`; Modify: `src/actions/index.ts`
- Test: `src/tests/util/stringList.test.ts`, `src/tests/actions/product/findProductsByFieldValues.test.ts`, Create `src/tests/live/product.live.test.ts` (read-only)
- Docs: `README.md` action table: new row after List Bank Accounts
- Our repo: `components/rillet/builder.json` (`surface.actions` += `findProductsByFieldValues`), Create `components/rillet/probes/action.findProductsByFieldValues.json` (cases `field and two product pages` success, `api error echoes the request` error, as the List Payments probe)

**Interfaces:**
- Produces:
  - `toStringList(value: unknown, label: string): string[]` (`src/util/stringList.ts`): parses a JSON string, requires an array of strings, trims, drops blanks, de-duplicates keeping order; 0 or > 100 items, a non-array or a non-string item → `invalidInput` naming `label`.
  - `interface RilletField { id: string; name: string; values: { id: string; name: string; deactivated: boolean }[] }` and `findFieldByName(client: HttpClient, name: string): Promise<RilletField | null>` (`src/util/field.ts`; `HttpClient` from `@prismatic-io/spectral/http`, as `src/client.ts`): `GET /fields`, exact name; several → `invalidInput("Several Rillet fields have the given Field Name.")`.
  - Action `findProductsByFieldValues({ connection, fieldName, values })` → `{ data: { fieldFound: boolean, field: { id, name } | null, results: { value: string, valueId: string | null, deactivated: boolean, products: { id: string, name: string, status: string }[] }[] } }`; results in the order of the cleaned values.

- [ ] **Step 1: Write the failing tests**
  - `stringList.test.ts`: `[" a", "a", "", "b"]` → `["a","b"]`; `'["a"]'` → `["a"]`; rejects (`reason: "VALIDATION_ERROR"`, message contains the label) `"not json"`, `'{"a":1}'`, `[1]`, `[]`, `["  "]`, 101 distinct strings.
  - `findProductsByFieldValues.test.ts` (nock `SANDBOX`; `GET /fields` → `{ fields: [other field, { id: "F1", name: "DealHub SKU", values: [{id:"V1",name:"Add On",deactivated:false},{id:"V2",name:"Support",deactivated:true}] }] }`):
    - `matches products by field and value id across pages`: `/products?limit=100` → `{ products: [p1 (fields [{field_id:"F1",field_value_id:"V1"}], ACTIVE), p2 (no fields key)], pagination: { next_cursor: "c2" } }`, then `cursor=c2` → `[p3 (fields: null), p4 (F1/V2, INACTIVE), p5 (field_id "F9", field_value_id "V1")]`; values `["Add On","Support","Missing"]` → results `[{value:"Add On",valueId:"V1",deactivated:false,products:[{id:p1,name,status:"ACTIVE"}]}, {value:"Support",valueId:"V2",deactivated:true,products:[p4 slim]}, {value:"Missing",valueId:null,deactivated:false,products:[]}]`, `fieldFound: true`, `field: {id:"F1",name:"DealHub SKU"}`.
    - `field name is matched exactly`: fieldName `"dealhub sku"` → `{ fieldFound: false, field: null, results: [] }`, no `/products` request.
    - `skips the product listing when no value exists in the field`: values `["Missing"]` → one result with `valueId: null`, no `/products` request.
    - `fails when several fields have the name` (two `DealHub SKU` fields) → rejects `VALIDATION_ERROR`.
    - `stops after 50 pages` → throws, message contains `50 pages`.
    - `throws on an API error` (`/fields` 500 → rejects `RilletApiError`).
    - `rejects empty values before any request`.
- [ ] **Step 2:** `npx vitest run src/tests/util/stringList.test.ts src/tests/actions/product` → FAIL (modules missing).
- [ ] **Step 3:** Implement the endpoints, `toStringList`, `findFieldByName`, the inputs and the action. Description: "Finds the products carrying given values of a custom field (e.g. a SKU field), all product pages. Per value: its id (null when the field lacks it), whether it is deactivated, and the products (id, name, status). Exact, case-sensitive matching." Inputs' comments: Field Name "The Rillet custom field's exact name, e.g. `DealHub SKU`."; Values "A JSON array of value names (or a code step's array), 1 to 100." Example payload: the test's first result, ids as sandbox-shaped UUIDs.
- [ ] **Step 4:** Same command → PASS; then `npm test`, `npm run typecheck`, `npx biome format .` (no fixes), `npm run lint`, `npm run build`.
- [ ] **Step 5:** Live read test `product.live.test.ts` (as `bankAccount.live.test.ts`): fieldName `DealHub SKU`, values `["Add On"]` → `fieldFound: true`, the result's products contain `Data Storage` (sandbox, 2026-12-07). Run `npm run test:live -- product` → PASS.
- [ ] **Step 6:** README row; our `builder.json` + probe; `npm run builder -- surface rillet --org dev` shows `+ action:findProductsByFieldValues`.
- [ ] **Step 7: Commit** DealHub repo: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Find Products by Field Values: products carrying custom field values.`; our repo: `feat(rillet-component): builder surface and probe for Find Products by Field Values`.

### Task 2: "Add Field Values"

**Files (DealHub repo, same component):**
- Create: `src/actions/field/addFieldValues.ts`, `src/actions/field/index.ts`, `src/actions/field/examplePayloads.ts`; Modify: `src/actions/index.ts`
- Test: `src/tests/actions/field/addFieldValues.test.ts`; Create `src/tests/live/field.write.live.test.ts`
- Docs: `README.md` row after Find Products by Field Values
- Our repo: `builder.json` (+= `addFieldValues`), Create `components/rillet/probes/action.addFieldValues.json` (cases `adds one, one already present` success, `api error echoes the request` error)

**Interfaces:**
- Consumes: Task 1's `toStringList`, `findFieldByName`, the `fieldName`/`values` inputs from `src/inputs/field/fieldValues.ts`, `fieldEndpoints.values(id)`.
- Produces: action `addFieldValues({ connection, fieldName, values })` → `{ data: { field: { id, name }, added: { value: string, valueId: string }[], present: string[], clashes: { value: string, detail: string }[] } }`. Each input value lands in exactly one of the three lists.

- [ ] **Step 1: Write the failing tests** (nock; field F1 with `Add On` (active) and `Support` (deactivated)):
  - `adds only missing values`: values `["Add On","Support","New 1","New 2"]` → two POSTs `/fields/F1/values` with `{ name: "New 1" }`, `{ name: "New 2" }` (200, the whole field back; the new value's id read from the returned field by exact name); result `added: [{value:"New 1",valueId},{value:"New 2",valueId}]`, `present: ["Add On","Support"]`, `clashes: []`.
  - `a duplicate refusal with the exact value on re-read is present`: POST → 400 `{ title: "DuplicatedFieldValue", detail: "Value \"New 1\" already exists." }`, second `GET /fields` has `New 1` → `present: ["New 1"]`.
  - `a duplicate refusal without the exact value is a clash`: values `["add on"]`, POST → 400 DuplicatedFieldValue with detail `Value "add on" already exists.`, re-read has only `Add On` → `clashes: [{ value: "add on", detail: "Value \"add on\" already exists." }]`; the field is re-read once per run however many refusals.
  - `throws when the field is missing` (`dealhub sku`) → rejects `VALIDATION_ERROR`, no POST.
  - `other errors throw`: POST → 400 `{ title: "Other" }` → rejects `RilletApiError`; POST → 500 → rejects.
  - `rejects bad values before any request` (`[]`).
- [ ] **Step 2:** `npx vitest run src/tests/actions/field` → FAIL.
- [ ] **Step 3:** Implement. POSTs run one after another (Rillet's rate limit; at most 100). A refusal is a duplicate when the error is a `RilletApiError` with status 400 and `body.title === "DuplicatedFieldValue"`; refused values are classified after the loop with one `findFieldByName` re-read. Description: "Adds values to a custom field (e.g. new SKUs), only those it lacks; a deactivated value counts as present and is never re-added. Rillet refuses a value differing only by case from an existing one: returned under clashes with Rillet's message."
- [ ] **Step 4:** Same command → PASS; full checks as Task 1 Step 4.
- [ ] **Step 5:** Live write test `field.write.live.test.ts`, opt-in (`RILLET_LIVE_WRITE=1`, sandbox only, field `DealHub SKU`): adds `LIVE-TEST-<timestamp>` → in `added`; adds it again → in `present`; adds its lower-case form → in `clashes`; Find reports it with `products: []`; `afterAll` deletes it with `createRilletClient(connection).delete(\`/fields/${fieldId}/values/${valueId}\`)` (test cleanup only). **Ask the maintainer before running** `RILLET_LIVE_WRITE=1 npm run test:live -- field.write` → PASS, field back to its four values.
- [ ] **Step 6:** README row; `builder.json` + probe; `builder surface` shows `+ action:addFieldValues`.
- [ ] **Step 7: Commit** DealHub repo: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Add Field Values: adds missing custom field values.`; our repo: `feat(rillet-component): builder surface and probe for Add Field Values`.

### Task 3: Docs and release handoff

- [ ] **Step 1:** Our repo: `docs/apps/rillet.md` (anything new from the live runs), component card if `npm run cards` changes it, arc 0005 log, TODO (`@maintainer`: push and publish v22), session log. Commit `docs(rillet): product mapping component actions ready for v22`.
- [ ] **Release (maintainer):** push `DEV-51920`; `builder publish rillet --org dev --confirm dev` (v22); `builder status`; we commit `published/dev.json` (`chore(rillet-component): record v22 published to DEV`).
