# TODO

One list across all arcs: what's open, who it waits on, and where the details live. Details stay in the arcs
(`arc/`), this file only points. Tick an item when it's done and move it to **Done** with the date; prune Done now and then.

Tags: arc number · **@us** (we do it) · **@maintainer** (needs your decision or a UI action) · **@DealHub** (client).

## Next session (order agreed 2026-12-17)
1. @maintainer: send DealHub the outbox (questions `docs/outbox/2026-12-08-dealhub-questions.md`, the Campfire review, the security report: items under Now) plus the credit memo unapply question; the security report first.
2. @maintainer: the test invoice with a discount, tax and quantity > 1 (under Now); @us reads the event.
3. @us, one small release while DealHub answers: the payment date clamp (`min(noon, now)`) and custom fields option C (both under Now). Release routine, with approvals. (Account custom fields and rillet v33 minors parked 2026-12-18: see Later.)
4. @maintainer + @us: credit settlements in DealHub's payments list (DH-UK0000000004); instance checks (Account Sync (2) and (3), a failure end to end).
5. Housekeeping: re-export the DEV router, delete "DEV – Rillet Webhook Capture" (approval), the Rillet sandbox leftovers.

Account custom fields: off the table since 2026-12-18 (needs a Billy change on DealHub's side; arc 0010 log). v39's account part stays dormant.

## Now
- [ ] Invoice standard fields: v40 published 2026-12-18 (rillet v34). Update the instance to v40, map Purchase Order Number → PO Number (`metadata.po_number`) on Custom Fields, try Finish with an empty added row; then a DealHub invoice with a PO, posted → Rillet shows it. Deferred minors: arc 0010 log / plan ledger (warning prefix "Custom fields:", typed `generatedBy` first) · 0010 · @maintainer + @us
- [ ] 2026-12-15: Custom fields option C: Map Custom Fields logs a mapped DealHub name the event didn't carry as info, not a warning. A saved stale key can't be removed from the page (Data Source Reset Never keeps the saved value). Optional: try `meta.dataSourceReset: always` in the designer · 0010 · @us
- [ ] Custom fields minors: when DealHub lists no field, the page appends the "config vars seen" diagnostic, which is noise for a tenant with none. Ask DealHub whether a PO number should reach Rillet: their invoice's native `purchaseOrderNumber` → Rillet invoice metadata (`purchase_order_number` exists only on FULL invoices, not ours), not synced today, outside this arc · 0010 · @us
- [ ] Tell DealHub: unapplying a credit in DealHub sends no event (2026-12-11, CM-000005 on DH-UK0000000005), so Rillet keeps the credit and the balances differ. Ask: hide Unapply once synced, or send an event we can act on (their API already has `applicationType: UNAPPLY_CREDIT`). Ask for the Credit Memo PRD (our PRD defers to it). Also mention the ~100 s wait between applications of one memo · 0009 · @maintainer
- [ ] Credit memos: does DealHub's payments list (`getPaymentsByInvoiceInternalId`) include CREDIT settlements? Decides approach B and whether `sync-payment.cjs`'s balance is right on credited invoices. Test: the next Rillet payment on DH-UK0000000004 (credited 1.00 on 2026-12-09), or a browser look at that invoice's settlements · 0009 · @maintainer
- [ ] Payment date sent to DealHub: `sync-payment.cjs` sends `<date>T12:00:00Z`, in the future for a same-day Rillet payment synced before 12:00 UTC; Campfire clamps it to the past, citing a DealHub rule ("date must be in the past", unverified). Check: did a same-day sync before noon ever fail? Else clamp to `min(noon, now)` · 0007 · @us
- [ ] Send DealHub the Campfire review `docs/outbox/2026-12-08-campfire-review.md` (2 security, 9 behavior, 1 maintenance) · @maintainer
- [ ] Test invoice in the DealHub sandbox with a discount, tax and quantity > 1 (replaces the quantity/amount questions): settles whether line `amount` is after discount, how tax arrives, `quantity` vs `precisionQuantity` (we send `quantity`, NetSuite's default) · 0005 · @maintainer (create) + @us (read the event)
- [ ] Field mapping candidates (`integrations/rillet/field-mapping.md` § Candidates, 2026-12-18): `crmId` as a second external reference, DealHub's exchange rate, PO number and note to metadata, shipping address, address line 3 and `legalName`; client questions (VAT numbers, `resellerAccountId`, `INVOICE_VOID` memos). Pick what goes to the outbox and what to the release · 0005/0008/0009 · @maintainer
- [ ] Other ERPs review (2026-12-18, `docs/apps/dealhub-billy.md` "Other ERPs"): decide which behavior bugs to report (Xero credit memos, Sage due date, mapping pages offering paths the code can't resolve, Campfire line custom fields); ask DealHub what invoice/line `customAttributes` carry · 0009/0010 · @maintainer
- [ ] Decide: show Rillet's error text in DealHub's message (old outbox A3, TARGET Q27)? NetSuite passes its ERP's text; Rillet's `detail` can echo customer data · 0005 · @maintainer
- [ ] A Rillet customer edit still reaches Rillet Account Sync (unchanged since v22; instance now on v23) · 0008 · @maintainer
- [ ] Bank per subsidiary (v30+; instance now on v39): the next payment on ENT-1 or DHUK confirms the DealHub bank comes from the Subsidiaries rows (ENT-1 → `BANK-9FYFPGN`, DHUK → `BANK-1X6X9NM`) · 0007 · @maintainer
- [ ] v23 instance checks, remaining: (2) an executed order for a new account → customer created, DealHub account SUCCESS with the Rillet id (first real router callback on the new answer), then its invoice found by ERP id; (3) rename that account in DealHub, new invoice → Rillet name changes, Rillet Account Sync logs the echo. Check (1) done 2026-12-07 (INV-000011, DH-UK0000000003: "changed: nothing", created, callbacks SUCCESS) · 0008 · @maintainer
- [ ] Rillet sandbox leftovers from the product-mapping tests (2026-12-07): invoice `TEST-FIELDS-1796657938` (`2e5a232a-…`, Adobe, $10) kept for the UI check: delete it; Data Storage keeps tags `dealhub`=`Add On`, `external_id`=`test` (UI examples); field `__test` (values 1, 2) unused: delete when done · 0005 · @maintainer
- [ ] Re-export the DEV Subskribe Generic Router into `examples/dealhub-dev/` (sanitized): ours is from 2026-11-17 and lacks the `Order Executed` → Account Sync mapping and the async check · @us
- [ ] Send DealHub the questions `docs/outbox/2026-12-08-dealhub-questions.md` (9 questions, each with what we do meanwhile, plus PRD notes; replaces the 2026-12-02 list) · 0005/0007/0008 · @maintainer
- [ ] Report to DealHub (security): a Prismatic connection API key committed in `xero-webhooks-export.yml` (rotate), and the Xero verifier token logged by `verifySignature`; the Stripe "ACH Webhook" acting on unsigned events (fake payments possible), the Subskribe router's HMAC secret committed; plus the Xero delete-on-failure behavior (`docs/apps/dealhub-billy.md`, ERP payments) · @maintainer
- [ ] Delete the scratch integration "DEV – Rillet Webhook Capture" in DEV (FIFO confirmed on the deployed instance 2026-11-26; needs approval) · 0007 · @us
- [ ] Tell Vasyl the idempotency step's job moved into the `rillet` component (v7: UUID v8 of `dealhub:invoice:<number>`); ask to coordinate edits to "Rillet" · 0005 · @maintainer



## Waiting on DealHub
- [ ] "Bank account required" flag on payments (outbox Q4): if DealHub turns it off, the per-subsidiary DealHub Bank Account (v28, temporary) can go · 0007 · @DealHub

- [ ] Payments: sign of VOID_PAYMENT / UNAPPLY_CREDIT amounts, or an invoice balance (outbox Q3); the rest of the wished API (typed errors, idempotent `syncPayment`) dropped as nice-to-have · 0007 · @DealHub

## Not yet verified (Rillet MVP)
- [ ] Ask DealHub to revoke or rotate the DEV DealHub API key (never expires, full tenant access). The "DealHub API Key" config var is gone from v33 (no longer stored on the instance); our `.env` copy (`DEALHUB_API_TOKEN`) serves local probes only · 0005 · @maintainer
- [ ] v20 leftovers: designer run 5 (does the Dealhub Callback run show as failed? its step showed `{ error }`); the account-failure test now goes through Account Sync (v23): External Reference Type set to an unknown slug on the instance, an invoice for a new DealHub account → account FAILURE `VALIDATION_ERROR`, invoice FAILURE `CUSTOMER_NOT_FOUND_IN_ERP: invoice <n>: the account did not sync…`; restore, resync (needs approval) · 0005 · @maintainer
- [ ] A bad invoice line through the real router: DealHub shows FAILURE (designer run 6 ends at "Return Line Error"; the router reads the last-ended step) · 0005
- [ ] A failure end to end (e.g. wrong Product Id): what DealHub shows · 0005
- [ ] Dealhub Callback: real trigger payload (SUCCESS and FAILURE) to replace the invented test body · 0005
- [ ] Invoke Flow when the account flow fails: throws, or returns `{error}`? Spectral's `invokeFlow` is a plain `axios.post` (throws on non-2xx), so the account flow answers 200 `{ error }` since 2026-12-02; a thrown account flow (MAPPING_INCOMPLETE) still fails Invoice Posted at "Sync Account" (mocked run R6) · 0005
- [ ] Held for approval (202) path: needs a Rillet org with approvals on · 0005
- [ ] Same idempotency key after a rejected proposal; two copies of one event at once with approvals off · 0005

## Later
- [ ] Account custom fields, parked (2026-12-18): DealHub's CPQ account fields live as Billy account *attributes*, not exposed by the account API, `/schema` or the sync; support needs a Billy change and a CPQ endpoint for the field list (`docs/apps/dealhub-billy.md`). v39's Account section and Account Sync wiring stay dormant (map `{}`). Resume only if DealHub ships it: check the values arrive as `account.customFields` `{ name, value }` (what Map Account Custom Fields reads), then runbook `integrations/rillet/runbook-account-custom-fields.md` · 0010 · @DealHub
- [ ] Account custom fields deferred minors (parked with the feature) (final review 2026-12-15): `build-yaml.mjs` comment and TARGET entry say the write runs "after the answer is sent" (it runs before Return Account Response: one Rillet call, up to 30 s, on the synchronous answer); warnings logged twice (Map and Note, as invoices); an empty `{}` on `dataPayload.account.customFields` hides the envelope's; the absent-field info log repeats sent names per row; tests: a carried copy with a value and an empty field, `customFields` as an array · 0010 · @us
- [ ] rillet v33 deferred minors (parked with account custom fields) (final review 2026-12-15): a nested-object metadata value test for Update Customer Metadata; malformed DealHub roots (`{ Account: [] }`, `{ Account: {} }`) count as answered (plain message, no diagnostic); metadataMapping's kept-rows comment should mention "DealHub answered with none" too · 0010 · @us
- [ ] Payment Sync deferred minors (final review 2026-12-08): a corrupt Subsidiaries table should say MAPPING_INCOMPLETE (not CASH_ACCOUNT_NOT_MAPPED), and two rows of one subsidiary with different bank codes "ambiguous"; refuse an amount that rounds to 0; tests for the mapping as a JSON string, a 0-decimal currency, two-rows ambiguity; `rilletForm`'s unused `contextValue` input · 0007 · @us
- [ ] DealHub entity dropdown on the Subsidiaries page: back once DealHub offers proper API access to its entities (e.g. a `dealhub-billy` data source; the Billy connection is production-safe, the public X-API-Key API isn't). v34 types entities (maintainer, 2026-12-08: "I don't like losing the dropdown"). Note: a hidden `runCodeString` var can't feed the component form (Prismatic parses its JSON result: `[object Object],…`, spike 2026-12-08) · 0005 · @DealHub
- [ ] rillet v23 deferred minors (final review 2026-12-08): keep the key description on the dropdown key column; an emptied Key Description shouldn't fall back to DealHub text for other key titles; dedupe bank accounts by `account_code`; live test: assert no INACTIVE account. Integration plan must pass Extra Columns `[{ title: "DealHub Bank Account", … }]` so saved rows keep that column · 0007 · @us
- [ ] "Payment Sync" option `As DealHub` (follow the tenant's payment direction): bring it back once DealHub lets Prismatic read the direction (outbox Q9); until then the instance setting is None / Outbound / Inbound, set by hand · 0007 · @DealHub
- [ ] Ideas from DealHub's Campfire integration (review 2026-12-08), for the next Invoice Posted / Account Sync work: fail when a non-DealHub invoice already has the number in Rillet; search again after a create that failed (timeout but created) for invoices and customers; write our reference back on a customer found by ERP id without it; 400 messages naming the rejected fields (never values); separate 401 ("wrong key") from 403 ("role lacks access"); account/invoice/line custom-field mapping if a client asks · 0005/0008 · @us
- [ ] Pre-existing Rillet customers (TARGET Q6, old outbox A7): NetSuite matches by a configurable field; copy that (e.g. by name) in Account Sync · 0008 · @us
- [ ] **Security and load review** (once everything works; maintainer 2026-12-08). Baseline (2026-12-08): Xero and NetSuite flows are open (no key; the router sends no headers), check nothing on incoming events, have no queues and no 429 handling (NetSuite: 1 retry); Rillet already adds pre-write line checks, signed Rillet webhooks, idempotency keys, 4 retries with backoff, FIFO on payments. Candidates: (1) tenant check: routed flows refuse a body whose `customerExternalId` isn't the instance's customer (the trigger result carries `customer.externalId`: seen 2026-12-08 in a real Payment Sync run); (2) keep a run inside the router's 100 s read: request timeout / retry time budget (one hung call today: 30 s × 5 + backoff); (3) the product cache (2 of ~8 Rillet calls per invoice). DealHub-side: router flow keys (TARGET Q14), the router's single read at 100 s · 0005 · @us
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
- [ ] `rillet` Find Customer / Create Customer return the whole Rillet customer, but the flows read only `id` (personal data only where used, 2026-12-02): return less, or a slimmer action · 0005 · @us

## Done
- [x] 2026-12-14: Custom fields end to end on the instance (v37, custom_field_1 → PO Reference): INV-000017 with CF1 = "test" → Rillet invoice metadata PO Reference = "test" (maintainer screenshot; run steps Map Custom Fields → `metadata.po_reference`, Update Invoice Metadata `held: false`, no warnings). INV-000014–16 were posted with CF1 empty: nothing written, as designed · 0010
- [x] 2026-12-09: v34 published from `1bc5cf1` (rillet v25: Subsidiaries page as an accordion named by Rillet subsidiary, bank labels `name · code`; rillet v24 published on the way); test configuration checked by the maintainer; instance on v34, saved rows carried over; the var's logs button shows on the instance page too (Prismatic's, can't be removed) · 0005
- [x] 2026-12-09: Outbound end to end on the instance (v33, Payment Sync = Outbound, tenant switched by DealHub): DealHub PAY-2GEJ9QN2 ($1.00) on DH-UK0000000004 → Rillet payment `01a25ae3-…` (account 11112), answer carries the Rillet id; Rillet's webhook for it stopped at the Outbound gate (no echo). Second payment PAY-Q3TPPX7B ($3.33) → `01a25ae6-…`: DealHub shows ERP Sync Status Success with that id. Also closes the v32 "capture a real Payment Sync event" item and the DealHub wait for a payload and an outbound tenant · 0007
- [x] 2026-12-08: v33 published (Phase 2: Payment Sync DealHub → Rillet, one direction per instance, Subsidiaries form from rillet v23 with Rillet Bank Account, DealHub API Key removed); designer runs 11–13 passed (run 11: one $10 payment on INV-000012, idempotent re-send) · 0007
- [x] 2026-12-08: rillet v23 published to DEV (Subsidiary Mapping: key options, extra columns, Rillet Bank Account; from DealHub `8b1e8e2`) · 0007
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
