# Rillet custom fields — component (rillet v27) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rillet v27 adds the "Metadata Field Mapping" data source (DealHub custom field → Rillet metadata field, dropdowns on both sides) and the "Update Invoice Metadata" action.

**Architecture:** The DealHub knowledge lives in one module, `src/dealhub/customFields.ts`, imported only by the data source; its contract is "Billy connection fields + DealHub object → field names, or why not". The data source reads the Billy connection from `context.configVars` (spike 2026-12-11). Everything else is Rillet-only, in the component's existing patterns (endpoints map, `createRilletClient`, typed errors, nock tests, builder probes).

**Tech Stack:** TypeScript, `@prismatic-io/spectral` 10, vitest 5 + nock, biome, tsdown; our `npm run builder` (probes, surface).

**Spec:** `docs/superpowers/specs/2026-12-11-rillet-custom-fields-design.md` (sections 1–3, Testing).

**Repos:** code in the DealHub repo `external/prismatic/components/rillet` (branch `DEV-51920`); builder files and records in ours (`components/rillet/`). Integration work is the second plan, `2026-12-11-rillet-custom-fields-integration.md`.

## Global Constraints

- DealHub repo commits: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailers; never push (the maintainer pushes and publishes).
- Don't commit or delete the untracked placeholder READMEs (`external/prismatic/README.md`, `components/README.md`).
- Every Rillet call goes through `createRilletClient` (sends `X-Rillet-API-Version: 4`).
- DealHub schema call: `GET <baseUrl>/prismatic/schema?object=<OBJECT>&tenantId=<tenantId>`, unsigned, 15 s timeout. Only `baseUrl` and `tenantId` are read from the Billy connection; `secretKey` is never read, logged or shown.
- The data source never throws on a Rillet or DealHub problem: the page must open; the problem becomes column description text (method, path, status only).
- Rillet metadata TEXT: ≤ 256 characters, single line (the integration enforces; the action passes through).
- Live writes to the Rillet sandbox need the maintainer's approval per action.

## Review Focus

- DealHub answers 200 with an unexpected shape (no `Invoice` root, `customFields` as array, root key in other case) → typed column with a reason, no crash. (Task 1 test.)
- The Billy connection arrives as JSON text, as an object, or not at all (no `context.configVars`, e.g. the builder probe) → same names / typed fallback. (Task 1 test.)
- Rillet definitions: archived ones, ones for CUSTOMER only, keys with dots (`metadata.po_ref`) → only ACTIVE ones for the entity type, key stored verbatim. (Task 3 test.)
- DealHub field names with quotes, `<>`, `;`, `°`, `Ñ` (INV-000013) → listed verbatim, sorted case-insensitively. (Task 1 test.)
- The secret key never appears in the form, in a `problem`, or in a log line. (Task 1 and 3 tests.)

---

### Task 1: DealHub module

**Files:**
- Create: `src/dealhub/customFields.ts`
- Test: `src/tests/dealhub/customFields.test.ts`

**Interfaces:**
- Produces:
  - `type DealhubObject = "INVOICE" | "ACCOUNT"`
  - `billyFields(value: unknown): { baseUrl?: string; tenantId?: string }` — accepts the connection object (`{ fields }`) or its JSON text; anything else → `{}`.
  - `listDealhubCustomFields(billy: { baseUrl?: string; tenantId?: string }, object: DealhubObject): Promise<{ names: string[]; problem: string }>` — never throws.

- [ ] **Step 1: Write the failing tests** (nock on `https://dealhub.example.com`, tenant `1526`):
  - `lists the invoice custom field names, sorted case-insensitively` — body `{ Invoice: { properties: { customFields: { properties: { pickfield_1: {}, Custom_B: {}, ">Lab3l°\"0;'": {} } } } } }` → `names` `[">Lab3l°\"0;'", "Custom_B", "pickfield_1"]`, `problem` `""`; asserts the request path `/prismatic/schema?object=INVOICE&tenantId=1526` and that it had no `Authorization` header.
  - `reads the ACCOUNT root for ACCOUNT` — root `Account`.
  - `finds the root key in any case` — root `invoice`.
  - `empty customFields → no names, says so` — `problem` contains `has no custom field`.
  - `no baseUrl or tenantId → no call, says the connection is not set up` (nock asserts no request).
  - `HTTP 500 → problem "Couldn't list DealHub custom fields: HTTP 500."`; `network error → problem mentions network error`; `non-JSON body → problem`.
  - `billyFields` cases: object with `fields`; JSON text of it; `null`; `"not json"`; object without `fields` → `{}`; result never contains `secretKey`.
  - `no problem text ever contains the tenant's secret` — connection with `secretKey: "SECRET-XYZ"` across all failure cases; assert no `problem` includes it.

- [ ] **Step 2: Run** `npm test -- src/tests/dealhub` → FAIL (module missing).
- [ ] **Step 3: Implement** both functions. `fetch` with `AbortSignal.timeout(15000)`, `Content-Type: application/json`, nothing else. Trailing slashes on `baseUrl` stripped. Sorting: `a.toLowerCase().localeCompare(b.toLowerCase())`. File header comment: the contract, and that replacing the source changes only this file.
- [ ] **Step 4: Run** `npm test -- src/tests/dealhub` → PASS; `npm run typecheck && npm run lint` → clean.
- [ ] **Step 5: Commit** `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - DealHub custom field list (module).`

### Task 2: Action "Update Invoice Metadata"

**Files:**
- Modify: `src/endpoints/invoice.ts` (add `METADATA: (id) => /invoices/{id}/metadata`)
- Create: `src/inputs/invoice/updateInvoiceMetadata.ts`, `src/actions/invoice/updateInvoiceMetadata.ts`
- Modify: `src/actions/invoice/index.ts`, `src/actions/invoice/examplePayloads.ts`, `README.md` (actions table)
- Test: `src/tests/actions/invoice/updateInvoiceMetadata.test.ts`
- Ours: `components/rillet/probes/action.updateInvoiceMetadata.json`, `components/rillet/builder.json` (surface)

**Interfaces:**
- Produces: action key `updateInvoiceMetadata`; inputs `connection`, `invoiceId` (reuse `inputs/invoice/invoiceId.ts`), `metadata` (code/JSON: object of key → string or null); returns `{ data: { held: false, metadata: <Rillet's answer> } }` on 200, `{ data: { held: true, proposal } }` on 202.

- [ ] **Step 1: Write the failing tests:**
  - `patches the invoice's metadata` — nock `PATCH /invoices/inv-1/metadata` with body `{ metadata: { "metadata.po_ref": "PO-1" } }` → 200 `{ metadata: {...} }`; result `held: false`.
  - `accepts the metadata as JSON text`.
  - `202 → held: true with the proposal`.
  - `400 → typed RilletApiError with Rillet's reason` (as other actions' 400 tests).
  - `refuses an empty or non-object metadata before any call` (`{}`, `[]`, `"x"`, a value that is a number) → `invalidInput`, no request.
  - `refuses a bad invoice id before any call` (as Get Invoice).
- [ ] **Step 2: Run** `npm test -- updateInvoiceMetadata` → FAIL.
- [ ] **Step 3: Implement** with `toJsonObject(metadata, "Metadata")`; every value a string or `null`; `client.patch`. No retry change (PATCH stays non-retried in `shouldRetry`).
- [ ] **Step 4: Run** the tests → PASS. Add the probe (cases: 200, 202, 400) and `updateInvoiceMetadata` to `surface.actions`; run `npm run builder -- check rillet` (ours) → PASS.
- [ ] **Step 5: Commit** (DealHub repo) `… - Update Invoice Metadata.`; ours: probe + surface, `feat(rillet): Update Invoice Metadata probe and surface`.

### Task 3: Data source "Metadata Field Mapping"

**Files:**
- Create: `src/endpoints/metadata.ts` (`DEFINITIONS: "/metadata-definitions"`), `src/inputs/metadataMapping.ts`, `src/dataSources/metadataMapping.ts`
- Modify: `src/dataSources/index.ts`, `README.md` (data sources table)
- Test: `src/tests/dataSources/metadataMapping.test.ts`
- Ours: `components/rillet/probes/dataSource.metadataMapping.json`, `components/rillet/builder.json` (surface, and an `allow` entry `probe-incomplete` like subsidiaryMapping's)

**Interfaces:**
- Consumes: Task 1 `billyFields`, `listDealhubCustomFields`.
- Produces: data source key `metadataMapping`, type `jsonForm`. Inputs: `connection`; `rilletEntityType` (`INVOICE` | `CUSTOMER`, default `INVOICE`); `dealhubObject` (`INVOICE` | `ACCOUNT`, default `INVOICE`); `dealhubConnection` (string, default `Dealhub Billy Connection`); `keyColumn` (default `DealHub Custom Field`). Stored rows: `[{ "<keyColumn>": "<DealHub name>", "Rillet Field": "<metadata key>" }]` — the integration plan reads exactly these two property names.

- [ ] **Step 1: Write the failing tests** (`harness.dataSource("metadataMapping", inputs, { configVars: { "Dealhub Billy Connection": { fields: { baseUrl, tenantId, secretKey } } } })`; nock both hosts):
  - `both dropdowns, rows pre-filled` — DealHub names `custom_field_1`, `pickfield_1`; definitions: ACTIVE INVOICE `metadata.po_ref` "PO Reference", ACTIVE CUSTOMER-only `metadata.seg`, ARCHIVED INVOICE `metadata.old` → Rillet `oneOf` = `[{ title: "PO Reference", const: "metadata.po_ref" }]`; DealHub `oneOf` both names; `data` = two rows with only the DealHub side; `required` = `["DealHub Custom Field"]`.
  - `CUSTOMER entity type lists customer definitions`.
  - `Rillet unreadable (500) → Rillet column typed, description names the status`; `no definitions → typed, description says to create one in Rillet Settings`.
  - `DealHub unreadable or no configVars → DealHub column typed, description carries the module's problem; data []`.
  - `accordion layout headed by the DealHub column; a Label element first` (text mentions "before Post").
  - `the form never contains the secret key` (`JSON.stringify(result)` excludes `secretKey`'s value).
  - `the Billy connection as JSON text works the same`.
- [ ] **Step 2: Run** `npm test -- metadataMapping` → FAIL.
- [ ] **Step 3: Implement.** Reuse `accordionLayout` by moving it from `subsidiaryMapping.ts` to `src/dataSources/accordionLayout.ts` (both import it; subsidiaryMapping's tests stay green). Definitions: `GET /metadata-definitions`, keep `status === "ACTIVE"` and `entity_types` including the input type. Both lists fetched with `Promise.all`; each failure caught into description text. Page `Label` text: "Each DealHub custom field can fill one Rillet metadata field. Leave Rillet Field empty to skip it. Values are sent when the invoice is posted: fill them in DealHub before Post."
- [ ] **Step 4: Run** `npm test` (whole component) → PASS; typecheck, lint clean. Probe (cases: both lists from Rillet with no configVars → DealHub typed; Rillet 500) + surface; `npm run builder -- check rillet` → PASS.
- [ ] **Step 5: Commit** (DealHub repo) `… - Metadata Field Mapping data source.`; ours `feat(rillet): Metadata Field Mapping probe and surface`.

### Task 4: Live checks and release prep

**Files:**
- Create: `src/tests/live/metadata.live.test.ts` (read: definitions list parses), `src/tests/live/metadata.write.live.test.ts` (opt-in, `RILLET_LIVE_WRITE=1`: PATCH one key on a named sandbox invoice, read it back via `GET /invoices/{id}/metadata`)
- Modify: `README.md` (version notes), our `components/rillet.md` card via `npm run cards` (keep only the rillet card's diff)

- [ ] **Step 1:** Maintainer creates one Rillet metadata definition for invoices (Settings), e.g. "PO Reference". Run the read live test → PASS; record the key in `docs/apps/rillet.md` ("Metadata").
- [ ] **Step 2 (approval):** run the write live test once against a revenue-recognition-only sandbox invoice (e.g. INV-TEST-1208) → PASS; log the result (status code, value read back) in arc 0010 and `docs/apps/rillet.md`.
- [ ] **Step 3:** `npm test && npm run typecheck && npm run lint && npm run build` → all clean; `npm run builder -- check rillet` → PASS; surface shows the two additions only.
- [ ] **Step 4: Commit** DealHub `… - Metadata live tests and README.`; ours: card + docs. Hand over to the maintainer for push and `npm run builder -- publish rillet --org dev --confirm dev` (v27); commit the record `components/rillet/published/dev.json`.
