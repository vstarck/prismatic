# TODO

One list across all arcs: what's open, who it waits on, and where the details live. Details stay in the arcs
(`arc/`), this file only points. Tick an item when it's done and move it to **Done** with the date; prune Done now and then.

Tags: arc number · **@us** (we do it) · **@maintainer** (needs your decision or a UI action) · **@DealHub** (client).

## Now
- [ ] Find a real "Payment Sync" body: a non-invoice run in the deployed instance's first flow (unmatched events go there; that's Account Sync by API order since 2026-12-03, not Invoice Posted), or a DealHub sandbox payment (DealHub write: approval). Blocked in the UI (2026-11-27): the sandbox tenant has "Payments are managed in the ERP for this tenant" (payment button disabled) · 0007 · @maintainer
- [ ] A Rillet customer edit still reaches Rillet Account Sync (unchanged since v22; instance now on v23) · 0008 · @maintainer
- [ ] **Next: update the instance to v30** (Configuration page loses "DealHub Bank Account Id"; Subsidiaries rows already carry ENT-1 → `BANK-9FYFPGN`, DHUK → `BANK-1X6X9NM`); the next payment on either entity confirms it · 0007 · @maintainer
- [ ] v23 instance checks, remaining: (2) an executed order for a new account → customer created, DealHub account SUCCESS with the Rillet id (first real router callback on the new answer), then its invoice found by ERP id; (3) rename that account in DealHub, new invoice → Rillet name changes, Rillet Account Sync logs the echo. Check (1) done 2026-12-07 (INV-000011, DH-UK0000000003: "changed: nothing", created, callbacks SUCCESS) · 0008 · @maintainer
- [ ] Rillet sandbox leftovers from the product-mapping tests (2026-12-07): invoice `TEST-FIELDS-1796657938` (`2e5a232a-…`, Adobe, $10) kept for the UI check: delete it; Data Storage keeps tags `dealhub`=`Add On`, `external_id`=`test` (UI examples); field `__test` (values 1, 2) unused: delete when done · 0005 · @maintainer
- [ ] Re-export the DEV Subskribe Generic Router into `examples/dealhub-dev/` (sanitized): ours is from 2026-11-17 and lacks the `Order Executed` → Account Sync mapping and the async check · @us
- [ ] Send DealHub the consolidated questions `docs/outbox/2026-12-02-dealhub-questions.md` (A decisions, B endpoints and API, C router and sync status, D PRD corrections); replaces the earlier ask-DealHub items (R1–R8, account sync, router, credit memos) · 0005/0007/0008 · @maintainer
- [ ] Report to DealHub (security): a Prismatic connection API key committed in `xero-webhooks-export.yml` (rotate), and the Xero verifier token logged by `verifySignature`; the Stripe "ACH Webhook" acting on unsigned events (fake payments possible), the Subskribe router's HMAC secret committed; plus the Xero delete-on-failure behavior (`docs/apps/dealhub-billy.md`, ERP payments) · @maintainer
- [ ] Delete the scratch integration "DEV – Rillet Webhook Capture" in DEV (FIFO confirmed on the deployed instance 2026-11-26; needs approval) · 0007 · @us
- [ ] Tell Vasyl the idempotency step's job moved into the `rillet` component (v7: UUID v8 of `dealhub:invoice:<number>`); ask to coordinate edits to "Rillet" · 0005 · @maintainer



## Waiting on DealHub
- [ ] "Bank account required" flag on payments: if DealHub turns it off, the per-subsidiary DealHub Bank Account (v28, temporary) can go · 0007 · @DealHub
- [ ] Payments: `syncPayment` answers 400 `Payment bank account id cannot be blank.` (2026-11-24 12:03:24, INV-000001, Rillet payment `01a20daf-…`). Ask: PRD Story 12 says "with the fields the admin mapped" but lists none; is `payment_bank_account_id` a tenant default on DealHub's side (as for Xero, which doesn't send it) or a wizard mapping (constant, or by Rillet cash account), and what value does it expect? Trial with the Rillet bank account id (`01a10f22-b6cb-…`, Brex Credit Card US) → 409 "Payment bank account with id … was not found or unique": which field does DealHub match (its own id, or an ERP/external id on its bank accounts), and how does a tenant link a DealHub bank account to a Rillet one? 2026-11-25: it's a DealHub flag; DealHub decides whether payments need a bank account (then the client and we agree on the id mapping); flag reportedly off on the DealHub sandbox. A test with a DealHub-provided id (`BANK-9FYFPGN`) worked: the field takes DealHub's own id. 2026-11-30: the instance still sends a placeholder (config var `DealHub Bank Account Id`, one bank account for every payment); DealHub has a List Bank Accounts endpoint on its roadmap (the maintainer asked for it as a `dealhub-billy` action), which would let us map the Rillet `account_code` to the DealHub bank account (External ID) per payment. TARGET Q22 · 0007 · @DealHub
- [ ] An invoice with tax, a discount and quantity > 1 (or the field meanings: is line `amount` after discount?) · 0005 · @DealHub
- [ ] Line quantities: `quantity` vs `precisionQuantity` (INV-000003 line 2: 1 vs 10), and how 10000 unit price gives 1,200,000; which quantity should Rillet get? INV-000001 too: payload `quantity` 1, `precisionQuantity` 10, unit price 100; DealHub's UI shows 10 × $100, Rillet has quantity 1 at $1,000 (totals match; 2026-11-25). · 0005 · @DealHub
- [ ] Payments: a real "Payment Sync" payload sample (R5) · 0007 · @DealHub

- [ ] Payments, wished DealHub API (2026-11-30): an invoice balance endpoint (or the new balance in `syncPayment`'s answer), typed `syncPayment` errors (`AMOUNT_MISMATCH` instead of 400 `amount exceeds remaining balance`), `status` and balance in `getPaymentsByInvoiceInternalId`, the payment direction, a way to raise `PAYMENT_REMOVED_IN_ERP` in DealHub, a "Payment Void" event (Story 11), and List Bank Accounts (on DealHub's roadmap, 2026-11-30; asked as a `dealhub-billy` action) · 0007 · @DealHub

## Not yet verified (Rillet MVP)
- [ ] After the demo: empty "DealHub API Key" on the DEV instance, and ask DealHub to revoke or rotate the key (never expires, full tenant access?), or for a read-only one. Until then org users who open the instance wizard can read it · 0005 · @maintainer
- [ ] v20 leftovers: designer run 5 (does the Dealhub Callback run show as failed? its step showed `{ error }`); the account-failure test now goes through Account Sync (v23): External Reference Type set to an unknown slug on the instance, an invoice for a new DealHub account → account FAILURE `VALIDATION_ERROR`, invoice FAILURE `CUSTOMER_NOT_FOUND_IN_ERP: invoice <n>: the account did not sync…`; restore, resync (needs approval) · 0005 · @maintainer
- [ ] A bad invoice line through the real router: DealHub shows FAILURE (designer run 6 ends at "Return Line Error"; the router reads the last-ended step) · 0005
- [ ] A failure end to end (e.g. wrong Product Id): what DealHub shows · 0005
- [ ] Dealhub Callback: real trigger payload (SUCCESS and FAILURE) to replace the invented test body · 0005
- [ ] Invoke Flow when the account flow fails: throws, or returns `{error}`? Spectral's `invokeFlow` is a plain `axios.post` (throws on non-2xx), so the account flow answers 200 `{ error }` since 2026-12-02; a thrown account flow (MAPPING_INCOMPLETE) still fails Invoice Posted at "Sync Account" (mocked run R6) · 0005
- [ ] Held for approval (202) path: needs a Rillet org with approvals on · 0005
- [ ] Same idempotency key after a rejected proposal; two copies of one event at once with approvals off · 0005

## Later
- [ ] **Security and load review** (once everything works; maintainer 2026-12-08). Baseline (2026-12-08): Xero and NetSuite flows are open (no key; the router sends no headers), check nothing on incoming events, have no queues and no 429 handling (NetSuite: 1 retry); Rillet already adds pre-write line checks, signed Rillet webhooks, idempotency keys, 4 retries with backoff, FIFO on payments. Candidates: (1) tenant check: routed flows refuse a body whose `customerExternalId` isn't the instance's customer (verify a code step can read it); (2) keep a run inside the router's 100 s read: request timeout / retry time budget (one hung call today: 30 s × 5 + backoff); (3) the product cache (2 of ~8 Rillet calls per invoice). DealHub-side: router flow keys (TARGET Q14), the router's single read at 100 s · 0005 · @us
- [ ] Product mapping deferred minors (final review 2026-12-08): charge name lookup by `chargeId` with `Object.hasOwn` (check-lines.cjs, build-line.cjs); Check Lines derives the SKU once; several inactive-only products all named · 0005 · @us
- [ ] rillet v22 deferred minors (final review 2026-12-08): test the "answer does not list the added value" branch; throw when the field is gone on Add's re-read; `present` in input order; a blank Field Name test · 0005 · @us
- [ ] Subsidiaries form calls Rillet `/subsidiaries` directly from `steps/subsidiary-form.cjs`: move the Rillet part back into a `rillet` component data source (rule 2026-12-07: every Rillet interaction through the component); the DealHub entities part stays in the integration until a `dealhub-billy` data source · 0005 · @us
- [ ] Inbound payments catch-up, phase 2: schedule "Rillet Payments Sync" (v29, on demand) with a Schedule config var (PRD Story 12's polling interval; Never = off); schedule-trigger YAML keys need a designer round-trip first. Deferred minors of phase 1: strict ISO check for since, RilletApiError on the page cap, since+invoiceIds precedence · 0007 · @us
- [ ] When DealHub removes the `Order Executed` → Account Sync remap (temporary, Slack 2026-12-03) and adds a sales-order flow: add a skip flow with that event's name (Rillet has no sales orders), or it lands in our first flow · 0008 · @us
- [ ] Entity dropdown / mapping source (TARGET Q11): `GET /entities` works on the tenant host with a per-tenant `X-API-Key` (2026-12-03, `docs/apps/dealhub-billy.md`), and each entity has an `erpId` field an admin fills in DealHub's UI (the maintainer entered the Rillet subsidiary ids on 2026-12-02), so a DealHub-side mapping already exists. Decide: keep our wizard mapping, fill the dropdown from `/entities` (needs the key per instance), or read the subsidiary from DealHub's `erpId` (in the invoice event as `entity.erpId`, seen 2026-12-08 on DH-UK0000000005). Ask DealHub: is entity `erpId` meant to hold the ERP subsidiary (as NetSuite's?), should it drive the subsidiary, can the event carry it, `/entities` under `/prismatic/` with the Billy connection. Then delete the "Entities Probe" flow in DEV – Rillet · 0005 · @maintainer
- [ ] `Payment Sync` lever left off: make it visible beyond the logs (Rillet → DealHub has no DealHub-side trace) · 0007 · @us
- [ ] Use `accountSyncData.erpInternalId` to skip Find Customer · 0005
- [ ] Delete the old "DEV Rillet" integration (`SW5…YTNhMjc5`) in DEV · 0005 · @maintainer
- [ ] Report Error steps (rillet-dev) still use step-id constants · 0005
- [ ] DealHub entities in the wizard belong in a `dealhub-billy` data source (maintainer, 2026-12-03: "Rillet should only know about Rillet"); the integration's demo form (DealHub API Key, design 2026-12-03) is the stopgap · 0005 · @maintainer
- [ ] `rillet` Find Customer / Create Customer return the whole Rillet customer, but the flows read only `id` (personal data only where used, 2026-12-02): return less, or a slimmer action · 0005 · @us

## Done
- [x] 2026-12-08: Product mapping verified end to end on the instance (v31): INV-000012 → Add On; DH-UK0000000004 → Add On + Enterprise Package (UK subsidiary) · 0005
- [x] 2026-12-08: v31 published from `c5d5544` (product mapping by the "DealHub SKU" custom field; backup `af42801`; designer runs 6, 3, 10 passed) · 0005
- [x] 2026-12-08: rillet v22 published to DEV (Find Products by Field Values, Add Field Values; from DealHub `8d09187`); live write test passed · 0005
- [x] 2026-12-08: Product mapping: client accepted the "DealHub SKU" custom field; design approved, component part built (arc 0005) · 0005
- [x] 2026-12-07: v30 published from `68ea781`: config var "DealHub Bank Account Id" removed; payments use the Subsidiaries rows' DealHub Bank Account only (none when empty). Instance: maintainer updates; rows already filled (ENT-1 → `BANK-9FYFPGN`, DHUK → `BANK-1X6X9NM`) · 0007
- [x] 2026-12-07: v29 published from `aa82886` (flow Rillet Payments Sync, on-demand catch-up; rillet component v21 with List Payments Updated Since); designer tests passed ({ invoiceIds }, {} → 6 invoices). Phase 2 (schedule) open under Later · 0007
- [x] 2026-12-07: v28 published from `14881da` (DealHub bank account per subsidiary, temporary until DealHub's flag is off); designer test synced DH-UK0000000003's 4 payments with `BANK-1X6X9NM`. Instance: maintainer updates to v28 and fills the Subsidiaries bank column (ENT-1 → `BANK-9FYFPGN`, DHUK → `BANK-1X6X9NM`) · 0007
- [x] 2026-12-07: v27 published from `8342eef` (Update Invoice Payments skips invoices DealHub doesn't know, HTTP 400 with DealHub's reason; removes the maintainer's debug logs of v24–v26); designer test on INV-TEST-1 passed; on the instance, verified on INV-TEST-1 · 0007
- [x] 2026-12-03: v23 published and on the instance (Account Sync DealHub → Rillet, NetSuite's way; Invoice Posted calls it); pushed to GitHub · 0008
- [x] 2026-12-03: MVP-era items pruned (line-loop export/v5): superseded by v6–v23 · 0005
- [x] 2026-12-03: v22 on the instance; an executed order ("UK Based Company 2") → placeholder Account Sync skipped it, the router logged "ignore callback" and sent DealHub nothing; its invoice `DH-UK0000000002` (2 lines, USD) created in Rillet with the customer, callback SUCCESS · 0008
- [x] 2026-12-03: v21 on the instance; Subsidiaries page lists the 3 DealHub entities with DealHub API Key set (a string config var reaches the form as `contextValue`); saved `ENT-WNKGYB2` row still selected (maintainer screenshot) · 0005
- [x] 2026-12-03: Old plan workspaces deleted (`.superpowers/sdd/` rillet-mvp, list-invoice-payments, payments-webhook) and the merged branch `feat/rillet-list-invoice-payments`; `feat/rillet-mvp` was already merged and gone · 0005
- [x] 2026-12-01: Create Customer Idempotency Key: rillet v17 and integration v14 published (sandbox: honoured sequentially and concurrently; another body → 409; failed creates not stored) · 0005
- [x] 2026-12-01: Readability cleanup released: integration v13 (verified end to end on INV-000005), `rillet` v16 · 0005/0007
- [x] 2026-12-01: `rillet` v15 (Create Invoice Payment Idempotency Key) published to DEV, live write test passed, test payments deleted · 0007
- 2026-11-30: Two $5 overpayment-test payments deleted in Rillet (INV-000001: 8 payments, $992.50 due; DealHub $0.50, the $992 gap expected) · 0007
- 2026-11-30: v12 (per-payment DealHub balance) imported, published, on the DEV instance; INV-000001 re-test passed · 0007
- 2026-11-27: Instance on v11; dropdown shows the labels with directions (maintainer screenshot) · 0007
- 2026-11-27: Payment Sync labels with directions: backup `df5f956` (the DEV draft had rillet component v14 from a designer upgrade, kept: build pinned to v14, `852655a`), replace-import, v11 published · 0007
- 2026-11-27: Instance updated to v10; `Outbound only` trial: Update Invoice Payments stopped at Return Switched Off (Get Input → Inbound On Else), no Rillet or DealHub call · 0007
- 2026-11-27: Payment Sync lever imported into DEV "Rillet" (backup `896ef65`) and published as v10 from `ff37884` · 0007
- 2026-11-27: Rillet webhook re-enabled after the test; no held delivery seen (no new execution) · 0007
- 2026-11-27: `rillet` v14 published to DEV with Create Invoice Payment, live-tested (sandbox payment `01a21e36-…` on INV-TEST-1) · 0007
- 2026-11-26: Phase 1 merged to main locally (fast-forward to `b7229f5`, suite 321 pass / 1 skipped); DealHub `DEV-51920` push left to the maintainer · 0007
- 2026-11-26: Phase 1 end to end in DEV (deployed instance v9): Rillet payment → signed webhook → Update Invoice Payments → DealHub, FIFO confirmed by a parallel replay, no duplicates; old sandbox webhook deleted · 0007
- 2026-11-26: DEV "Rillet" designer edit superseded by the v7–v9 imports (backups `fc434ac`, `f9d7ad5`, `f58886c`) · 0007
- 2026-11-24: Rillet component Biome format drift fixed (16 files, line width 100; DealHub commit `ffecbbf`) · 0005
- 2026-11-24: `getPaymentsByInvoiceInternalId` 501 solved: the Billy connection's Test Runner credentials had the wrong `baseUrl`/`tenantId` (corrected) and the feature was off for the tenant (enabled by the client); signed call answers 200 `[]` for INV-000001 · 0007
- 2026-11-23: Spike: real Rillet webhook deliveries captured (signature recipe, headers, payment add and delete) · 0007
- 2026-11-23: `rillet` v10 (List Invoice Payments without `found`) pushed and published to DEV · 0007
- 2026-11-20: `rillet` v9 (List Invoice Payments) pushed and published to DEV · 0007
- 2026-11-20: `rillet` v8 (Get Invoice) pushed and published to DEV · 0007
- 2026-11-19: Client decided: webhooks (not polling) for Rillet → DealHub payments · 0007
- 2026-11-19: Invoice Posted loops over the lines (Validate Line, Build Line); imported into DEV, mocked runs 3, 4, 6 pass · 0005
- 2026-11-19: Spike: payments work on `REVENUE_RECOGNITION_ONLY` invoices (status and `amount_due` move) · 0007
- 2026-11-19: Arc 0007 goal, scope and exit criteria approved · 0007
- 2026-11-18: Idempotency key without a magic namespace: UUID v8 of `dealhub:invoice:<number>`, `rillet` v7 published · 0005
- 2026-11-18: Rillet MVP end-to-end test passed in DEV (invoice + customer in Rillet, both synced in DealHub) · 0005
- 2026-11-18: Supervisor review applied; `rillet` v6 published; real payloads sanitized into test fixtures · 0005
