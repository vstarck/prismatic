# Rillet Payments Sync (phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An on-demand flow that re-syncs the Rillet invoices whose payments changed since a date (or given invoices) by invoking Update Invoice Payments for each.

**Architecture:** A new `rillet` component action lists the org's payments updated since a date, following Rillet's cursor (component v21). A new async flow "Rillet Payments Sync" reads `{ since?, invoiceIds? }`, lists when needed, takes the distinct invoice ids and invokes "Update Invoice Payments" once per invoice.

**Tech Stack:** Component: TypeScript, Spectral, vitest + nock, biome (DealHub repo `external/prismatic`, branch `DEV-51920`). Integration: Node 26 CommonJS steps, node:test, `build-yaml.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-07-rillet-payments-sync-design.md`

## Global Constraints

- Every Rillet interaction goes through a `rillet` component action (maintainer, 2026-12-07); integration steps never call Rillet.
- Action key `listPaymentsUpdatedSince`, label `List Payments Updated Since`; flow name `Rillet Payments Sync`, async, `endpointSecurityType: customer_optional`.
- Default window: 3 days before now. No step name in the new flow contains "account" (router labelling).
- Component code: biome line width 100, `npx biome format .` reports no fixes; DealHub commit subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailers; their repo is committed, never pushed by us.
- Integration code matches the surrounding steps (comment density, names); Node 26 (`. ~/.nvm/nvm.sh; nvm use`).
- The builder only ships an action listed in `components/rillet/builder.json` `surface.actions` with `components/rillet/probes/action.<key>.json`.

## Review Focus

- `since` not a date (e.g. `"yesterday"`) → the action throws before calling Rillet; the flow's input step rejects it first (Task 1 and 2 tests).
- Rillet returns a cursor forever (bug or loop) → the action stops at a page cap and throws, never spins (Task 1 test).
- A listing with no payments → the flow dispatches nothing and answers `invoiceIds: []` (Task 2 test).
- `invoiceIds` with blanks, duplicates or non-strings → trimmed, de-duplicated, invalid rejected (Task 2 test).
- Payments with no `invoice_id` → ignored when collecting invoices (Task 2 test).

---

### Task 1: Component action "List Payments Updated Since" (rillet v21)

**Files (DealHub repo `external/prismatic/components/rillet`):**
- Modify: `src/endpoints/invoice.ts` (add `ALL_PAYMENTS: "/invoice-payments"`)
- Create: `src/inputs/invoice/since.ts` (input `since`)
- Create: `src/actions/invoice/listPaymentsUpdatedSince.ts`; Modify: `src/actions/invoice/index.ts`, `src/actions/invoice/examplePayloads.ts`
- Test: `src/tests/actions/invoice/listPaymentsUpdatedSince.test.ts`
- Docs: `README.md` action table row (after List Invoice Payments)
- Our repo: `components/rillet/builder.json` (`surface.actions` += `listPaymentsUpdatedSince`), Create `components/rillet/probes/action.listPaymentsUpdatedSince.json` (cases: `two pages` success, `api error echoes the request` error; `{{PII}}` in bodies as the other probes)

**Interfaces:**
- Produces: action `listPaymentsUpdatedSince({ connection, since })` → `{ data: { payments: Record<string, unknown>[] } }` (Rillet's payment objects untouched, all pages concatenated in Rillet's order).

- [ ] **Step 1: Write the failing tests** (nock, `SANDBOX`, as `listInvoicePayments.test.ts`):
  - `follows next_cursor and returns every page in order`: page 1 query `updated.gt=2026-12-04T00:00:00Z&sort_by=updated&limit=100` → `{ payments: [p1,p2], pagination: { next_cursor: "c2" } }`; page 2 same query plus `cursor=c2` → `{ payments: [p3], pagination: {} }`; result `{ payments: [p1,p2,p3] }`; input `since` given as `" 2026-12-04T00:00:00Z "` (trimmed).
  - `returns an empty list` (`{ payments: [], pagination: {} }` → `{ payments: [] }`).
  - `rejects a since that is not a date, without calling Rillet` (`"yesterday"` → throws message containing `since`; no nock interceptor consumed).
  - `stops after 50 pages` (every page returns a cursor → throws a message containing `50 pages`).
  - `throws on an API error` (422 → rejects).
- [ ] **Step 2:** `npx vitest run src/tests/actions/invoice/listPaymentsUpdatedSince.test.ts` → FAIL (action not found).
- [ ] **Step 3:** Implement. `since` input: string, required, `clean: toTrimmedString`, comment "ISO date-time; payments updated after it". Action: validate `Number.isNaN(Date.parse(since))` → throw; loop `client.get(invoiceEndpoints.ALL_PAYMENTS, { params })` with `limit: 100`, `sort_by: "updated"`, `updated.gt`, `cursor` when set; `MAX_PAGES = 50`. Description: "Lists the organization's invoice payments updated after a date (any invoice, any status), all pages. For catching up payments a webhook missed." Example payload: two payments from the sandbox shape, ids replaced.
- [ ] **Step 4:** Same command → PASS; then `npm test` (component), `npx biome format .` (no fixes), `npx biome lint .`, `npm run build`.
- [ ] **Step 5:** README row; our repo's `builder.json` and probe; `npm run builder -- surface rillet --org dev` shows `+ action:listPaymentsUpdatedSince`.
- [ ] **Step 6: Commit** in the DealHub repo: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - List Payments Updated Since: the org's payments updated after a date, all pages.`; in our repo: `feat(rillet-component): builder surface and probe for List Payments Updated Since`.
- [ ] **Release (maintainer):** push `DEV-51920`, `builder publish rillet --org dev --confirm dev` (v21), then `builder status`, commit `published/dev.json`.

### Task 2: Flow "Rillet Payments Sync"

**Files (`integrations/rillet`):**
- Create: `steps/payments-sync-input.cjs`, `steps/payments-sync-invoices.cjs`
- Modify: `build-yaml.mjs` (new flow last; `C.rillet` version 20 → 21), `yaml.test.mjs` (flow order, router-contract list, version pin, the new flow's shape), `mocked-runs.mjs` only if it lists flows
- Test: `steps/payments-sync.test.mjs`
- Docs: `README.md` (flow build sheet, flows list, status row), `TARGET.md` change log; regenerate `rillet.yml` (`node integrations/rillet/build-yaml.mjs --write`)

**Interfaces:**
- Consumes: Task 1's action (`listPaymentsUpdatedSince`, `results.payments[].invoice_id`).
- Produces: flow steps, in order: `Rillet Payments Sync Trigger` (webhook) → `Get Input` (`getInput.results = { since: string|null, invoiceIds: string[]|null, list: boolean }`) → `Needs Listing` (ifTrue `getInput.results.list`, Yes: `List Payments` = rillet `listPaymentsUpdatedSince` with `since` = ref `getInput.results.since`) → `Get Invoices` (`getInvoices.results = { since: string|null, invoiceIds: string[], items: { invoiceId }[] }`) → `Loop Over Invoices` (items `getInvoices.results.items`; body `Sync Invoice` = Invoke Flow "Update Invoice Payments", data = ref `loopOverInvoices.currentItem`) → `Return Dispatched` (200, jsonBody = ref `getInvoices.results`).

- [ ] **Step 1: Write the failing tests** in `steps/payments-sync.test.mjs`:
  - input: `{}` → `list: true`, `since` = ISO string 3 days before a frozen `Date.now`; `{ since: "2026-12-01T00:00:00Z" }` → that since; `{ invoiceIds: [" a ", "a", "b"] }` → `list: false, invoiceIds: ["a","b"], since: null`; throws a plain error naming the field for `{ since: "yesterday" }`, `{ invoiceIds: [] }`, `{ invoiceIds: [1] }`, a non-object body.
  - invoices: from `listPayments.results.payments` `[{invoice_id:"x"},{invoice_id:"y"},{invoice_id:"x"},{}]` → `invoiceIds: ["x","y"]`, `items: [{invoiceId:"x"},{invoiceId:"y"}]`, the input's `since` carried, and logs `Rillet Payments Sync: 2 invoice(s) to sync`; when not listing, the input's `invoiceIds`; an empty listing → `[]`.
  - `yaml.test.mjs`: the flow's step names in order (above), async, `customer_optional`; `Needs Listing` Yes = [`List Payments`]; loop body = [`Sync Invoice`], its data = ref `loopOverInvoices.currentItem`; `Sync Invoice` flowName `Update Invoice Payments`; every rillet step pins version 21; flow order and router-contract lists end with `Rillet Payments Sync`.
- [ ] **Step 2:** `node --test integrations/rillet/steps/payments-sync.test.mjs integrations/rillet/yaml.test.mjs` → FAIL.
- [ ] **Step 3:** Implement the two steps and the flow (`flow('Rillet Payments Sync', '<description>', false, [...])`, no FIFO); `invoke` helper takes the data ref as a parameter instead of the fixed `getEvent.results.flowInput` (keep Rillet Webhook's output identical).
- [ ] **Step 4:** Same command → PASS; `npm test` (all), `build-yaml.mjs --write`, `iview check` (no errors; the new action is expected as `unverified-action` until an export has it), `validate-yaml` → `valid: true`.
- [ ] **Step 5:** README and TARGET.
- [ ] **Step 6: Commit** `feat(rillet): Rillet Payments Sync flow, on-demand catch-up of Rillet payments`.

### Release (maintainer approval at each step)

Component v21 published first. Then: backup export of the draft (`SW50ZWdyYXRpb246NjA0MDQ5YTItMTMzYS00ZmU1LThiYjEtOWVmNDQ4YWUwNzA3`) compared with v28's source, committed; replace-import; re-export == `rillet.yml`; test URLs of the 7 existing flows unchanged; designer tests: `{ "invoiceIds": ["94e718ec-8305-3b5e-8f7e-5e7c2453629b"] }` (one dispatch, linked run skips: nothing missing) and `{}` (several dispatches; watch the FIFO queue); publish.
