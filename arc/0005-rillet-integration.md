---
id: 0005
title: DealHub ⇄ Rillet integration
status: active
started: 2026-11-02
finished:
depends_on: [0002]
---

# 0005. DealHub ⇄ Rillet integration

## Goal
A low-code Prismatic integration that syncs ERP entities between DealHub and Rillet, with the same
contract towards DealHub as the existing NetSuite integration. The target is `integrations/rillet/TARGET.md`.

## Out of scope
Bills, vendors, journal entries, reports (unless the target doc changes).

## Exit criteria
- [ ] `integrations/rillet/TARGET.md` agreed (status `agreed`, open questions 1–4 answered)
- [ ] Integration imports cleanly (`prism integrations validate-yaml`, `iview check` with 0 errors)
- [ ] All P0 scenarios in TARGET §10 pass against Rillet sandbox + DealHub stage
- [ ] Sanitized fixtures for each DealHub event committed
- [ ] Export committed in `integrations/rillet/` with README (ids, region, status)

## Prep before kickoff (blockers have lead time)
- [x] **Ask Rillet to enable API access** on a sandbox org, then create an API key (lead time unknown). Key works (2026-11-04)
- [ ] Get DealHub stage access, and confirm with the DealHub config owner how events and `eventType` names are set
- [ ] Capture real DealHub payloads for customer, invoice-created and invoice-cancelled (listening mode on the NetSuite sandbox instance)
- [ ] Export the NetSuite sandbox **instance** config (mapping config var values) as the mapping baseline
- [x] Download Rillet's OpenAPI spec into `docs/apps/rillet/` (or confirm the agent can use Rillet's MCP / `.md` docs)
- [ ] Dev-only Prismatic smoke test calling the Rillet API (`integrations/rillet-dev/`, integration renamed "DEV – Rillet" on 2026-11-09): code step written and verified locally; build in the designer, export, commit
- [ ] Send TARGET §11 questions 1, 2, 4, 6, 7, 9 to the client before kickoff

## Tasks (after kickoff)
- [ ] Fill TARGET §5 (field mapping) from OpenAPI + NetSuite mappings
- [ ] Shared Rillet request helper for code steps (auth, version, 429 backoff, idempotency, pagination)
- [x] Rillet component (ADR 0006/0007): scaffold `components/rillet/` in DealHub's repo (branch DEV-51920), connection + client + one read-only action with offline tests (2026-11-12, uncommitted)
- [x] Component: stop `detail` reaching error messages (`client.ts` interceptor): `pii-in-error` from `builder check rillet` (2026-11-16)
- [ ] (no action has a debug input since v3; needed only if one is added) Component: replace Spectral's `createClient({ debug })` body logging with a debug mode that logs method, path, status and timing only: `pii-in-console` (only actions with a `debug` input; not in the MVP surface)
- [x] Component: triage `dist:assigned-secret`, `dist:email`, `dist:phone` in the bundle: all dependency code (Spectral `testing.js`, date-fns JSDoc), allowed per hit in `components/rillet/builder.json` (2026-11-16)
- [x] Component MVP (maintainer, 2026-11-16): scaffold + `healthCheck` action (`GET /api-key`); builder surface = `healthCheck` only; `builder check rillet` passes (2026-11-16)
- [x] Component MVP: first publish to the DEV org: `rillet` v1 in "DealHub - EU - Dev" (2026-11-16)
- [x] Component MVP: run Health Check in the DEV org: scratch integration "DEV – Rillet - Scratch" (webhook → Health Check → Stop Execution), sandbox connection → `{ connected: true, environment: "sandbox" }`, 1106 ms (2026-11-16)
- [x] Component: replace the template description "Rillet Integration" (`src/index.ts`): "Rillet accounting API: customers, invoices and payments" (v2, 2026-11-16)
- [x] Component: `findInvoiceByExternalReference` (read-only), published as `rillet` v2 to "DealHub - EU - Dev" (2026-11-16)
- [x] Component v3 (ready, not published): Find Customer by External Reference without its `debug` input (sidesteps `pii-in-console`), blank-reference guards on both finds, `dealhub` examples; surface + probe (2026-11-17)
- [x] Component v4 (ready, not published): Create Customer (`POST /customers`, body as JSON, input style A chosen by the maintainer); one approved sandbox write: customer `01a1e993-…` (2026-11-17)
- [ ] Grow the surface (order in the log's "Next (component)"; `pii-in-console` fix before any action with a debug input ships)
- [ ] Router: replace the fixed 40 s sleep with a bounded poll-until-complete loop; single callback path (router only)
- [ ] Customer, Invoice Created, Invoice Cancelled flows
- [x] ACCOUNT callback when Find Customer finds the customer but DealHub has no ERP ids (v19, 2026-12-02) (NetSuite's "Account Needs
      Update?" → `updateAccount` callback in Invoice Posted): today a pre-existing customer, or a lost first callback,
      leaves DealHub without the account's Rillet ids
- [x] Look the customer up by `accountSyncData.erpInternalId` first (v19, verified with INV-000010) (Get Customer, rillet v18), then by our reference
      (NetSuite: erpInternalId, then the validation field): respects links DealHub already holds; part of Q6
- [ ] PRD review fixes (2026-12-01), ours to do: zero-total invoices not synced (PRD Story 8; today created); quantity
      ≤ 0 and a half period (start or end only) refused locally with a typed reason (today a bare Rillet 400 / revenue
      on the invoice date); account failures reported on the account (FAILURE ACCOUNT callback) ✓ 2026-12-02; a failed
      DealHub callback made visible ✓ 2026-12-02; less personal data in step results ✓ 2026-12-02 (design
      `docs/superpowers/specs/2026-12-02-rillet-account-failures-callbacks-pii-design.md`). Known, not fixed: dates in
      UTC+13/+14 shift a day (nearest-UTC-midnight rule)
- [ ] (P1) Rillet webhook router with HMAC verification + dedup
- [ ] `iview check` rule ideas: flows calling Rillet without an idempotency key (heuristic), and synchronous agentic flows

## Log
- 2026-10-30: Planned. Prepared the target-doc template, a pre-filled draft, and app notes (`docs/apps/rillet.md`,
  `docs/apps/dealhub.md`). Key findings: no Prismatic connector for Rillet or DealHub; Rillet's webhook signature
  format is incompatible with Prismatic's HMAC trigger (verify in a code step); the existing router sleeps a fixed
  40 s then polls once. Keep polling, since it catches any callee failure, but loop until complete instead of a fixed wait (sync
  Invoke Flow is capped at ~30 s, too short for invoice flows). DealHub targets flows by **name**.
- 2026-11-02: Reviewed DealHub's PRD "DH -> Rillet Integration (Account, Invoice, Invoice Line, Payment)" (kept out of
  git in `stuff/`). It answers most TARGET §11 questions but widens scope (payments outbound/inbound/bidirectional) and
  drops cancellation. Blockers raised: payments on `REVENUE_RECOGNITION_ONLY` invoices, pre-existing Rillet customers
  without external references, the unknown V2 DealHub contract, duplicate invoices around approval proposals.
  Committed Rillet's OpenAPI spec (`docs/apps/rillet/openapi.json`) and rewrote `docs/apps/rillet.md` against it.
  Findings that affect TARGET: idempotency exists only for invoice approval proposals (TARGET §4 assumes a header on
  every POST), DealHub ids go in external references (answers Q5), API version is 4. TARGET not updated yet.
- 2026-11-12: ADR 0006 accepted (target-agnostic Rillet component, local first). Component task added; Q21 in TARGET.
- 2026-11-12: ADR 0007 (component in DealHub's repo, `components/rillet/`). Scaffold done: `findCustomerByExternalReference`, 15 mocked tests, 1 live read-only test passing against the sandbox. Not committed.
- 2026-11-12: Component on Node 22 (Prismatic runner). README scope rewritten as a ✅/⬜ list. Spec: `GET /invoices` filters by external reference; `GET /invoice-payments` takes `updated.gt`.
- 2026-11-13: Component action surface specced from the PRD stories (component README, table: name, description, endpoints). Approach: one action per endpoint plus Rillet-quirk helpers (merge update, paging). Not implemented.
- Next (component): pagination → test connection (`GET /organizations/self`) → raw request → customer get/create/update → products/lookups + data sources → invoices → payments → webhook trigger. Fix TARGET §4 (idempotency only on invoice creation proposals, not every POST).
- 2026-11-13: `builder check rillet` (components/rillet/, tools/builder) fails as expected: `pii-in-error`, `pii-in-console` (debug on), and 4 `dist:*` scanner hits in the bundle. Fix tasks added above.
- 2026-11-16: Maintainer: the MVP is the component scaffold + a health check action; grow it once publishing works. Added `healthCheck` (`GET /api-key` → `{ connected, environment }`, `AUTH_FAILED` on 401), test-first; error messages no longer carry Rillet's `detail` (kept on `body`). Builder surface narrowed to `healthCheck` with a probe; the 4 bundle hits triaged as dependency code and allowed per hit. `builder check rillet` exit 0; component 18/18 tests, typecheck, lint, build, secret scans clean. Nothing committed; not published.
- 2026-11-16: Published `rillet` v1 (surface `healthCheck`) to "DealHub - EU - Dev" via `builder publish` (component commit 24e6e9b, record `components/rillet/published/dev.json`). `status`: record = live v1; `surface --org dev`: no changes. Not yet run inside Prismatic.
- 2026-11-16: MVP verified in Prismatic: Health Check ran in "DealHub - EU - Dev" (instance "DEV – Rillet - Scratch") against the Rillet sandbox: `connected: true`, `environment: sandbox`, 1106 ms. Deploy path proven end to end (source → builder check → publish → runner).
- 2026-11-16: Published `rillet` v2 to "DealHub - EU - Dev" (surface `healthCheck` + `findInvoiceByExternalReference`; component commit 45a1f9b, record c4e4b90). First publish through prism 11. `status`: record = live v2; `surface --org dev`: no changes. Not yet run inside Prismatic.
- 2026-11-16: v2 verified in Prismatic: Find Invoice by External Reference in "DEV – Rillet - Scratch" (type `Customer_Custom`, id `INV-TEST-1794081727182`) → `found: true`, invoice `a2604e11-…`. Rillet external reference types: one org-wide type `dealhub` (created in the sandbox UI) for every entity; invoice UI has no reference field (API only). Search: type case-insensitive, id exact (`docs/apps/rillet.md`).
- 2026-11-17: v3 verified in Prismatic: Find Customer by External Reference (`dealhub`/`TEST-1`) → `found: true`, customer `01a10f29-…` with its `external_references`. Both lookups now run in DEV.
- 2026-11-17: Maintainer set the MVP: a new "Rillet" integration with Invoice Posted, Create Account Rillet and Dealhub Callback, happy paths only, fixed mapping in code (option A), mocked tests in DealHub DEV, then hand-off to DealHub (marketplace publish + end-to-end test are theirs). Design approved: `docs/superpowers/specs/2026-11-17-rillet-mvp-design.md`. Component needs Create Invoice (v5).
- 2026-11-17: Component v5 (Create Invoice) published and run in Prismatic (scratch): invoice `acbb32b8-…` `TEST-PRISMATIC-INV-1`, tax on lines only → not doubled, period kept. Invoices/lines need `CUSTOMER_CUSTOM` references (ADR 0009).
- 2026-11-17: Importable YAML `integrations/rillet/rillet.yml`, generated from the build sheet and `steps/` by `build-yaml.mjs` (drift test in `npm test`). `prism integrations validate-yaml` passes (DEV). Prismatic parses YAML 1.1: a bare `Yes` branch name failed as boolean `True`.
- 2026-11-17: Maintainer's assumption for the end-to-end test (unconfirmed with DealHub): all sandboxes, Subskribe sandbox → DealHub DEV → our Rillet sandbox. Recorded in the build sheet's hand-off section.
- 2026-11-17: Mocked run 1 (Create Account Rillet, `ACCT-1`) in the designer: customer created `01a1ea86-…`, email flags stored false, address and `MAIN_SENDER` email kept; Billy callback failed and was ignored (no connection in the test config), as designed.
- 2026-11-17: Mocked run 2: customer found, not created again. Run 3 (Invoice Posted): Sync Account returned plain `{id, tranId}`; Create Invoice got 400, Rillet's `idempotency_key` must be a UUID (the raw invoice id was sent). Fixed: Get Invoice Payload derives a UUID v5 from the invoice id; YAML regenerated, to re-import.
- 2026-11-17: Mocked run 3 (after re-import) passes: invoice `0995bf9b-…` `INV-TEST-1` for customer `01a1ea86-…`, `held: false`, idempotency key accepted; lines carry `Customer_Custom` refs, line 1 period 2026-11-06 → 2027-11-05, line 2 (no period) gets the invoice date; tax 103.95 once, total 1304.25; `payment_terms` 30 derived from the dates. Response `{id, tranId: "INV-TEST-1"}`.
- 2026-11-17: Mocked runs 4 (invoice re-sent: found, still one invoice and one customer in Rillet) and 5 (Dealhub Callback: Parse Callback output correct; Billy step failed and was ignored, no connection on the test customer) pass. All 5 mocked runs pass. Untested until the end-to-end test: the Billy callbacks themselves, and the router reading our results.
- 2026-11-18: Supervisor review applied (maintainer: "yes to all"). Invoice Posted finds the customer itself and invokes Create Account Rillet only when it is missing; early returns via Stop Execution per case (no customer 404, invoice already in Rillet 200, held for approval 202; the router reads `error` as FAILURE, ignores the status); Create Account Rillet gets a 404 early return when no customer id comes back; step-id constants removed; the YAML embeds the steps without comment lines (tests run the same stripped code); latest public components (code 11, webhook-triggers 9, cross-flow 4). Idempotency: `rillet` v6 (component 21ecd45) turns any non-UUID key into a UUID v5 (same namespace as before, so keys are unchanged); published to DEV, record = live v6. The flow passes the DealHub invoice id. validate-yaml: valid. Suite 228/229 (1 skipped). To do: re-import, re-run the mocked runs.
- 2026-11-18: **End-to-end test passed** (maintainer): integration deployed (the reviewed version, rillet v6), configured through the wizard, one invoice posted in Subskribe. Checked: the event reached the right instance, the router called Invoice Posted, the customer was missing so Create Account Rillet ran, the execution ended correctly, payloads and results looked right. Result: customer and invoice in Rillet, Subskribe shows a successful Invoice Sync Job, Prismatic all green. Now verified: router → instance routing, Invoke Flow in a deployed instance, the router reading our result, the invoice callback reaching DealHub. Not covered by this run: the account sync status in DealHub, the externalId DealHub shows, a re-sent event, a failure path, held for approval.
- 2026-11-18: End-to-end result in DealHub: invoice INV-000001 ERP Sync Status Success, ERP Internal ID = the Rillet invoice id, message "Invoice Posted run SUCCESSFULLY."; sync job "Prismatic Invoice Sync" successful, 1 attempt, under 1 s. Object Id = the invoice number, so the router's entityId is likely the number: the externalId question (number vs id) is probably moot, to confirm from the real payload.
- 2026-11-18: Real Invoice Posted payload from the e2e run, sanitized (personal and client data replaced, ids/amounts/dates kept; secrets scanner clean) → `fixtures/invoice-posted-dev.json`, with a test pinning the mapping Rillet accepted. `entityId` = `invoiceNumber`: the externalId question is closed. Dates at 08:00 UTC (US Pacific), account ids are short random codes, not `ACCT-…`.
- 2026-11-18: Second end-to-end invoice (same account): Find Customer found it, Customer Exists → Yes (Sync Account skipped), Has Customer → Yes, Find Invoice → Else, Create Invoice, Held For Approval → Else, Return Invoice Response; 7 s, all green. The review's inline customer lookup verified in a deployed instance.
- 2026-11-18: Second e2e payload (INV-000002, sanitized → `fixtures/invoice-posted-dev-2.json`, tested): Subskribe sends `dataPayload.accountSyncData` with what our account callback stored (`erpSyncStatus` SUCCESS, `erpInternalId` = Rillet customer id, `erpExternalId` = account id, message "Rillet customer created."): the account callback reaches DealHub (verified), and TARGET Q16 confirmed live (a later version could use `erpInternalId` instead of Find Customer). 11 monthly up-front lines across the DST change map to contiguous inclusive periods. Still unseen in real data: tax, discounts, quantity > 1.
- 2026-11-18: Idempotency revisited (maintainer: no magic values). Rillet accepts any UUID version (java.util.UUID; v8 checked in the sandbox, no write). `rillet` v7 (component 531807b, not pushed): a non-UUID key becomes its UUID v8, SHA-256 of the string (RFC 9562 B.2 vector in the tests), no namespace. Flow: key `dealhub:invoice:<number>` from Get Invoice Payload. Published to DEV, record = live v7; YAML regenerated and valid. Waiting: re-import + one e2e invoice.
- 2026-11-18: Third e2e payload (INV-000003, new account, sanitized → `fixtures/invoice-posted-dev-3.json`, tested): no `accountSyncData` on a new account; a recurring yearly charge billed monthly in arrears and a ONE_TIME charge with a one-year service period (mapped as a 12-month revenue period). Lines carry `listAmount`, `discountAmount`, `amount`, `listUnitPrice`, `sellUnitPrice`, `quantity`, `precisionQuantity` (all discounts 0, so `amount` after discount still unconfirmed). Open: line 2 `quantity` 1 vs `precisionQuantity` 10, unit 10000 vs amount 1,200,000. Sanitizer now also replaces contact `state`.
- 2026-11-18: Deployment model changed (maintainer): no marketplace; the customer's instance is already configured and gets new integration versions through the instance's version update. v4 (rillet v7, same five config vars) needs no reconfiguration.
- 2026-11-19: Invoice Posted loops over the invoice lines (DealHub: "we do it that way"): Loop Over Items (loop v6) → Validate Line → Line Valid (Else: Return Line Error, 400 `MAPPING_INCOMPLETE`) → Build Line; Build Invoice takes the loop's results and checks them against the lines (count, order). No saved state (Xero's flow-level `items` list is shared by concurrent runs). Same Rillet body for the three real fixtures. Design + plan: `docs/superpowers/{specs,plans}/2026-11-19-rillet-line-loop*`. Suite 253 (1 skipped), validate-yaml valid, fresh review: 2 Important fixed. To do: backup export, re-import, mocked runs 3, 4, 6 (6: "Return Line Error" must be the step that ended last).
- 2026-11-19: Line loop imported into DEV (backup export committed first, identical to v4). Mocked runs (tag 7, `npm run rillet:mocked`): 3 → loop results = 2 Build Line items in order, unwrapped (verified), INV-TEST-7 in Rillet as before (1304.25, tax 103.95); 4 → Return Existing Invoice, no duplicate; 6 → 400 `MAPPING_INCOMPLETE: line 1 … has no amount.`, "Return Line Error" is the last step (the loop step records no later end), nothing created. Open: the bad line through the real router (DealHub FAILURE); export after import, integration v5.
- 2026-12-01: PRD adversarial review (two reviewers). New Critical: two Invoice Posted runs for a new account can create
  two Rillet customers (async, no queue; `POST /customers` not idempotent), after which every Find Customer for that
  account fails ("several"). DealHub's Xero/NetSuite flows have the same race (no export uses FIFO or singleton) but
  the ERP refuses the duplicate (Xero unique contact names, from Xero's docs; NetSuite unique `externalId`).
  FIFO on Invoice Posted rejected: DealHub's router posts, sleeps 100 s, reads the execution once; runs measured 6.1 s
  (existing customer, INV-000005) to 11.5 s (new customer, 2026-11-18), so a queued burst beyond ~15 invoices would be
  read before running (router crash, no status) or mid-run (wrong status). FIFO can't apply to the synchronous
  Create Account Rillet (Prismatic: no concurrency control on sync flows). Fix chosen: an Idempotency-Key on customer
  creation, honoured by Rillet sequentially and concurrently (sandbox, 2026-12-01; 409 to the concurrent duplicate,
  which the client already retries when keyed). Other findings of the review: summary in the session, to triage.
- 2026-12-01: Compared with NetSuite Subskribe (the client's reference). Same router contract; ours better on
  find-before-create, idempotency keys, invoice dedup before the line loop, no shared instance state, no payload logging.
  NetSuite does two things we don't (tasks added): the ACCOUNT callback for an existing customer, and the erpInternalId
  lookup. NetSuite never updates a customer (no `updateRecord`/upsert; its `updateAccount` is a DealHub callback), so
  Account Sync (arc 0008) has no NetSuite precedent. TARGET: Q23 credit memos, Q24 callback message field, stale P0s fixed.
- 2026-12-02: Entity → subsidiary mapping built (design `docs/superpowers/specs/2026-12-02-rillet-subsidiary-mapping-design.md`):
  jsonForm config var with a code data source on the Rillet Connection (NetSuite's shape; QuickBooks precedent for an
  ERP-fed dropdown), Get Subsidiary in Invoice Posted, guard on subsidiary mismatch. Probes first: Rillet accepts the
  same external number in two subsidiaries, converts currency itself, has ELIMINATION subsidiaries. Not released yet.
- 2026-12-02: Subsidiary mapping released (integration v17) and verified: wizard table renders (Rillet's legal entities in the dropdown), INV-000008 recorded under the mapped US subsidiary. Cosmetic fix pending: the entity column's title.
- 2026-12-02: The Entity Subsidiary Mapping form moved into the rillet component (data source `subsidiaryMapping`, v20); integration v18 verified (INV-000009 created under the mapped subsidiary; INV-000008 re-sent and linked, guard passed).
- 2026-12-02: Invoice Posted per PRD released (integration v19): customer by ERP id first (verified, INV-000010), ACCOUNT callback when found by reference, zero total = success, negative = NEGATIVE_INVOICE_TOTAL, quantity ≥ 0 (Rillet spec), whole periods; Get Subsidiary simplified.
- 2026-12-02: Last PRD review fixes built (branch `feat/rillet-account-failures`): Create Account Rillet ignores Rillet errors on Find/Create Customer and sends a typed FAILURE ACCOUNT callback (a failed search never creates); Invoice Posted sends FAILURE ACCOUNT when the linked customer is gone; a failed account callback is logged at error level (new step Check Account Callback); Dealhub Callback no longer ignores errors; Get Invoice Payload and Get Account Input keep only the fields used. The entity column title was already fixed in rillet v20. Not released yet.
- 2026-12-02: Released: main merged, backup `35d0bd1` (DEV draft == v19 source), replace-import (re-export == rillet.yml, 6 test URLs unchanged), integration v20 published from `35d0bd1`. Next: instance update, DEV checks (mocked runs 1 and 5, the account failure test with an unknown reference type: needs approval).
- 2026-12-03: Subsidiaries form lists DealHub entities for the demo (design `docs/superpowers/specs/2026-12-03-rillet-entity-dropdown-design.md`): code data source again, hidden "DealHub API Key" as `contextValue`, `GET /entities` on the DEV tenant host; typed without the key. Not released yet.
- 2026-12-03: Entity dropdown released: main merged, backup `7d5756b` (== v20 source), replace-import (re-export == rillet.yml, 6 test URLs unchanged), integration v21 published from `7d5756b`. Next: instance update, key on the instance, Subsidiaries page check.
- 2026-12-03: v21 verified on the instance (maintainer screenshot): the DealHub Entity column is a dropdown of DHUS, DHUK and ENT-1 with the key set; the saved ENT-WNKGYB2 → US row still selected.
- 2026-12-03: Invoice Posted gets its customer from "Account Sync" (arc 0008, NetSuite's way); Get Customer Id removed, Create Account Rillet no longer called. Not released yet.
- 2026-12-07: Product mapping review (DealHub asked to replace the fixed "Rillet Product Id" with a catalog and a
  mapping like the other integrations). NetSuite/Xero match the event's product `sku` to an ERP item field. Rillet
  sandbox tests: product external references settable only by API (shown read-only in the UI, one per type, duplicates
  allowed, exact case-sensitive lookup); a product-only custom field is UI-editable and API-readable but copied onto
  every invoice line (hidden on the invoice). Maintainer proposed the custom field to DealHub; waiting. DealHub's public
  API (X-API-Key) is for Subskribe platform customers only: demo/dev use only.
- 2026-12-08: Client accepted the custom field. Design `docs/superpowers/specs/2026-12-08-rillet-product-mapping-design.md`
  (approved): line → plan → product `sku` → the product carrying it in Rillet field "DealHub SKU"; new SKUs added to the
  field by the integration, then PRODUCT_NOT_MAPPED until mapped. Out this round: "Not synced" charges, charge-level
  mapping, a catalog import flow, the cache. Component part built (plan `…-product-mapping-component.md`): rillet actions
  Find Products by Field Values and Add Field Values (DealHub `a38b54a`, `8d09187` on DEV-51920, not pushed). Next:
  maintainer pushes and publishes rillet v22; then the integration plan.
- 2026-12-08: rillet v22 published (record `a7cf396`). Integration part built (plan `…-product-mapping-integration.md`,
  `c99aee8`..): Invoice Posted checks every line first (Check Lines, replaces Validate Line), then Find Products, Add
  Field Values for new SKUs, Resolve Products (one PRODUCT_NOT_MAPPED listing every failing SKU); config var "Rillet SKU
  Field" (default `DealHub SKU`) replaces "Rillet Product Id"; mocked run 10 (new SKU). Released as v31 (2026-12-08):
  backup `af42801`, designer runs 6, 3, 10 passed, published from `c5d5544`; instance update pending.
- 2026-12-23: DealHub PR prepared. `DEV-51920` gets the integration as DealHub keeps the others: `integrations/rillet/rillet-export.yml`, a fresh read-only export of DEV "Rillet" v46 (== `rillet.yml` except the test configuration reference, which we followed: `6406bbe`; our backup refreshed: `78279f6`). DealHub commit `80f0aa8` (not pushed). PR description: `docs/outbox/2026-12-23-dev-51920-pr.md` (target `DealHub`, history kept). Release routine gains a last step: the published export goes to DealHub's repo (facts.md).
