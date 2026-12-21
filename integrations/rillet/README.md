# Rillet (DealHub ⇄ Rillet)

The DealHub Subskribe → Rillet integration. Arc 0005. What and why: `TARGET.md`, MVP spec
`docs/superpowers/specs/2026-11-17-rillet-mvp-design.md`, reference types ADR 0009.

| | |
|---|---|
| Name / category | "Rillet" / "Accounting & Finance" |
| Org / stack | "DealHub - EU - Dev", `https://app.eu-west-2.prismatic.io` |
| Component | `rillet` v21 (private, `external/prismatic/components/rillet`) |
| Endpoint configuration | **Instance and Flow Specific** (`flow_specific`): the router looks up each flow's own URL |
| Flow security | **Secured by Customer (optional)** on every flow, as in Xero: the router posts with no `Api-Key` header and ignores errors, so a secured flow would fail silently (TARGET Q14) |
| Integration ID | `SW50ZWdyYXRpb246NjA0MDQ5YTItMTMzYS00ZmU1LThiYjEtOWVmNDQ4YWUwNzA3` (imported from `rillet.yml`, 2026-11-17) |
| Published / instance | v28 published 2026-12-07 from `14881da` (DealHub bank account per subsidiary, temporary); v27 published 2026-12-07 from `8342eef` (skips invoices DealHub doesn't know); v24–v26 the maintainer's debug versions (2026-12-07); v23 published 2026-12-03 from `e4181b2` (version id `SW50ZWdyYXRpb246NDE2N2RlY2MtMjYzYy00ZGI1LTljNDctMDQyNjdhYjk4NDUz`, Account Sync DealHub → Rillet, NetSuite's way; Invoice Posted calls it); v22 published 2026-12-03 from `7771d65` (version id `SW50ZWdyYXRpb246NTEzYmY2NWYtMGUzNC00MWZlLWEyMzEtYzJhNmMwOGM5YmQy`, "Account Sync" renamed "Rillet Account Sync" in place + placeholder "Account Sync" for `Order Executed`); v21 published 2026-12-03 from `7d5756b` (version id `SW50ZWdyYXRpb246MmI4YzQ0MTUtOTA5Yy00ZDk4LTliYzQtNWEzZTJkNjIyNjY2`, Subsidiaries form from code with the demo DealHub API Key); v20 published 2026-12-02 from `35d0bd1` (version id `SW50ZWdyYXRpb246NDQ2ZjA4Y2ItOTM2OC00Y2Q1LTk0MTQtMDI5ZGI4Y2ZkY2Ez`, account failures on the DealHub account, visible callback failures, less personal data; Create Account Rillet's early return answers 200 `{ error }`); v19 published 2026-12-02 from `cf943ea` (version id `SW50ZWdyYXRpb246Y2I3NDI3YzgtNDQxZS00YzlmLThiZWQtOGJiZjE0YWRkNzIy`, Invoice Posted per PRD: ERP-id lookup, ACCOUNT callback, totals, line checks); v18 published 2026-12-02 from `9c87e2c` (version id `SW50ZWdyYXRpb246NjE1MTdiY2MtY2NhMS00MmI2LTk4OWUtYjMyNzViMWNjZmJm`, Entity Subsidiary Mapping form from the rillet component's data source, rillet v20); v17 published 2026-12-02 from `be53a2c` (version id `SW50ZWdyYXRpb246MjE4Y2E4ZTAtNzg3Yy00NDkwLTk3MTQtNmM0MjIyOWMxNWJj`, entity → subsidiary mapping; the instance needs Entity Subsidiary Mapping filled); v16 published 2026-12-01 from `3b6030b` (version id `SW50ZWdyYXRpb246NTI0NDczM2QtMTFlMC00OTNiLWEzZDgtOWFmZTRjN2YzOWU0`, Dealhub Callback sends erpSyncMessage); v15 published 2026-12-01 from `94f7d00` (version id `SW50ZWdyYXRpb246ODJlODAyOTMtMDhlZS00ZGNlLWFhYzEtNTNiMmM1YTdiZGY3`, Account Sync scaffolding, rillet v18); v14 published 2026-12-01 from `03f21f8` (version id `SW50ZWdyYXRpb246Nzc4MDE2MmUtODJhMS00NDVlLWJkY2EtYTk2ZWFkYWEwMzhm`, Create Customer sends an Idempotency Key per DealHub account, rillet v17); v13 published 2026-12-01 from `3bf5cff` (version id `SW50ZWdyYXRpb246ZjMwYzkyMDItYTU1YS00YmVkLWE1OTAtNDNjNDc2MWU4YWVm`, readability cleanup of the code steps, no behaviour change); v12 published 2026-11-30 from `5502559` (version id `SW50ZWdyYXRpb246ZTc3MDFmZDgtYzdhMS00OWFjLTlmMzctOWU5NGQzMjI0MjBi`, Sync Payment reads DealHub's balance before each payment); v11 published 2026-11-27 from `852655a` (version id `SW50ZWdyYXRpb246MDcxODEyOWMtNDZmYi00YjQxLTllMDYtY2Q5NDZiM2RhYjEz`, Payment Sync labels with directions, rillet component v14); v10 published 2026-11-27 from `ff37884` (version id `SW50ZWdyYXRpb246MmEwZDJjN2MtMWZhMC00ZmViLWExMDEtMmFjNmE3ZWYyNjY5`, Payment Sync lever); v9 published 2026-11-26 from `bb309ce` (version id `SW50ZWdyYXRpb246ZTgxYmMzZTAtZTI1NC00Y2NhLThkYjMtZDA3NjA3ZmMzODU5`, DealHub-side `invoice_balance`); v8 from `9c602f7` (Webhook Token field); v7 from `d6a94da` lacked that field. DEV instance "Rillet" on customer `rilletdemo_q2r` (external id 1526); its Rillet Webhook URL (2026-11-26, v8) is `RILLET_INSTANCE_WEBHOOK_URL` in `.env` (a trigger URL counts as a credential: not in git; compare it at the next version update) |
| Status | MVP (happy paths, fixed mapping). **End-to-end test passed (2026-11-18)**: deployed, configured with the wizard, an invoice posted in Subskribe reached the instance, Invoice Posted created the customer (through Create Account Rillet) and the invoice in Rillet, and Subskribe shows a successful Invoice Sync Job. Mocked runs 1–5 passed before the review (2026-11-17). **Line loop (2026-11-19)**: imported into DEV, mocked runs 3, 4 and 6 pass (loop results verified; a bad line stops at "Return Line Error", the last step). Importable YAML: `rillet.yml`. Export: `rillet-export.yml` (right after the import: parses identical to `rillet.yml`, only line folding differs). **Payments (arc 0007 Phase 1, 2026-11-23)**: flows "Rillet Webhook" and "Update Invoice Payments" built and tested locally, not imported yet; the trigger's and FIFO's YAML keys await the designer round-trip (plan `docs/superpowers/plans/2026-11-23-rillet-payments-webhook.md`, Tasks 9–10) |

**Import:** `rillet.yml` is generated from this page and `steps/` by `node integrations/rillet/build-yaml.mjs --write`
(never edit it by hand; `npm test` fails when it is stale). `prism integrations validate-yaml` passes on it (DEV,
2026-11-17). Import it in the UI (YAML importer, as a **new** integration) or with `prism integrations import --path`.
It pins `rillet` v21, `dealhub-billy` v5, the latest public components (code 11, webhook-triggers 9, cross-flow 4, branch 7, stop-execution 5) and the org's scoped Billy connection (id copied from the Xero export), so it
imports into DealHub DEV only.

**Build sheet:** the tables below are what `rillet.yml` contains, and the manual fallback. Code steps: the file from `steps/`
as written, comments included (since 2026-11-23: DealHub's developers will maintain these blocks, so a comment is there
only when it gives needed context; headers of at most 3 lines, checked by `yaml.test.mjs`). Step **names** must be exactly as
written: they set the step ids the code reads (`Get Account Input` → `getAccountInput`).

## Config vars (page "Configuration")

| Var | Type | Visibility | Default | Notes |
|---|---|---|---|---|
| Rillet Connection | connection, `rillet` → "Rillet API Key" (`rilletApiKey`) | customer | — | environment + API key; Webhook Token (optional, rillet v11): the token of this instance's Rillet webhook, needed by "Rillet Webhook" |
| External Reference Type | string | org | `dealhub` | customers only; must exist in the customer's Rillet org |
| Entity Subsidiary Mapping | jsonForm (page "Subsidiaries") | customer | — (no default, PRD) | rows DealHub entity → Rillet subsidiary → DealHub Bank Account → Rillet Bank Account. Form: the rillet component's data source `subsidiaryMapping` (v23, design 2026-12-08): Rillet Subsidiary (a dropdown of `LEGAL_ENTITY` subsidiaries) and **Rillet Bank Account** (a dropdown of active bank accounts, `name · subsidiary · currency · code`, saved as the `account_code`: Payment Sync's cash account) from Rillet; **DealHub Entity typed** (entity id `ENT-…` or display id `ENT-1`; the demo dropdown and its DealHub API Key were removed 2026-12-08: no production API access); **DealHub Bank Account** (`BANK-…`, optional, passed as an Extra Column: inbound Sync Payment's bank account, temporary, TARGET Q22). Saved rows keep their keys. Each row also has an optional multi-line **Notes** box (rillet v35, design 2026-12-18): the admin's own text, never read by a step |
| Invoice Custom Field Map | jsonForm (page "Custom Fields") | customer | — (optional) | one fixed row per DealHub invoice custom field → a Rillet invoice metadata field (design 2026-12-11, layout B 2026-12-14). Form: rillet v35 `metadataMapping` (inputs hidden: Rows `custom`, Rillet Connection, `INVOICE`/`INVOICE`, DealHub Connection `Dealhub Billy Connection`, DealHub Billy Connection = cv `Dealhub Billy Connection` (v28), Key Column `DealHub Custom Field`, Saved Rows Config Var `Invoice Custom Field Map`): a row per DealHub field (name | Rillet dropdown or None), saved `{ <DealHub name>: <Rillet key> }`; empty = not synced. Values are sent at Post only |
| Invoice Standard Field Map | jsonForm (page "Custom Fields", after Invoice Custom Field Map) | customer | — (optional) | rows the admin adds: a DealHub invoice **standard** field (dropdown, from DealHub's schema: top-level text and number fields, not `generatedBy`, which Map Custom Fields also refuses if typed) → a Rillet invoice metadata field, plus optional Notes (never synced) (design 2026-12-18). The same form with Rows `standard`, Key Column `DealHub Field`, Saved Rows Config Var `Invoice Standard Field Map`; an accordion headed by the DealHub field; saved `[{ "DealHub Field", "Rillet Field", "Notes"? }]`. Values from the event's `dataPayload.invoice` at Post |
| Account Custom Field Map | jsonForm (on no page since 2026-12-21: DealHub's account fields are CPQ attributes Billy doesn't expose) | customer | — (optional) | one fixed row per DealHub **account** custom field → a Rillet **customer** metadata field (design 2026-12-15). The same form as Invoice Custom Field Map with `CUSTOMER`/`ACCOUNT` and Saved Rows Config Var `Account Custom Field Map`; saved `{ <DealHub name>: <Rillet key> }`. Written by Account Sync; a value DealHub shows empty is cleared in Rillet, only from account events |
| Rillet SKU Field | string | customer | `DealHub SKU` | product mapping (design 2026-12-08, replaces "Rillet Product Id"): the name of the Rillet product custom field holding the DealHub SKU. Create it in Rillet, visible on Product; each product gets its SKU from the dropdown. New SKUs from invoices are added as values (then the invoice fails `PRODUCT_NOT_MAPPED` until mapped) |
| Payment Sync | picklist (`None`, `Outbound (DealHub -> Rillet)`, `Inbound (Rillet -> DealHub)`) | org | `None` | the instance's **one payment direction** (design 2026-12-08; a tenant runs one direction, DealHub). None: no payment syncs until someone sets it **on purpose**. Inbound: Rillet Webhook → Update Invoice Payments and Rillet Payments Sync run; Payment Sync refuses (`PAYMENT_SYNC_OFF`). Outbound: Payment Sync runs; the inbound flows log and stop. An unknown value (e.g. `As DealHub` from v32 or earlier) fails, naming the three. "As DealHub" returns once DealHub exposes the tenant's direction |
| Dealhub Billy Connection | connection, `dealhub-billy` | hidden, scoped, on no page | — | select the existing scoped var, as in Xero |

## Flow "Create Account Rillet"

**Not called since v23**: Invoice Posted asks "Account Sync" instead (NetSuite keeps its old account flow too). Kept for
any direct caller. Webhook trigger, **Response type: Synchronous**.

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Create Account Rillet Trigger | webhook-triggers → Universal Webhook | defaults |
| 2 | Get Account Input | code | `steps/get-account-input.cjs` (of the contacts, only the billing email and address) |
| 3 | Find Customer | rillet → Find Customer by External Reference | `connection` = cv Rillet Connection · `externalReferenceType` = cv External Reference Type · `externalReferenceId` = ref `getAccountInput.results.accountId`. **Step error handling: ignore** (reported on the account by step 5) |
| 4 | Find Failed | branch → If Condition is Met | branch "Yes": `exists(ref findCustomer.results.error)`, no steps (a failed search never creates); else → 4.Else.1 |
| 4.Else.1 | Customer Exists | branch → If Condition is Met | branch "Yes": `isTrue(ref findCustomer.results.found)`; else branch "Else" |
| 4.Else.1.Else.1 | Build Customer | code | `steps/build-customer.cjs` |
| 4.Else.1.Else.2 | Create Customer | rillet → Create Customer | `connection` = cv Rillet Connection · `customer` = ref `buildCustomer.results` · `idempotencyKey` = ref `getAccountInput.results.idempotencyKey` (`dealhub:account:<accountId>`; rillet v17): two Invoice Posted runs for a new account at once get one customer (Rillet answers the second 409; the client's retry gets the first customer when the bodies match, otherwise that run fails and a resync links it). **Step error handling: ignore** |
| 5 | Build Account Response | code | `steps/build-account-response.cjs`: the customer found or created → SUCCESS callback; a Rillet error (PRD Story 2) → `found: false` and a FAILURE callback with the typed reason from the HTTP status (`AUTH_FAILED` 401/403, `VALIDATION_ERROR` other 4xx, `CUSTOMER_CREATE_FAILED` … "did not answer" 429/5xx/no answer, else the error text) |
| 6 | Send Account Callback | dealhub-billy → Dealhub Callback | `connectionInput` = cv Dealhub Billy Connection · `customerExternalId` = ref `getAccountInput.results.customerExternalId` · `entity` = `ACCOUNT` · `entityId` = ref `getAccountInput.results.accountId` · `entityData` = ref `buildAccountResponse.results.callback` · `debugInput` = `false`. **Step error handling: ignore** (a DealHub failure must not fail the account) |
| 7 | Check Account Callback | code | `steps/check-account-callback.cjs`: a failed callback is logged at error level (for a "Log Level" alert monitor), no payload |
| 8 | Has Customer | branch → If Condition is Met | branch "Yes": `isTrue(ref buildAccountResponse.results.found)`; else branch "Else" |
| 8.Else.1 | Return Customer Error | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `buildAccountResponse.results.response` (`{ error }`): early return. 200, not 404: Invoke Flow (Spectral's `invokeFlow`, a plain `axios.post`) throws on a non-2xx answer, so Invoice Posted would lose the reason; callers read `error` from the body, as the router does |
| 9 | Return Account Response | stop-execution → Stop Execution | `statusCode` `200` · `contentType` `application/json` · `jsonBody` = ref `buildAccountResponse.results.response` |

## Flow "Invoice Posted"

Webhook trigger, asynchronous (the router reads the last step's result itself). Name must stay "Invoice Posted" (= `EventType`).
Early returns (review 2026-11-18): a Stop Execution per case; the router reads `error` in the last step's body as FAILURE
and ignores the status code. No stop step name may contain "account" (the router would label the event an account).

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Invoice Posted Trigger | webhook-triggers → Universal Webhook | defaults |
| 2 | Get Invoice Payload | code | `steps/get-invoice-payload.cjs` (also the invoice's `entity`: `{ entityId, displayId, name }`); keeps only the invoice fields later steps read, and for the account flow the account's id and name and the billing email and address |
| 2a | Map Custom Fields | code | `steps/map-custom-fields.cjs`: Invoice Custom Field Map (the page's object; v36's rows still parsed) × `invoice.customFields`, then Invoice Standard Field Map × the trigger's `dataPayload.invoice` (own text or number fields; absent → silent) → `{ hasMetadata, metadata, warnings }`; custom rows win a shared Rillet key; DealHub's `value` per field (multi-select joined `"; "`), single line, ≤ 256 chars; warnings name fields, never values |
| 2b | Check Total | code | `steps/check-total.cjs` (PRD Story 8): total > 0 → go on; 0 → `{ tranId }` (success, nothing recorded, logged); < 0 → `{ error: NEGATIVE_INVOICE_TOTAL … }` |
| 2c | Has Total | branch → If Condition is Met | branch "Yes": `isTrue(ref checkTotal.results.hasTotal)`, no steps; else → 2c.Else.1 |
| 2c.Else.1 | Return Not Synced | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `checkTotal.results.response` |
| 2d | Get Subsidiary | code | `steps/get-subsidiary.cjs`: the entity's row in Entity Subsidiary Mapping; none → `SUBSIDIARY_NOT_MAPPED` (PRD text), two subsidiaries → `MAPPING_INCOMPLETE`. Before any Rillet write |
| 3 | Sync Account | cross-flow → Invoke Flow | `flowName` = `Account Sync` · `data` = ref `getInvoicePayload.results.accountSyncRequest` (NetSuite's shape: `calledFromInvoicePosted`, `syncSourceId` = invoice number, the account, its `accountSyncData`, the invoice's billing address and email). Account Sync finds, creates or updates the customer and sends the ACCOUNT callback itself |
| 4 | Account Synced | branch → If Condition is Met | branch "Yes": `isTrue(ref syncAccount.results.accountSynced)`, no steps; else → 4.Else.1 |
| 4.Else.1 | Return Customer Error | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `syncAccount.results.failure` (`{ error: "CUSTOMER_NOT_FOUND_IN_ERP: invoice <n>: the account did not sync. <reason>" }`, without the answer's `ignoreCallback`, so the router still reports the invoice's FAILURE): a failed account sync stops the invoice, as NetSuite |
| 7 | Find Invoice | rillet → Find Invoice by External Reference | `connection` = cv Rillet Connection · `externalReferenceType` = `CUSTOMER_CUSTOM` · `externalReferenceId` = ref `getInvoicePayload.results.invoiceId` |
| 8 | Invoice Exists | branch → If Condition is Met | branch "Yes": `isTrue(ref findInvoice.results.found)`; else branch "Else". Yes-branch empty: a found invoice (re-sent event) goes on to row 9 like a created one (2026-12-11) |
| 8.Else.1 | Check Lines | code | `steps/check-lines.cjs`, every line before any Rillet call (a bad or forged event writes nothing): id, numeric amount and quantity, quantity zero or more (Rillet's spec; a negative one stops with `VALIDATION_ERROR` and the value), both period dates or neither; then the SKU: `planId` → plan → product `sku` from `getInvoicePayload.results.catalog` (own keys only), trimmed, 1–100 characters, no control characters. Returns `{ valid, skus, lines: [{ id, lineNo, charge, sku }] }` |
| 8.Else.2 | Lines Valid | branch → If Condition is Met | branch "Yes": `isTrue(ref checkLines.results.valid)`; else → 8.Else.2.Else.1 |
| 8.Else.2.Else.1 | Return Line Error | stop-execution → Stop Execution | `statusCode` `400` · `jsonBody` = ref `checkLines.results.response` (`{ error: "MAPPING_INCOMPLETE: line <n> of invoice <number> …" }`) |
| 8.Else.3 | Find Products | rillet → Find Products by Field Values (v22) | `connection` = cv Rillet Connection · `fieldName` = cv Rillet SKU Field · `values` = ref `checkLines.results.skus` |
| 8.Else.4 | Get New SKUs | code | `steps/get-new-skus.cjs`: the SKUs the field lacks (`valueId: null`); none when the field is missing |
| 8.Else.5 | Has New SKUs | branch → If Condition is Met | branch "Yes": `isTrue(ref getNewSkus.results.hasNewSkus)` → 8.Else.5.Yes.1; else nothing |
| 8.Else.5.Yes.1 | Add Field Values | rillet → Add Field Values (v22) | `connection` = cv Rillet Connection · `fieldName` = cv Rillet SKU Field · `values` = ref `getNewSkus.results.newSkus` |
| 8.Else.6 | Resolve Products | code | `steps/resolve-products.cjs`: each line's one ACTIVE product carrying its SKU; else one `PRODUCT_NOT_MAPPED` listing every failing SKU with its lines and reason (added to the field, no product, several active, only inactive, value deactivated, clash with an existing value); a missing field → `MAPPING_INCOMPLETE` |
| 8.Else.7 | Products Resolved | branch → If Condition is Met | branch "Yes": `isTrue(ref resolveProducts.results.resolved)`; else → 8.Else.7.Else.1 |
| 8.Else.7.Else.1 | Return Product Error | stop-execution → Stop Execution | `statusCode` `400` · `jsonBody` = ref `resolveProducts.results.response` |
| 8.Else.8 | Loop Over Items | loop → Loop Over Items (Repeat for Each) | `items` = ref `getInvoicePayload.results.invoice.invoiceItems`. DealHub's shape (Xero, ns-billy), without their saved state (design 2026-11-19). The loop's results = Build Line's result per line, in order, not wrapped (verified, mocked run 3, 2026-11-19) |
| 8.Else.8.1 | Build Line | code | `steps/build-line.cjs` (the only body step: its result is the loop's result); `product_id` from `resolveProducts.results.productByLine` |
| 8.Else.9 | Build Invoice | code | `steps/build-invoice.cjs` (items = `loopOverItems.results`; `INVOICE_CREATE_FAILED` when their count differs from the lines) |
| 8.Else.10 | Create Invoice | rillet → Create Invoice | `connection` = cv Rillet Connection · `invoice` = ref `buildInvoice.results` · `idempotencyKey` = ref `getInvoicePayload.results.idempotencyKey` (`dealhub:invoice:<number>`): rillet v7 sends it as its UUID v8, SHA-256 of the string, no namespace (Rillet requires a UUID, any version). TARGET §4, maintainer 2026-11-17: Find Invoice can't see proposals, so this stops a re-sent event for a held invoice from creating a second one |
| 9 | Build Invoice Response | code | `steps/build-invoice-response.cjs` |
| 10 | Held For Approval | branch → If Condition is Met | branch "Yes": `isTrue(ref buildInvoiceResponse.results.held)`; else branch "Else" |
| 10.Yes.1 | Return Approval Pending | stop-execution → Stop Execution | `statusCode` `202` · `jsonBody` = ref `buildInvoiceResponse.results.response` (`{ error: "INVOICE_PENDING_APPROVAL_IN_ERP: …" }`) |
| 11 | Has Custom Fields | branch → If Condition is Met | branch "Yes": `isTrue(ref mapCustomFields.results.hasMetadata)`; else branch "Else" |
| 11.Yes.1 | Update Invoice Metadata | rillet → Update Invoice Metadata (v27) | `connection` = cv Rillet Connection · `invoiceId` = ref `buildInvoiceResponse.results.response.id` · `metadata` = ref `mapCustomFields.results.metadata` · **errors ignored** (a custom field never fails the invoice) |
| 12 | Note Custom Fields | code | `steps/note-custom-fields.cjs`: what wasn't written (map warnings, Rillet's refusal, held) → `logger.warn` and the response's `message`; `{ id, tranId }` unchanged |
| 13 | Return Invoice Response | stop-execution → Stop Execution | `statusCode` `200` · `contentType` `application/json` · `jsonBody` = ref `noteCustomFields.results.response` |

Validation errors in code steps (`MAPPING_INCOMPLETE`) and Rillet errors from the component still throw: the router
reports those as FAILURE too.

## Flow "Dealhub Callback"

Cross-flow trigger. The router posts to this flow's webhook URL after every routed flow; the name is fixed by the router.

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Dealhub Callback Trigger | cross-flow → Cross Flow Trigger | defaults |
| 2 | Parse Callback | code | `steps/parse-callback.cjs`: `erpSyncMessage` = the sync message (success: the router's text; failure: `"<flow> execution FAILED, message: <error>"`, with `message` = the error alone, as NetSuite) |
| 3 | Dealhub Callback | dealhub-billy → Dealhub Callback | `connectionInput` = cv Dealhub Billy Connection · `customerExternalId` = ref `parseCallback.results.customerExternalId` · `entity` = ref `parseCallback.results.entity` · `entityId` = ref `parseCallback.results.id` · `entityData` = ref `parseCallback.results.payload` · `debugInput` = `false`. Errors not ignored (2026-12-02): a failed callback fails the run, visible and alertable ("Execution Failed"); the router ignores this flow's result |
| 4 | Return Callback Response | stop-execution → Stop Execution | `statusCode` `200` · `contentType` `application/json` · `jsonBody` = ref `parseCallback.results.id` |

## Flow "Rillet Webhook"

Arc 0007 Phase 1 (design `docs/superpowers/specs/2026-11-23-rillet-payments-webhook-design.md`). The one Rillet webhook
URL of an instance. Asynchronous: Rillet gets its 2xx at once. The trigger verifies the signature before any step
runs and passes on only `{ entity, event, eventId, timestamp, id }`: no step can skip the check or read the raw body.

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Rillet Webhook Trigger | rillet → Rillet Webhook | `connection` = cv Rillet Connection (its Webhook Token). Rejections answer HTTP 400 with the reason (observed) |
| 2 | Get Event | code | `steps/get-event.cjs` |
| 3 | Route Event | branch → If Condition is Met | branch "Payments": `equal(ref getEvent.results.route, "payments")`; branch "Account": `equal(ref getEvent.results.route, "account")`; else branch "Else" (other events: logged, ignored; `route` null, `reason` `event_not_handled`) |
| 3.Payments.1 | Update Payments | cross-flow → Invoke Flow | `flowName` = `Update Invoice Payments` · `data` = ref `getEvent.results.flowInput` (`{ invoiceId }`) |
| 3.Account.1 | Invoke Rillet Account Sync | cross-flow → Invoke Flow | `flowName` = `Rillet Account Sync` · `data` = ref `getEvent.results.flowInput` (`{ customerId }`) |

**Rillet setup (per customer):** Rillet → Organization Settings → Webhooks: add the instance's "Rillet Webhook" URL
with the events `invoice-payment-updated` and `customer:update` on that one webhook (Rillet allows 5 per org), then
put the token Rillet generates in the Rillet Connection's Webhook Token. Without a token every delivery is rejected
(fail closed).

## Flow "Update Invoice Payments"

Webhook trigger, asynchronous, **Sequential (FIFO)** (`queueConfig`, keys from the round-trip export; no flow retry, no dedup id; the designer test instance does not enforce it):
two events for one invoice run one after the other, and the second re-reads DealHub. Works from `{ invoiceId }` alone,
so the same flow serves Rillet Webhook and a manual resync (POST `{ "invoiceId": "<Rillet invoice id>" }` to its URL).
No router input yet (R8).

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Update Invoice Payments Trigger | webhook-triggers → Universal Webhook | defaults |
| 2 | Get Input | code | `steps/get-payments-input.cjs` (`{ invoiceId }` only, else throws; then the instance direction "Payment Sync": `shouldContinue` only on Inbound, else `reason` `inbound_switched_off`, an unknown value throws) |
| 3 | Inbound On | branch → If Condition is Met | branch "Yes": `isTrue(ref getInput.results.shouldContinue)`; else branch "Else" |
| 3.Else.1 | Return Switched Off | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `getInput.results` (`{ invoiceId, shouldContinue: false, reason: "inbound_switched_off" }`) |
| 4 | Get Invoice | rillet → Get Invoice | `connection` = cv Rillet Connection · `invoiceId` = ref `getInput.results.invoiceId` |
| 5 | Check Invoice | code | `steps/check-invoice.cjs` (a `CUSTOMER_CUSTOM` reference, case-insensitive; passes on the invoice's `subsidiaryId`). Not found **fails the run**: a signed event named the invoice, so the connection points at another Rillet org or environment than the webhook |
| 6 | Is Ours | branch → If Condition is Met | branch "Yes": `isTrue(ref checkInvoice.results.shouldContinue)` (`reason` `invoice_not_ours` when false); else branch "Else" |
| 6.Else.1 | Return Skipped | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `checkInvoice.results` (`{ shouldContinue: false, reason: "invoice_not_ours", invoiceId, … }`) |
| 7 | List Invoice Payments | rillet → List Invoice Payments | `connection` = cv Rillet Connection · `invoiceId` = ref `getInput.results.invoiceId` |
| 8 | Get DealHub Payments | code | `steps/get-dealhub-payments.cjs` (`POST /prismatic/getPaymentsByInvoiceInternalId`, Billy connection, Xero's HMAC; HTTP 400 = DealHub doesn't know the invoice (a Rillet-only invoice, or its callback hasn't reached DealHub yet): logged at warn level with DealHub's `message`, `shouldContinue: false`; other errors fail the run) |
| 9 | DealHub Knows Invoice | branch → If Condition is Met | branch "Yes": `isTrue(ref getDealhubPayments.results.shouldContinue)` (`reason` `invoice_unknown_to_dealhub` when false); else branch "Else" |
| 9.Else.1 | Return Unknown Invoice | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `getDealhubPayments.results` (`{ shouldContinue: false, reason: "invoice_unknown_to_dealhub", invoiceId, payments: [] }`) |
| 10 | Get Missing Payments | code | `steps/get-missing-payments.cjs` (SUCCESSFUL and UNCLEARED payments DealHub lacks, oldest first; FAILED, synced-then-FAILED, deleted, and synced with a different amount (edited in Rillet): logged only) |
| 11 | Loop Over Items | loop → Loop Over Items (Repeat for Each) | `items` = ref `getMissingPayments.results.missingPayments` (`{ id, date, amount, currency }`) |
| 11.1 | Sync Payment | code | `steps/sync-payment.cjs` (re-reads DealHub's payments, skips a payment DealHub already has, picks the bank account (the subsidiary's rows; two different → the payment fails, `bank_account_ambiguous`; an unreadable table → `mapping_invalid`), builds the `syncPayment` body, posts it; returns `{ shouldContinue, reason, paymentId }`, never throws; a rejection logs DealHub's `message`, capped at 200 characters) |
| 12 | Build Response | code | `steps/build-payments-response.cjs` (throws naming the failed payments; else `{ id, tranId }`) |
| 13 | Return Payments Response | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `buildResponse.results` |

Sync Payment body (Xero's fields): `invoiceInternalId` = Rillet invoice id · `payment_bank_account_id` = the DealHub
Bank Account of the invoice's subsidiary on the Subsidiaries page, only when set (interim, TARGET Q22; Xero has the field commented out) · `externalId` = `internalId` = Rillet payment
id · `amount` · `invoice_balance` = DealHub's balance before the payment, which `syncPayment` checks (409 "refresh first"): Rillet `total` − every DealHub payment, re-read just before this payment, so a refused earlier one doesn't shift it (not Rillet's `amount_due`, which differs once a synced payment is deleted or edited in Rillet; DealHub credits not counted, UNVERIFIED) ·
`currency` · `payment_date` = the payment's date at `T12:00:00Z` (noon UTC: same calendar day in any timezone from UTC−11 to UTC+11), or the current time when that noon is still in the future (2026-12-21) · `payment_type` `EXTERNAL` · `note` `Imported from
Rillet payment <id>`. A failed sync never touches the Rillet payment.

## Flow "Rillet Account Sync"

**Renamed from "Account Sync" in v22** (2026-12-03): DealHub's router sends `Order Executed` (DealHub → ERP account
events) to a flow named "Account Sync", so that name is DealHub's (TARGET Q29). `rillet.yml` carries a `renameAttributes`
block so the import keeps this flow, its webhook URL and its FIFO queue.

Arc 0008 scaffolding (design `docs/superpowers/specs/2026-12-01-rillet-account-sync-scaffolding-design.md`). Webhook
trigger, asynchronous, **Sequential (FIFO)** (same `queueConfig` as Update Invoice Payments; no router reads it). Takes
exactly `{ customerId }` (Rillet Webhook, or a manual call). DealHub's side is a stub until DealHub has an endpoint to
read and update an account: the run logs the update it would send.

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Rillet Account Sync Trigger | webhook-triggers → Universal Webhook | defaults |
| 2 | Get Input | code | `steps/get-customer-input.cjs` |
| 3 | Get Customer | rillet → Get Customer (v18) | `connection` = cv Rillet Connection · `customerId` = ref `getInput.results.customerId` |
| 4 | Check Customer | code | `steps/check-customer.cjs`: not found → fails (wrong org or environment); a reference of the `External Reference Type` (ignoring case) → `{ accountId, name }`; none → `customer_not_ours` |
| 5 | Is Ours | branch → If Condition is Met | branch "Yes": `isTrue(ref checkCustomer.results.shouldContinue)`, no steps; else "Else" → 5.Else.1 |
| 5.Else.1 | Return Skipped | stop-execution | `jsonBody` = ref `checkCustomer.results` |
| 6 | Sync Account Name | code | `steps/sync-account-name.cjs` (stub): logs `DealHub account <id>: would set name to "<name>" (no DealHub endpoint yet)`, returns `{ id, tranId, sent: false, reason }` |
| 7 | Return Sync Response | stop-execution | `jsonBody` = ref `syncAccountName.results` |
## Flow "Account Sync" (DealHub → Rillet)

NetSuite's Account Sync, small (design `docs/superpowers/specs/2026-12-03-rillet-account-sync-design.md`). Callers:
DealHub's router, by name (today `Order Executed`, a temporary remap: TARGET Q29), and Invoice Posted for every invoice.
Webhook trigger, **Response type: Synchronous**, always 200 (Invoke Flow throws on other statuses). Rillet errors are
ignored by their steps and answered as FAILURE.

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Account Sync Trigger | webhook-triggers → Universal Webhook | defaults |
| 2 | Get Account Input | code | `steps/account-sync-input.cjs`: one reader for the router's envelope and Invoice Posted's request (account id, name, ERP id when `accountSyncData.objectType` is ACCOUNT, billing address and email, `syncSourceId`, `objectUpdatedOn`, `calledFromInvoicePosted`, idempotency key); `customFields` from `dataPayload.account`, else the envelope's account (2026-12-15) |
| 3 | Build Customer | code | `steps/build-customer.cjs` (Create Account Rillet's: the one source of the Rillet body). **Step error handling: ignore** (no name → FAILURE answer) |
| 4 | Has ERP Id | branch → If Condition is Met | branch "Yes": `exists(ref getAccountInput.results.erpId)`; else "Else" |
| 4.Yes.1 | Get Customer | rillet → Get Customer | `customerId` = ref `getAccountInput.results.erpId`. **Ignore** |
| 4.Else.1 | Find Customer | rillet → Find Customer by External Reference | cv External Reference Type · ref `getAccountInput.results.accountId`. **Ignore** |
| 5 | Decide Account Sync | code | `steps/decide-account-sync.cjs`: `create` (not found), `update` (only what differs: name with name on invoice; a complete billing address replaces the list, never with `address` (Rillet refuses both on update); email only when Rillet has none), `none`, or `fail` (lookup error; ERP id gone: `CUSTOMER_NOT_FOUND_IN_ERP`) |
| 6 | Sync Action | branch → Branch on Expression | "Create": `equal(ref decideAccountSync.results.action, "create")`; "Update": `… "update"`; else nothing |
| 6.Create.1 | Create Customer | rillet → Create Customer | `customer` = ref `buildCustomer.results` · `idempotencyKey` = ref `getAccountInput.results.idempotencyKey`. **Ignore** |
| 6.Create.2 | Create Failed | branch → If Condition is Met | "Yes": `exists(ref createCustomer.results.error)` → 6.Create.2.Yes.1 |
| 6.Create.2.Yes.1 | Find Customer Again | rillet → Find Customer by External Reference | as 4.Else.1: another run created it (409) → reused, as NetSuite's "Duplicate". **Ignore** |
| 6.Update.1 | Update Customer Fields | rillet → Update Customer Fields | `customerId` = ref `decideAccountSync.results.customerId` · `fields` = ref `decideAccountSync.results.fields`. **Ignore** |
| 7 | Build Account Response | code | `steps/account-sync-response.cjs`: router answer `{ id, tranId, syncSourceId, objectUpdatedOn, flowSyncMessage }` or `{ error, status, syncSourceId }`; Invoice Posted answer `{ id, tranId, accountSynced, error, ignoreCallback: true }`; the ACCOUNT `callback` |
| 8 | Called From Invoice Posted | branch → If Condition is Met | "Yes": `isTrue(ref getAccountInput.results.calledFromInvoicePosted)` → 8.Yes.1, 8.Yes.2 |
| 8.Yes.1 | Send Account Callback | dealhub-billy → Dealhub Callback | `entity` = `ACCOUNT` · `entityId` = ref `getAccountInput.results.accountId` · `entityData` = ref `buildAccountResponse.results.callback`. **Ignore** |
| 8.Yes.2 | Check Account Callback | code | `steps/check-account-callback.cjs` |
| 9 | Map Account Custom Fields | code | `steps/map-account-custom-fields.cjs` (design 2026-12-15): Account Custom Field Map × `getAccountInput.results.customFields` → `{ hasMetadata, metadata, cleared, warnings }`. A value → set (invoice rules: single line, ≤ 256 chars, first per key wins); a field present and empty → `null` (cleared), **only on an account event** (not `calledFromInvoicePosted`); a field absent, no `customFields`, or no customer id → nothing. Names only in logs |
| 10 | Has Account Custom Fields | branch → If Condition is Met | "Yes": `isTrue(ref mapAccountCustomFields.results.hasMetadata)` → 10.Yes.1 |
| 10.Yes.1 | Update Customer Metadata | rillet → Update Customer Metadata | `customerId` = ref `buildAccountResponse.results.customerId` · `metadata` = ref `mapAccountCustomFields.results.metadata`. **Ignore** |
| 11 | Note Account Custom Fields | code | `steps/note-account-custom-fields.cjs`: one warning naming what wasn't written (the map's warnings, Rillet's refusal). Never changes the answer |
| 12 | Return Account Response | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `buildAccountResponse.results.response` |

## Flow "Rillet Payments Sync"

On demand (design `docs/superpowers/specs/2026-12-07-rillet-payments-sync-design.md`, phase 1; a schedule comes later):
catches up Rillet → DealHub payments the webhook missed, e.g. a payment DealHub refused on an invoice that gets no further
payment. POST `{}` (the last 3 days), `{ "since": "<ISO date-time>" }` or `{ "invoiceIds": ["<Rillet invoice id>", …] }`
to its URL, run it in the designer, or Invoke Flow it. Async: it dispatches; each invoice's result is in its own linked
Update Invoice Payments run, which skips invoices that aren't ours or that DealHub doesn't know.

| # | Step name | Component → action | Inputs |
|---|---|---|---|
| 1 | Rillet Payments Sync Trigger | webhook-triggers → Universal Webhook | defaults |
| 2 | Get Input | code | `steps/payments-sync-input.cjs`: `{ invoiceIds }` (trimmed, de-duplicated) → `list: false`; else `since` (default now − 3 days); anything else throws |
| 3 | Needs Listing | branch → If Condition is Met | "Yes": `isTrue(ref getInput.results.list)` → 3.Yes.1 |
| 3.Yes.1 | List Payments | rillet → List Payments Updated Since | `connection` = cv Rillet Connection · `since` = ref `getInput.results.since` |
| 4 | Get Invoices | code | `steps/payments-sync-invoices.cjs`: the distinct `invoice_id`s (or the given ids) → `{ since, invoiceIds, items: [{ invoiceId }] }` |
| 5 | Loop Over Invoices | loop → Loop Over Items (Repeat for Each) | `items` = ref `getInvoices.results.items` |
| 5.1 | Sync Invoice | cross-flow → Invoke Flow | `flowName` `Update Invoice Payments` · `data` = ref `loopOverInvoices.currentItem` |
| 6 | Return Dispatched | stop-execution → Stop Execution | `statusCode` `200` · `jsonBody` = ref `getInvoices.results` |

## Flow "Payment Sync" (DealHub → Rillet, Phase 2)

DealHub's outbound payment event (router flow name `Payment Sync`; real shape in `docs/apps/dealhub-billy.md`), design
`docs/superpowers/specs/2026-12-08-rillet-outbound-payments-design.md`. Async, no queue (the Idempotency Key covers two
deliveries), last flow (v32's placeholder name: same URL). Every check runs before any Rillet write; a refusal answers
**200** `{ error }` (PRD Story 11 codes).

| # | Step | Component → action | Inputs |
|---|---|---|---|
| 1 | Payment Sync Trigger | webhook-triggers → Webhook | — |
| 2 | Get Payment Input | code | `steps/payment-sync-input.cjs`: "Payment Sync" must be Outbound (`PAYMENT_SYNC_OFF`); `applicationType` PAYMENT and `payment.state` SUCCEED (`VALIDATION_ERROR`); `invoiceSyncData.erpInternalId` (else `INVOICE_NOT_FOUND_IN_ERP`: sync the invoice first); the **applied** `amount` (rounded to the currency), `currencyCode`, `appliedOn` → date, the entity; Idempotency Key `dealhub:payment:<settlementApplication.id>` |
| 3 | Input Valid | branch → If Condition is Met | "Yes": `isTrue(ref getPaymentInput.results.valid)`; else → 3.Else.1 |
| 3.Else.1 | Return Input Error | stop-execution → Stop Execution | `200` · ref `getPaymentInput.results.response` |
| 4 | Get Invoice | rillet → Get Invoice | `invoiceId` = ref `getPaymentInput.results.invoiceId` |
| 5 | List Banks | rillet → List Bank Accounts | — (named without "account": the router reads the last-ended step's name) |
| 6 | List Invoice Payments | rillet → List Invoice Payments | `invoiceId` as step 4 |
| 7 | Check Payment | code | `steps/check-payment.cjs`: our invoice (`CUSTOMER_CUSTOM` = the DealHub number, else `INVOICE_NOT_FOUND_IN_ERP`), same currency (`CURRENCY_MISMATCH`), amount ≤ Rillet `amount_due` (else an existing Rillet payment with the same amount and date = **already recorded**, or `AMOUNT_MISMATCH`), the cash account: the Subsidiaries row of the entity (or, for rows typed by display id, the row of the invoice's subsidiary) whose Rillet Bank Account is an active account of that subsidiary (`CASH_ACCOUNT_NOT_MAPPED`) |
| 8 | Payment OK | branch → If Condition is Met | "Yes": `isTrue(ref checkPayment.results.ok)`; else → 8.Else.1 |
| 8.Else.1 | Return Payment Error | stop-execution → Stop Execution | `200` · ref `checkPayment.results.response` |
| 9 | Already Recorded | branch → If Condition is Met | "Yes": `isTrue(ref checkPayment.results.alreadyRecorded)` (nothing); else → 9.Else.1 |
| 9.Else.1 | Create Invoice Payment | rillet → Create Invoice Payment | `invoiceId`, `amount`, `currency`, `date`, `accountCode`, `idempotencyKey` = refs `checkPayment.results.create.*` |
| 10 | Build Payment Response | code | `steps/payment-sync-response.cjs`: `{ id, tranId }` = the Rillet payment id, message `Success. Rillet recorded the payment on <invoice>. Rillet invoice status: PAID|PARTIALLY_PAID.` (or `… already had this payment …`); no payment id → `PAYMENT_CREATE_FAILED` |
| 11 | Return Payment Response | stop-execution → Stop Execution | `200` · ref `buildPaymentResponse.results.response` |

## Flow "Credit Memo Sync" (DealHub → Rillet)

DealHub's posted credit memo (router flow name `Credit Memo Sync`; real shape in `docs/apps/dealhub-billy.md`), design
`docs/superpowers/specs/2026-12-09-rillet-credit-memos-design.md`, Campfire's flow #9. Async, no queue: Rillet honours the
Idempotency Key on memos and refuses a duplicate number (probe 2026-12-09). Every check on the event runs before any
Rillet write; Account Sync (a customer) and Add Field Values (new SKUs) can write before `PRODUCT_NOT_MAPPED`, as in
Invoice Posted. A refusal answers **200** `{ error }`. DealHub won't send an application before this flow
answered (*"has not reached the ERP; resync it first"*, 2026-12-09).

| # | Step | Component → action | Inputs |
|---|---|---|---|
| 1 | Credit Memo Sync Trigger | webhook-triggers → Webhook | — |
| 2 | Get Credit Memo Payload | code | `steps/credit-memo-payload.cjs`: `POSTED` only (`VALIDATION_ERROR`); number, account id, currency, lines, a date (`MAPPING_INCOMPLETE`). Memo dates are timestamps: a whole hour → nearest UTC midnight (invoice rule), else the UTC day, never after today. Catalog charge → plan → product `sku`; Account Sync's request; Idempotency Key `dealhub:credit-memo:<number>` |
| 3 | Payload Valid | branch → If Condition is Met | "Yes": `isTrue(ref getCreditMemoPayload.results.valid)`; else → `Return Input Error` (`200` · ref `getCreditMemoPayload.results.response`) |
| 4 | Check Lines | code | `steps/credit-memo-lines.cjs` (Check Lines' shape, so steps 9–11 are Invoice Posted's): amount ≥ 0 and a non-zero total (`VALIDATION_ERROR`), **no tax** (`TAX_NOT_SUPPORTED`: Rillet memo lines need a tax rate, country and type DealHub doesn't send), the SKU (`MAPPING_INCOMPLETE`), the period (end exclusive, minus a day); ≤ 100 SKUs |
| 5 | Lines Valid | branch → If Condition is Met | else → `Return Line Error` (`200` · ref `checkLines.results.response`) |
| 6 | Get Subsidiary | code | `steps/get-subsidiary.cjs` (shared with Invoice Posted) |
| 7 | Sync Account | cross-flow → Invoke Flow | `Account Sync`, data = ref `getCreditMemoPayload.results.accountSyncRequest` |
| 8 | Account Synced | branch → If Condition is Met | else → `Return Customer Error` (`200` · ref `syncAccount.results.failure`) |
| 9 | Find Credit Memo | rillet → Find Credit Memo by External Reference | `customerId` = ref `syncAccount.results.id`, type = cv **External Reference Type** (`dealhub`: Rillet refuses `CUSTOMER_CUSTOM` on memos), id = ref `getCreditMemoPayload.results.number` |
| 10 | Credit Memo Exists | branch → If Condition is Met | "Yes": `isTrue(ref findCreditMemo.results.found)` (a re-send: nothing created); else → 10.Else.* |
| 10.Else.1–6 | Find Products, Get New SKUs, Has New SKUs → Add Field Values, Resolve Products, Products Resolved → Return Product Error | as Invoice Posted | the product of each line by its "DealHub SKU" (`PRODUCT_NOT_MAPPED`, `200`) |
| 10.Else.7 | Build Credit Memo | code | `steps/build-credit-memo.cjs`: number, customer, subsidiary, date, reference `dealhub` = number, one item per line (`quantity 1`, the line amount, its product, its period) |
| 10.Else.8 | Create Credit Memo | rillet → Create Credit Memo | `creditMemo` = ref `buildCreditMemo.results`, `idempotencyKey` = ref `getCreditMemoPayload.results.idempotencyKey` |
| 11 | Build Credit Memo Response | code | `steps/credit-memo-response.cjs`: `{ id: <Rillet memo id>, tranId: <DealHub number>, message }` (created, or already had) |
| 12 | Return Credit Memo Response | stop-execution → Stop Execution | `200` · ref `buildCreditMemoResponse.results.response` |

## Flow "Credit Memo Application Sync" (DealHub → Rillet)

DealHub's credit application (router flow name `Credit Memo Application Sync`), Campfire's flow #10 on Rillet's
**full-set** endpoint (`POST /credit-memos/{id}/applications`: applications left out are removed). Async, **Sequential
(FIFO)**: two applications of one memo at once (one "Apply to Invoices" = one event per invoice) would each post their
set, and the second would remove the first. **The router reads the result after a fixed 100 s**: a run still queued then
gives DealHub a wrong callback (how DealHub shows it is UNVERIFIED); Resync fixes it. About 15 applications at once fit.

| # | Step | Component → action | Inputs |
|---|---|---|---|
| 1 | Credit Memo Application Sync Trigger | webhook-triggers → Webhook | — |
| 2 | Get Application Input | code | `steps/application-input.cjs`: `applicationType` `CREDIT` only (an unapply is refused, unlike Campfire), amount > 0 (cents), the memo's and invoice's ERP ids (`CREDIT_MEMO_NOT_FOUND_IN_ERP` / `INVOICE_NOT_FOUND_IN_ERP`), `appliedOn` → date (never after today), expected balances when sent |
| 3 | Input Valid | branch → If Condition is Met | else → `Return Input Error` (`200` · ref `getApplicationInput.results.response`) |
| 4 | Get Credit Memo | rillet → Get Credit Memo | `creditMemoId` = ref `getApplicationInput.results.creditMemoId` |
| 5 | Get Invoice | rillet → Get Invoice | `invoiceId` = ref `getApplicationInput.results.invoiceId` |
| 6 | Check Application | code | `steps/check-application.cjs`: ours (memo `dealhub` = its number, invoice `CUSTOMER_CUSTOM` = its number), same customer, same currency; Campfire's rules: with expected balances, already moved = **already applied**, else they must match (`BALANCE_MISMATCH`); without, the same amount already on the invoice = **already applied**; the amount must fit the memo's remaining and the invoice's due (`BALANCE_MISMATCH`). Output: the memo's **whole** set, this invoice's application grown by the amount (date kept) or added |
| 7 | Application OK | branch → If Condition is Met | else → `Return Application Error` (`200` · ref `checkApplication.results.response`) |
| 8 | Already Applied | branch → If Condition is Met | "Yes": nothing; else → `Apply Credit Memo` (rillet → Reconcile Credit Memo Applications: `creditMemoId`, `applications` = refs `checkApplication.results.*`) |
| 9 | Build Application Response | code | `steps/application-response.cjs`: `{ id: <Rillet application id>, tranId: <settlement id>, message }` with the invoice's new amount due; no application on the invoice after the write → `CREDIT_MEMO_APPLY_FAILED` |
| 10 | Return Application Response | stop-execution → Stop Execution | `200` · ref `buildApplicationResponse.results.response` |

Known gaps (Campfire's rules; approach B would remove them): two real applications of one memo to one invoice for the same
amount read as a re-send (the second is lost); an earlier application re-sent after a later one on the same invoice is
added again, limited by the balance check.

## Mocked runs (designer test config)

Test config: Rillet sandbox connection, Entity Subsidiary Mapping `ENT-WNKGYB2` → `01a10f22-87ae-77a6-b339-e91fe501ab05` (US) with **Rillet Bank Account `11111`** (Mercury Checking US; runs 11–13), "Payment Sync" = Inbound for runs 7–8, Outbound for runs 11–13, `Rillet SKU Field`
`DealHub SKU` (sandbox, 2026-12-08: products Enterprise Package `RH-ENTERPISE` (the fixture's SKU), Add On, Support, test mirror DealHub's catalog). The Billy connection may stay empty: the account callbacks fail, are ignored and logged at error level; a Dealhub Callback run fails.

Payloads: `npm run rillet:mocked -- <run> --tag <N>` prints a run's trigger body (from `fixtures/invoice-posted.json`,
invented data) on stdout and what to check on stderr; `--list` shows the runs. A new tag means fresh records in Rillet
(Rillet keeps everything); re-use a tag to test "found, not created again". Pipe to `wl-copy` or `xclip -selection clipboard`.

| Run | Flow | Body |
|---|---|---|
| 1, 2 | Account Sync | what Invoice Posted sends through Invoke Flow (`accountSyncRequest`) for `ACCT-<N>` |
| 3, 4 | Invoice Posted | invoice `INV-ID-<N>` / `INV-TEST-<N>` for `ACCT-<N>` |
| 5 | Dealhub Callback | the router's callback for run 3's invoice (`--rillet-id <Rillet invoice id>`) |
| 6 | Invoice Posted | invoice `INV-ID-<N>-bad` for `ACCT-<N>` (no new customer), line 1 without `amount` |
| 7 | Update Invoice Payments | `{ invoiceId }` of a Rillet invoice of ours (`--rillet-id <id>`, no tag): syncs what DealHub lacks; a re-run syncs none (needs the Billy connection) |
| 8 | Update Invoice Payments | an invoice Rillet doesn't have: fails at "Check Invoice" (not found = connection and webhook on different Rillet orgs) |
| 9 | Account Sync | run 1's request with the account renamed (`Acme Test Inc. (renamed)`): the update path (`updated: true`, the echo in Rillet Account Sync) |
| 10 | Invoice Posted | run 3 with an unknown product SKU `TEST-SKU-<N>` on invoice `INV-TEST-<N>-sku`: the value is added to "DealHub SKU", `PRODUCT_NOT_MAPPED` |
| 11 | Payment Sync | the real event's shape on a synced Rillet invoice of ENT-1 (`--rillet-id <Rillet invoice id> --invoice <number> --amount <n>`): one UNCLEARED Rillet payment; a re-run within Rillet's key window returns the same payment; after it settles the invoice: "already had this payment" |
| 12 | Payment Sync | run 11 in EUR: `CURRENCY_MISMATCH`, nothing created |
| 13 | Payment Sync | run 11 for 999999: `AMOUNT_MISMATCH`, nothing created |
| 14, 15 | Credit Memo Sync | memo `CM-TEST-<N>` (1.00 USD, SKU `RH-ENTERPISE`) for run 3's account (same tag): created, then found (`already had`) |
| 16 | Credit Memo Sync | run 14 with SKU `TEST-SKU-<N>` on memo `CM-TEST-<N>-sku`: the value is added to "DealHub SKU", `PRODUCT_NOT_MAPPED`, no memo |
| 17, 18 | Credit Memo Application Sync | run 14's memo on run 3's invoice (`--rillet-memo <memo id> --rillet-id <invoice id> --invoice INV-ID-<N> --amount 1`; `--invoice` is the invoice's reference: in real events the number, in mocked runs `INV-ID-<N>`), settlement `APP-CM-<N>`: applied, then `already had` (designer, 2026-12-09: applied, amount due 1302.25 → 1301.25) |
| 19 | Credit Memo Application Sync | run 17 for 999999: `BALANCE_MISMATCH`, nothing written |
| 20 | Credit Memo Application Sync | run 17 as `UNAPPLY_CREDIT`: `VALIDATION_ERROR`, nothing read |
| 21 | Invoice Posted | run 3's account, invoice `INV-TEST-<N>-cf` with INV-000013's three custom fields; map CF1 → `metadata.po_reference` on the Custom Fields page first: 200 `{ id, tranId }` without `message`, Update Invoice Metadata ran, the Rillet invoice's `metadata.po_reference` = `wrtitten value`; re-sent: same invoice, written again |

"Rillet Webhook" can't take a pasted body (the trigger checks the signature): send a signed delivery to its test URL
with `npm run rillet:webhook -- --url <URL> --invoice-id <Rillet invoice id>` (`RILLET_WEBHOOK_TOKEN` in `.env`, the
same token as the test connection's Webhook Token). `--bad-signature` and `--age-seconds 600` must be rejected.

To check after each run: Create Account returns `{ id, tranId: "ACCT-N" }`; Invoice Posted returns `{ id, tranId: "INV-TEST-N" }`
(from "Return Invoice Response", also on a re-sent tag), and `syncAccount.results` is plain
`{ id, tranId }` (observed, run 3, 2026-11-17; not wrapped in `data`). Since 2026-11-18 Invoice Posted runs "Sync Account"
only when "Find Customer" finds nothing.

Run 6 (bad line, since 2026-11-19) → `400` from "Return Line Error",
`{ error: "MAPPING_INCOMPLETE: line 1 of invoice INV-TEST-N-bad has no amount." }`, no invoice in Rillet.
The router ignores the status: it reads `error` from the step that **ended last** (Subskribe Generic Router). So check in
the execution's step results that "Return Line Error" ended after "Loop Over Items" and holds the `error`. If the loop step
ends last, DealHub would get SUCCESS for an invoice that was never created. Best: send the bad line once through the
router and check that DealHub shows FAILURE.

## Hand-off to DealHub (end-to-end test)

**Deployment (2026-11-18):** no marketplace. The customer's instance already exists and is configured; a new integration
version reaches it through the instance's version update (one click in the instance). The config vars have been the same
five since v1, so an update needs no reconfiguration; adding or renaming a config var would. Before the first deployment:
- **Environments (assumed by the maintainer, 2026-11-17, not confirmed by DealHub):** an all-sandbox chain: Subskribe
  sandbox → the Subskribe Generic Router in **DealHub DEV** (Prismatic) → **our Rillet sandbox** (which already has the
  `dealhub` reference type). If DealHub runs it elsewhere, `rillet.yml` must be regenerated for that org (component
  versions, scoped Billy connection id) and the `dealhub` type created in that Rillet org first.
- **Only the Rillet instance live on the test customer.** The router sends each event to every live instance of the customer
  whose `externalId` = `CustomerExternalId`, and each instance's callback overwrites DealHub's sync status.
- The scoped **"Dealhub Billy Connection"** set for that customer (or every callback fails: account callbacks are logged at error level, Dealhub Callback runs fail).
- **"Payment Sync" set on purpose** (the instance's one direction: Inbound or Outbound; None syncs no payment).
- The **Rillet connection** (environment + key), **Entity Subsidiary Mapping** (every DealHub entity that invoices; its **Rillet Bank Account** for an Outbound tenant) and **Rillet SKU Field** filled in (the field created in Rillet, visible on Product, and every invoiced DealHub SKU chosen on one active product); each Subsidiaries row's **DealHub
- Optional: **Invoice Custom Field Map** (page "Custom Fields"): each DealHub invoice custom field to sync, with the Rillet invoice metadata field it fills (created in Rillet Settings first). Values must be filled in DealHub before Post; problems never fail the invoice and show only in the run's log.
- Optional: **Invoice Standard Field Map** (page "Custom Fields", below the custom fields): add a row per DealHub invoice field to sync (e.g. Purchase Order Number), with the Rillet invoice metadata field it fills; Notes are for you. Sent at Post when the invoice has a value.
- Hidden since 2026-12-21 (not on the wizard; an empty map writes nothing): **Account Custom Field Map**: each DealHub account custom field to sync, with the Rillet customer metadata field it fills (created in Rillet Settings first, for customers). DealHub is the source of truth: a value cleared in DealHub is cleared in Rillet at the next account event. Problems never fail the account and show only in the run's log.
  Bank Account** too while DealHub requires a bank account on payments (TARGET Q22).
- The **`dealhub`** external reference type created in their Rillet org (Settings; slug `dealhub`). `CUSTOMER_CUSTOM` needs nothing.
- Success = the invoice in Rillet, and DealHub shows SUCCESS with ERP ids on the invoice and on the account.
- Their real Invoice Posted payload, sanitized, becomes our next fixture.
- ~~Question for DealHub: invoice `externalId` = number or id?~~ **Closed (end-to-end test, 2026-11-18):** Subskribe's
  invoice id *is* its number (`entityId` = `invoice.invoiceNumber` = `INV-000001` in the real payload), so both are the same value.
  Real payload, sanitized: `fixtures/invoice-posted-dev.json` (tested in `steps/invoice.test.mjs`).
