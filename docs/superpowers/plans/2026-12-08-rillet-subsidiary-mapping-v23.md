# Rillet component v23: Subsidiary Mapping with Rillet Bank Account Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The rillet data source "Subsidiary Mapping" builds the whole Subsidiaries table the integration needs (a
configurable key column, optional key dropdown, extra typed columns, Rillet subsidiary, Rillet bank account), released
as rillet v23.

**Architecture:** One data source, `src/dataSources/subsidiaryMapping.ts`, reads Rillet's subsidiaries and bank
accounts in parallel and returns a JSON Forms table. Everything DealHub-specific (the key column's title, description
and options, the DealHub Bank Account column) arrives as inputs, so the component stays Rillet-only. Without the new
inputs it produces today's columns plus the bank account column, so saved rows keep their keys.

**Tech Stack:** TypeScript, Spectral, vitest + nock, biome (DealHub repo `external/prismatic`, branch `DEV-51920`);
our builder (`components/rillet/builder.json`, probes).

**Spec:** `docs/superpowers/specs/2026-12-08-rillet-outbound-payments-design.md` (section "Component `rillet` v23").

## Global Constraints

- Data source key `subsidiaryMapping`, label "Subsidiary Mapping", `dataSourceType: "jsonForm"`; result
  `{ schema, uiSchema, data: [] }` as today.
- Inputs: `connection`; `keyColumn` "Key Column" (string, default `DealHub Entity`, trimmed); `keyDescription` "Key
  Description" (string, optional, default `The DealHub entity id (ENT-…) or display id (ENT-1).`); `keyOptions` "Key
  Options" (`type: "code"`, `language: "json"`, optional: an array of `{ value, label }` or its JSON string);
  `extraColumns` "Extra Columns" (`type: "code"`, `language: "json"`, optional: an array of `{ title, description }`).
- Columns in this order: key (required), `Rillet Subsidiary` (required; LEGAL_ENTITY dropdown, title
  `<legal_name or trade_name> (<currency>)`, as today), the extra columns (optional strings, stored under `title`),
  `Rillet Bank Account` (optional; dropdown of ACTIVE bank accounts, title
  `<name> · <subsidiary name> · <currency> · <account_code>`, `const` = `account_code`; subsidiary name = `legal_name || trade_name` of
  that subsidiary in the full `/subsidiaries` list (any type, not only legal entities), else the `subsidiary_id`).
- The wizard page must always open: a Rillet failure turns that column into a typed string whose description says why
  (never the key); malformed Key Options do the same for the key column. Only malformed Extra Columns throw
  (`invalidInput`, a static integration setting).
- Bank accounts: `GET /bank-accounts` (`bankAccountEndpoints.LIST`), response `{ accounts: [...] }`, one response.
- Component code: biome line width 100, `npx biome format .` no fixes; Node 22 (`nvm use` in the component). DealHub
  commits: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailers, never
  pushed by us; `node tools/secrets/secrets.mjs --repo external/prismatic` before committing there.

## Review Focus

- Key Options with a repeated value, a blank label, or a non-string value → one entry per value, label falls back to
  the value, bad items skipped (Task 1 test).
- An INACTIVE bank account → not offered (Task 2 test).
- Bank accounts fail (401) while subsidiaries succeed → subsidiary dropdown stays, bank column typed with the reason
  (Task 2 test).
- No new inputs → the stored keys are exactly `DealHub Entity`, `Rillet Subsidiary`, `Rillet Bank Account` (saved rows
  keep working; Task 1 test).
- Key Options given as `""` or `"[]"` (the integration's hidden var when DealHub can't be read) → typed key column, no
  error text (Task 1 test).

---

### Task 1: Configurable key column, key options and extra columns

**Files (DealHub repo `external/prismatic/components/rillet`):**
- Modify: `src/dataSources/subsidiaryMapping.ts`
- Create: `src/inputs/subsidiaryMapping.ts` (the four inputs)
- Test: `src/tests/dataSources/subsidiaryMapping.test.ts`

**Interfaces:**
- Produces: data source inputs `{ connection, keyColumn, keyDescription, keyOptions, extraColumns }`; a test helper
  `mockRillet({ subsidiaries = SUBSIDIARIES, accounts = [] } = {})` (nock `GET /subsidiaries` and `GET /bank-accounts`)
  used by Task 2.

- [ ] **Step 1: Write the failing tests** (keep the existing ones; every test mocks both calls through `mockRillet`):
  - `keeps today's columns without the new inputs`: `Object.keys(properties)` equals `["DealHub Entity", "Rillet
    Subsidiary", "Rillet Bank Account"]`, `required` equals `["DealHub Entity", "Rillet Subsidiary"]`, the key column has
    the default description.
  - `names the key column from its inputs`: keyColumn `" Customer Group "`, keyDescription `"Group code"` → property
    `Customer Group` with that title and description, first and required.
  - `key options make the key column a dropdown`: `[{ value: "ENT-1", label: "US (ENT-1)" }, { value: "ENT-2", label:
    "" }, { value: "ENT-1", label: "dup" }, { value: 3 }]` → `oneOf` `[{ title: "US (ENT-1)", const: "ENT-1" }, { title:
    "ENT-2", const: "ENT-2" }]`; the same as a JSON string gives the same `oneOf`.
  - `empty key options leave the key typed`: for `""` and `"[]"` → no `oneOf`, the description is the key description.
  - `unreadable key options leave the key typed and say so`: `"nope"` → no `oneOf`, description contains `Key Options`.
  - `extra columns come after the subsidiary, typed and optional`: `[{ title: "DealHub Bank Account", description:
    "BANK-…" }]` → keys `[key, "Rillet Subsidiary", "DealHub Bank Account", "Rillet Bank Account"]`, that property
    `{ type: "string", title: "DealHub Bank Account", description: "BANK-…" }`, not in `required`.
  - `malformed extra columns are refused`: `"nope"` and `[{ description: "no title" }]` → rejects `VALIDATION_ERROR`
    naming `Extra Columns`.
- [ ] **Step 2:** `npx vitest run src/tests/dataSources/subsidiaryMapping.test.ts` → the new tests FAIL.
- [ ] **Step 3:** Implement the inputs and the columns (Rillet Bank Account as a plain optional string until Task 2;
  `toStringList` isn't reused: Key Options are objects). Parse Key Options and Extra Columns with JSON.parse when a
  string, like `toJsonObject`.
- [ ] **Step 4:** Same command → PASS; `npm test`, `npm run typecheck`, `npx biome format .`, `npm run lint`.
- [ ] **Step 5: Commit** (DealHub repo): `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Subsidiary Mapping: configurable key column, key options and extra columns.`

### Task 2: The Rillet Bank Account column

**Files:** Modify `src/dataSources/subsidiaryMapping.ts`; Test: same file; Create `src/tests/live/subsidiaryMapping.live.test.ts` (read-only).

**Interfaces:**
- Consumes: Task 1's columns and `mockRillet`.
- Produces: property `Rillet Bank Account` `{ type: "string", title: "Rillet Bank Account", description, oneOf? }`.

- [ ] **Step 1: Write the failing tests:**
  - `bank accounts are a dropdown of the active ones, labeled`: accounts `[{ name: "Mercury Checking US", currency:
    "USD", subsidiary_id: "sub-us", account_code: "11111", status: "ACTIVE" }, { name: "Old", currency: "USD",
    subsidiary_id: "sub-us", account_code: "99999", status: "INACTIVE" }, { name: "Mercury Checking UK", currency:
    "GBP", subsidiary_id: "sub-uk", account_code: "11112", status: "ACTIVE" }, { name: "Other", currency: "EUR",
    subsidiary_id: "sub-x", account_code: "33333", status: "ACTIVE" }]` → `oneOf` `[{ title: "Mercury Checking US ·
    Dealhub Sandbox · USD · 11111", const: "11111" }, { title: "Mercury Checking UK · Dealhub Sandbox UK · GBP · 11112",
    const: "11112" }, { title: "Other · sub-x · EUR · 33333", const: "33333" }]`; not required.
  - `bank accounts that can't be read leave the column typed and say why`: `/bank-accounts` → 401 → no `oneOf`,
    description matches `/AUTH_FAILED/`, never contains `sandbox_test_key`; the subsidiary column still has its `oneOf`.
  - `no active bank account: typed, and says so`: accounts `[]` → no `oneOf`, description matches `/no active bank account/`.
- [ ] **Step 2:** Same vitest command → FAIL.
- [ ] **Step 3:** Implement: list both in parallel; bank errors handled like `listLegalEntities` (ConnectionError,
  RilletApiError → reason text). Description: `The Rillet bank account payments on this row's invoices are recorded
  in (account code).` plus the reason when typed.
- [ ] **Step 4:** Same command → PASS; full checks as Task 1 Step 4; `npm run build`.
- [ ] **Step 5:** Live read test (as `product.live.test.ts`): the sandbox table offers `11111` and `11112`; run with
  `RILLET_API_KEY` from our repo's `.env` → PASS.
- [ ] **Step 6:** README data source row (inputs, columns); our `components/rillet/probes/dataSource.subsidiaryMapping.json`:
  both cases also answer `GET https://sandbox.api.rillet.com/bank-accounts` (`{ accounts: [one ACTIVE account] }`), plus a
  case `with key options and extra columns`; `npm run -s builder -- check rillet` → all PASS.
- [ ] **Step 7: Commit** (DealHub repo): `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Subsidiary Mapping: Rillet Bank Account column.`; our repo: `feat(rillet-component): Subsidiary Mapping probe with bank accounts and the new inputs`.

### Task 3: Docs and release handoff

- [ ] **Step 1:** Our repo: arc 0007 and 0005 logs, TODO (`@maintainer`: push and publish v23), session log. Commit
  `docs(rillet): Subsidiary Mapping v23 ready`.
- [ ] **Release (maintainer):** push `DEV-51920`; `builder publish rillet --org dev --confirm dev` (v23); `builder
  status`; we commit `published/dev.json`. Then the integration plan.
