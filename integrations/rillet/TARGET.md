# DealHub ⇄ Rillet: integration target

> Template: `docs/templates/integration-target.md`. **DRAFT, prepared before kickoff.** Everything marked
> `DECISION NEEDED` must be settled with the client or accounting before building. Facts about each system:
> `docs/apps/rillet.md`, `docs/apps/dealhub.md`. Baseline: `examples/dacodes-stm/netsuite-v1.yaml` (DealHub ⇄ NetSuite).

- **Status:** draft (2026-10-30)
- **Owners:** _TBD_. **Client / stakeholders:** _TBD_
- **Arc:** `arc/0005-rillet-integration.md`
- **Systems:** DealHub (CPQ / billing, our platform) ⇄ Rillet (ERP) via Prismatic low-code

## 1. Goal and success criteria
Keep ERP entities in sync between DealHub and Rillet, so that DealHub-originated customers and invoices exist
in Rillet and DealHub shows their ERP status and ids. This is the same promise as the NetSuite integration.

Draft acceptance criteria:
1. A customer account event from DealHub creates (or matches) the customer in Rillet, and DealHub receives `erpInternalId` and a SUCCESS/FAILURE status.
2. An invoice event from DealHub creates the invoice in Rillet (creating the customer if missing), and DealHub receives the Rillet ids.
3. Cancelling an invoice in DealHub reverses it in Rillet (credit memo applied, or void; `DECISION NEEDED`), and DealHub gets the status.
4. Retries and duplicate events never create duplicate records in Rillet.
5. Every failure reaches DealHub (`erpSyncMessage`) and the support email list.
6. `DECISION NEEDED`: whether Rillet → DealHub updates (payments, status changes) are in scope.

## 2. Systems
| | DealHub | Rillet |
|---|---|---|
| Role | Source of customers, quotes/contracts and invoices (our platform) | ERP: AR, revenue recognition, accounting |
| API / auth | Private Prismatic component `dealhub-billing` (`getAccount`, `dealhubCallback`) | REST, API key (Bearer). `X-Rillet-API-Version` pinned |
| Environments | DealHub stage on Subskribe (connection "Dealhub Billy Connection"; the old "Dealhub Billing Connection Stage" belongs to the deprecated platform) | `sandbox.api.rillet.com` / `api.rillet.com`. **API access must be enabled by Rillet** |
| Limits | Unknown | 600 req/min (prod), 100 req/min (sandbox). Pages up to 100 |
| Events | Posts `{eventType, entity, entityId, …}` to our router | Webhooks with HMAC (custom format). Max 5 per org |
| Prismatic connector | Private custom component (exists) | **None**: HTTP/code steps (or new custom connector) |

## 3. Scope: entity matrix (draft = NetSuite parity, plus Rillet questions)
| Entity | Direction | Trigger | Operations | Source of truth | Priority | NetSuite baseline flow |
|---|---|---|---|---|---|---|
| Customer | DealHub → Rillet | DealHub event (customer account) | create from Invoice Posted; later changes sync both ways, Rillet → DealHub first; DealHub wins a conflict (client, 2026-12-01: "Account Sync") | DealHub | P0 | `Create Customer Account NS` |
| Invoice (+ lines) | DealHub → Rillet | DealHub event `Invoice Created` | create; upsert customer first | DealHub | P0 | `Invoice Created` |
| Invoice cancellation | DealHub → Rillet | DealHub event `Invoice Cancelled` | credit memo + apply (NetSuite way) **or** delete/void in Rillet | DealHub | P0, not in the MVP (non-goal, spec 2026-11-17); not built | `Invoice Cancelled` |
| Sync status | Rillet → DealHub (callback) | end of each flow | SUCCESS/FAILURE + ids | — | P0 | `Dealhub Callback` |
| Lookups (items/SKUs, tax codes, subsidiaries) | Rillet read | inside flows | read/validate | Rillet | P0, not in the MVP (fixed product and subsidiary config vars); not built | `Get Look Up Entities` |
| Credit memos | DealHub → Rillet | DealHub events `Credit Memo Sync`, `Credit Memo Application Sync` (Campfire #9, #10; NetSuite Subskribe #10, #11) | Rillet credit memo (reference `dealhub` = the DealHub number) and its application to the invoice (Campfire's rules, Q23). DealHub is the master: applications changed in Rillet (its "Apply/unapply") don't reach DealHub, and a later DealHub application doesn't undo them | DealHub | P1, built 2026-12-09 (arc 0009) | `Credit Memo Sync`, `Credit Memo Application Sync` |
| Payments | Rillet → DealHub | Rillet webhook `invoice-payment-updated` (one URL per instance) | sync the payments DealHub lacks (`syncPayment`); deletions and failures logged only | Rillet | P1 (arc 0007 Phase 1, built 2026-11-23) | — (new; Xero's "Process Webhook" shape) |
| Contracts | DealHub → Rillet | ? | ? | ? | **`DECISION NEEDED`** (see §11 Q1) | — (new) |

Out of scope (proposed): bills, vendors, journal entries, reports, bank.

## 4. Identity, matching and idempotency
- **DealHub → Rillet ids:** keep NetSuite's contract. Callback `erpInternalId` = Rillet id, `erpExtId` = Rillet
  human-readable number (invoice number?, UNVERIFIED field name).
- **Rillet ← DealHub ids:** store DealHub `entityId` on the Rillet record via **metadata** or an **external
  reference type**. `DECISION NEEDED` after reading both endpoint schemas. This is what makes "match existing" and dedup possible.
- **Matching existing customers:** NetSuite used a configurable "Account Validation Field" (picklist). Equivalent for Rillet: `DECISION NEEDED`.
- **Idempotency (corrected 2026-11-16):** the spec has no `Idempotency-Key` header. Only `POST /invoices` (and contracts)
  take an `idempotency_key` **query** parameter, and only for approval proposals (ignored when approvals are off). Treat every
  create as non-idempotent: **find by external reference before creating** (component: Find Customer / Find Invoice by
  External Reference). See `docs/apps/rillet.md` → Idempotency.
- **Find before create has a gap:** an invoice held for approval (`202`, creation proposal) is not an invoice yet, so Find
  Invoice returns `found: false` and a retry would create a second proposal. Invoice Posted must also check pending
  proposals (`GET /invoices/creation-proposals/{id}`) or derive `idempotency_key` from the DealHub invoice. **Decided (maintainer, 2026-11-17; format 2026-11-18):** `idempotency_key` = the UUID v8 (SHA-256, RFC 9562 §5.8) of `dealhub:invoice:<DealHub invoice number>`, computed by `rillet` v7's Create Invoice. No namespace or magic value; the name format must never change once invoices can be held (add the tenant only if one Rillet org ever serves several DealHub tenants).
  Two more ways Find can say `found: false` wrongly: an **unknown external reference type** (Rillet answers `200` with an
  empty list, observed on customers) and, UNVERIFIED, voided invoices still listed under the same reference (→ "several").
  The flow must create the reference type up front (wizard) and treat "several" as a stop, not a retry.
- **Rillet webhooks:** no dedup on `X-Rillet-Id` (arc 0007 design, 2026-11-23): "Update Invoice Payments" runs FIFO and
  re-reads Rillet and DealHub, so a repeated event finds nothing to sync. A payment's identity in DealHub is its Rillet id
  (`paymentInternalId`). R1 (DealHub rejects a known `internalId`) is still asked as a second guard.

## 5. Field mapping
To be produced from (a) the NetSuite integration's mapping config (account, address, invoice, invoice-lines
and credit-memo JSON-form mappings, whose values live in the sandbox **instance**, not the YAML) and
(b) Rillet's OpenAPI schemas. Keep the customer-configurable mapping approach (JSON forms) unless the client prefers fixed mappings.

## 6. Flow design (proposal)
Keep DealHub's contract, and fix the router's **fixed 40 s sleep** (see `docs/apps/dealhub.md`). Constraint: Invoke Flow
only returns the callee's result if the callee is **synchronous (~30 s cap)**, which the invoice flow can't
reliably meet. The router's polling is what lets it report **any** callee failure, including unhandled
exceptions, so we keep polling but make it bounded and adaptive.

| Flow | Trigger | Sync? | Summary |
|---|---|---|---|
| Integration Router | DealHub webhook | async | Validate payload, dispatch by `eventType` (async), then **poll the execution until it completes** (loop: short sleep + status check + break; capped), then callback |
| Create Customer Account | cross-flow (or webhook if DealHub calls it directly) | — | `getAccount` (DealHub) → map → upsert Rillet customer → callback |
| Invoice Created | cross-flow | — | parse → ensure customer → validate items/tax → create Rillet invoice (Idempotency-Key) → callback |
| Invoice Cancelled | cross-flow | — | find Rillet invoice by `erpInternalId` → credit memo + apply / delete → callback |
| Dealhub Callback | cross-flow | — | reused. The router calls it after every routed flow; Create Account Rillet also sends its own ACCOUNT callback (as NetSuite's customer flow does). NetSuite writes the message into `erpSyncMessage`, we now set both (Q24, decided 2026-12-01) |
| Report Error | cross-flow | — | reuse as is (SendGrid). Not in the MVP: steps only in `rillet-dev`, sending off; criterion 5's email half unmet |
| Rillet Webhook (P1, built) | rillet → Rillet Webhook trigger | async | the trigger verifies the signature (component code, not a code step) → `INVOICE`/`PAYMENT_UPDATED` → Invoke Flow "Update Invoice Payments", `CUSTOMER`/`UPDATED` → "Account Sync" (arc 0008, DealHub side stubbed); other events logged |
| Update Invoice Payments (P1, built) | Universal Webhook, Sequential (FIFO) | async | `{ invoiceId }` → Get Invoice → ours? → Rillet and DealHub payments → sync the missing ones; also a manual resync |
| Rillet API helper | — | — | Shared code snippet (auth, version header, 429 backoff, pagination) reused by code steps |

- **Alternative to polling (if the poll's cost or latency matters):** entity flows call back themselves on success,
  and failures are caught by a Prismatic alert monitor / execution-failure webhook that triggers a failure-callback
  flow. That's more moving parts, so it's not proposed for v1. `DECISION NEEDED` only if polling proves insufficient.
- **Entry point is the Generic Router** (`examples/dacodes-stm/generic-router-export.yml`, see `docs/apps/dealhub.md`).
  So the Rillet integration must expose a flow named exactly **`Integration Router`** that accepts the normalized
  payload `{dataPayload, account, entityId, entity, canceledInvoice, eventType}`. A customer with both NetSuite and Rillet
  instances live would get **every event in both**. `DECISION NEEDED` if that can happen (e.g. during migration).
- **Flow names vs DealHub `eventType`:** DealHub targets flows by name. Agree on event names with the DealHub
  configuration owner (`Create Customer Account NS` contains "NS"). `DECISION NEEDED`.
- **Every flow ends with a Stop Execution step** (convention, 2026-11-09, as in the NetSuite, Sage and Xero flows).
  Success: a code step builds the response, then Stop Execution with `statusCode` 200, `contentType`
  `application/json`, `jsonBody` = a reference to that step. The response is `{ id, tranId }`. Both callers read it:
  the router downloads the last step's result (`decoded.data`), and Invoke Flow returns the callee's response.
  Failures still **throw** (the router sees `executionResult.error`). The router also accepts a 200 body with an
  `error` key (plus optional `ignoreCallback`), which Xero uses for its skips.
  - **The Stop Execution step's name matters:** the router sets `entityType` to `account` when the last step's name
    contains "account" (case-insensitive), else `invoice`. Account flow: "Return Account Response". Invoice flow:
    "Return Invoice Response".
  - UNVERIFIED: that a Stop Execution step's stored result holds `jsonBody` as its `data`. Inferred from Xero, whose
    callers read the callee's `jsonBody` (a ContactID) as the Invoke Flow result. Check one execution's step output.
- **"Get X" getter steps** (DealHub team pattern, adopted 2026-11-09): a small code step that returns ONE named value
  (payload, account, recipients), extracted, normalised and validated, so it shows in the execution log and later
  steps reference it. Never return `configVars` or a connection from one; no business logic (that's "Build X").
- **HTTP client (ADR 0005):** `fetch` in code steps now; ReadMe's generated `@api/rillet` SDK inside the custom
  connector later, wrapped by our retry/429/pagination/error-mapping code.
- **HTTP calls:** prefer code steps with `fetch` plus the shared helper (retry on 429 with backoff, Idempotency-Key, version header)
  over many raw HTTP component steps. That gives fewer steps and one place to handle rate limits. Alternative: a Rillet custom connector (code, outside low-code).

## 7. Configuration
| Config var | Type | Visibility | Purpose |
|---|---|---|---|
| Rillet Connection (API key + environment) | connection | `DECISION NEEDED`: customer vs org-managed | Auth + base URL |
| `RILLET_ENVIRONMENT` | picklist (`Sandbox`, `Production`; default `Sandbox`) | customer | Picks the Rillet host; no URL is typed (adopted 2026-11-10, replaces `RILLET_API_BASE_URL`) |
| Rillet API Version | string | org | Pin `X-Rillet-API-Version` |
| Dealhub Billy Connection | connection (scoped) | hidden | Subskribe platform, as in the Xero integration (old DealHub platform is deprecated; see Q12) |
| Field mappings (account, invoice, lines, credit memo) | jsonForm | customer | As in NetSuite integration |
| Error email recipients (support / client) | string | org / customer | As in NetSuite integration |
| Rillet SKU Field | string (default `DealHub SKU`) | customer | Name of the Rillet product custom field holding the DealHub SKU (product mapping, 2026-12-08; replaces "Rillet Product Id") |
| Entity Subsidiary Mapping | jsonForm (page "Subsidiaries"; the rillet component's `subsidiaryMapping`, v23) | customer | Rows DealHub entity (typed) → Rillet subsidiary (dropdown) → DealHub Bank Account (typed, inbound, temporary: Q22) → Rillet Bank Account (dropdown of active bank accounts, saved as `account_code`: Payment Sync's cash account). No default (PRD Story 1) |
| Payment Sync | picklist (`None` default, `Outbound (DealHub -> Rillet)`, `Inbound (Rillet -> DealHub)`) | org | The instance's one payment direction (design 2026-12-08; replaces the 2026-11-27 lever and its "As DealHub" default): nothing syncs until set on purpose; an unknown value fails. "As DealHub" returns once DealHub exposes the tenant's direction |
| Webhook Token (P1) | field of the Rillet Connection (`webhookToken`, password, rillet v11), not a config var | customer | the Rillet Webhook trigger's signature check; empty = every delivery rejected |

## 8. Non-functional
- Rillet rate limit: 600/min (prod), **100/min (sandbox)**. Invoice flows with many lines plus lookups must batch or cache lookups.
- Prismatic: 15 min per execution, 6 MB webhook payload, 64 MB persisted state (`docs/prismatic/low-code/README.md`).
- Volumes per day / peak: **unknown, ask the client**. Initial backfill of existing customers: `DECISION NEEDED`.

## 9. Errors and observability
Keep NetSuite behaviour: FAILURE callback with a cleaned message, plus email via `Report Error`. Add: log the Rillet
RFC 9457 `type`/`detail` in `erpSyncMessage`.

## 10. Test plan
- Rillet sandbox org with API access, and a DealHub stage tenant.
- Capture real DealHub payloads for each event (Prismatic listening mode / `prism integrations flows listen`),
  sanitize into `integrations/rillet/fixtures/`.
- Scenarios: new customer, existing customer, invoice with multiple lines/taxes, unknown SKU, duplicate event,
  cancel after create, Rillet 429, Rillet 4xx validation error, DealHub callback failure.

## 11. Open questions and decisions
| # | Question | Owner | Status |
|---|---|---|---|
| 1 | Invoices vs contracts in Rillet? **Answered (PRD Story 8):** invoices, recorded in Rillet's mode for invoices "issued by another system" (DealHub number kept, Rillet does not number or send); contracts / Rillet-issued invoices out of scope | Client accounting | answered (PRD) |
| 2 | Cancellation semantics in Rillet? **Answered (PRD Story 8):** no update and no void of a posted invoice in this PRD; void is a separate PRD | Client accounting | answered (PRD) |
| 3 | Which DealHub events exist, and are their names configurable? **Partly answered:** `EventType` = target flow name (router); Invoice Posted known from the sample. Missing: the account event (see Q15) | DealHub config owner | partly answered |
| 4 | Rillet → DealHub direction in scope? **Answered (PRD Story 12):** yes, inbound payments recorded in Rillet are applied to DealHub invoices (polling, optional webhook) | Client | answered (PRD) |
| 5 | Where to store DealHub ids in Rillet? **Answered (PRD Story 2, 8, 9):** an external reference per object (account, invoice, line), its type selected in the wizard and existing in Rillet; metadata only for mapped custom fields | Us | answered (PRD) |
| 6 | Customer matching rule for pre-existing Rillet customers | Client | open |
| 7 | Multi-subsidiary? Currencies? Tax engine? **Answered (PRD + DealHub 2026-11-09):** entity → subsidiary mapping, several entities in one Rillet org (not several orgs); currency mapped once per invoice (exchange rate "to confirm" in the PRD); tax sent as an amount, not a code, Rillet's tax provider does not recalculate | Client accounting | answered |
| 8 | Who owns the Rillet API key? **Answered (PRD Story 1):** the admin enters environment and key in the wizard, so customer-provided. Connection type (integration-scoped vs customer, centrally managed) is ours to choose | Client / us | answered (PRD) |
| 9 | Volumes and initial backfill | Client | open |
| 10 | **Product resolution: table-first or convention-first?** **Answered (client, 2026-12-08: "Yes custom field is ok"):** convention, NetSuite/Xero style: the line's DealHub product `sku` is matched to a product-only Rillet custom field (config var "Rillet SKU Field", default `DealHub SKU`); new SKUs are added to the field by the integration; no table. "Not synced" charges and charge-level mapping left out this round. Design `docs/superpowers/specs/2026-12-08-rillet-product-mapping-design.md`. Was: The PRD asks for a charge → product table (then by SKU). NetSuite, Sage and Xero keep no table: the line SKU must equal the ERP item code. Rillet can do the same by listing products and matching the SKU on `name` or an external reference, with the table kept only for exceptions (Not synced, non-conforming charges) | DealHub (product) | answered |
| 11 | Can DealHub list mapping **values** (entity ids, charge ids, SKUs) for wizard dropdowns? `/prismatic/schema` lists field names only. Also: Xero calls it with no auth header, only `tenantId`; is that intended? **Entities (call with the client's developer, 2026-12-02):** DealHub added `GET /entities`; details pending (path, signing, response fields, per tenant, `dealhub-billy` action or data source). Would turn the wizard's entity column into a dropdown. | DealHub (engineering) | partly answered (entities) |
| 12 | Which DealHub connection does Rillet use? **Answered (maintainer, 2026-11-10):** the old DealHub platform is being deprecated and new integrations use Subskribe, so **"Dealhub Billy Connection" + `dealhub-billy`**, as in Xero. Still to ask: which `dealhub-billy` version, and does it have actions beyond `dealhubCallback` (get account, create payment for Story 11)? Is Xero's Invoice Posted calling `dealhub-billing` v16 with the Billy connection intended? **From the source (2026-11-12):** `dealhub-billy` has `dealhubCallback`, `getAccount` and `createPayment` (`POST /createPaymentErp`, Story 11), plus three `/prismatic/schema` data sources; it signs every request with HMAC. The deployed version number is still unknown (`package.json` says 0.0.1) | DealHub (engineering) | answered (sub-questions open) |
| 13 | Dimensions (Rillet `fields`) on customers and items: in scope, and fed from which DealHub fields? (PRD Open Items) | DealHub / client accounting | open |
| 14 | **Flow endpoint security.** Every DealHub flow (NetSuite, Sage, Xero, Rillet) is "Secured by Customer (optional)", so with no keys set its URL is open. The router cannot call a secured flow: its Call Flow step sends no `Api-Key` header and its query fetches only `webhookUrl`. Fix in the router: also query `flowConfigs { apiKeys }` (documented field) and send `Api-Key`; then Rillet flows can be `customer_required`. Also: how is the router itself authenticated by Subskribe? **Partly answered (2026-11-12):** by HMAC (`hash/hmacWebhookTrigger`, sha256, `X-Prismatic-Signature`). The router still calls flows with no key, so the fix above stands | DealHub (engineering, router owner) | open |
| 15 | **The account event:** a sample payload and its `EventType` (= the account flow name the router calls). **Partly answered (DealHub repo, 2026-11-12):** NetSuite Subskribe's account flow is reached directly (body `customerExternalId, account, billingContact, shippingContact, entity, encodedId, id`) or invoked from Invoice Posted when the account is missing. Still open: does Subskribe send an account event through the router at all, and with which `EventType`? | DealHub (engineering) | partly answered |
| 16 | Where do `accountSyncData` / `erpInternalId` come from? **Answered (DealHub repo, 2026-11-12):** Subskribe sends `dataPayload.accountSyncData` with the invoice: what DealHub stored from earlier ACCOUNT callbacks (`internalId`, `externalId`). NetSuite looks up by `erpInternalId` first, then by the validation field. Our Rillet sample lacks it; re-check the sample against the Subskribe shape. **Seen live (2026-11-18):** the second invoice carried `accountSyncData` { objectType ACCOUNT, objectId, erpExternalId, erpInternalId (= Rillet customer id), erpSyncStatus, erpSyncMessage, erpLastSyncDate } | DealHub (engineering) | answered |
| 17 | **Parent–child:** which payload fields carry parent and Liable? Does "supported" mean Rillet customer families, or only billing the liable account (PRD Story 8)? | DealHub (product) | open |
| 18 | Where does the source code live: host app webhook sender, routers, integrations, private components (`dealhub-billy`)? **Partly answered (2026-11-12):** Bitbucket `dealhubio/prismatic` holds the `dealhub-billy` source, the routers and every integration export (cloned to `external/prismatic`, see `docs/apps/dealhub-billy.md`). The host app's webhook sender is not there | DealHub (engineering) | partly answered |
| 19 | CPQ webhooks (Quote Won, …): is Quote Won the PRD's `ORDER_CREATED` source, is it in scope for Rillet, and do these webhooks go through the router? Which auth modes does the webhook screen offer? | DealHub (product / engineering) | open |
| 20 | The DaCodes generic OpenAPI wrapper: component key, source and version, to evaluate it for the Rillet connector (ADR 0005) | DaCodes team | open |
| 21 | **Rillet component (ADR 0006):** which org(s) do we publish to (DEV, production) and who publishes? Where does the source go (their repo: which base branch, `DealHub` or `master`, and which PR process)? Logo: can we use Rillet's brand mark? Marketplace listing name, description, icon and category for the integration. **Partly answered (client, 2026-11-13):** name "Rillet", description "Rillet Integration", icon = Rillet's mark (white R on purple, from rillet.com), applied to the component. Still open: orgs, publisher, repo process, category | DealHub (engineering / product) | partly answered |
| 22 | **Inbound payment bank account (DECISION NEEDED):** `syncPayment` requires `payment_bank_account_id` (400 "Payment bank account id cannot be blank.", 2026-11-24). PRD Story 12 creates the DealHub payment "with the fields the admin mapped" but lists none; Story 11 maps the outbound Rillet cash account (constant or by provider/type, no default, `CASH_ACCOUNT_NOT_MAPPED`). Xero sends no bank account (`payment_bank_account_id` commented out in Process Webhook). Tenant default on DealHub's side, or a wizard mapping (constant, or by Rillet `account_code`)? Which value does the field expect: a DealHub id or the ERP's account id? **Trial (maintainer, 2026-11-24):** send the Rillet bank account id (the one bank account with the payment's `account_code`, rillet v12 List Bank Accounts) until DealHub answers. **Result (2026-11-24):** 409 "Payment bank account with id <Rillet bank account id> was not found or unique": DealHub doesn't know Rillet's id. "or unique" suggests a lookup by a non-key field (an ERP/external id on DealHub's bank accounts?): can a DealHub bank account carry the Rillet bank account id, or must we send a DealHub id (then a wizard mapping by `account_code`)? **Status (maintainer, 2026-11-25):** a DealHub feature flag decides whether payments require a bank account. DealHub decides (expected 2026-11-25) whether they want payments with a bank account; if they do, the client and we agree on the bank account id mapping. Meanwhile DealHub reportedly turned the flag off on the DealHub sandbox, as they did for Xero; a run without the field still got the 400 (2026-11-25), so the flag was still on then. **DealHub id test (maintainer, 2026-11-25):** `syncPayment` with a bank account id DealHub provided (`BANK-9FYFPGN`) worked: the field takes DealHub's own bank account id (format `BANK-…`), not Rillet's; the endpoint works. With the requirement on, the mapping is Rillet bank account (`account_code`) → DealHub `BANK-…` id. **Interim (maintainer, 2026-11-25):** the PRD's constant form (as Story 11's cash account: constant or lookup, wizard-mapped, no default): config var `DealHub Bank Account Id`, one DealHub bank account for every payment, sent when set, omitted when empty (Xero's way). The Rillet trial (List Bank Accounts, `bank_account_not_found`) is out of the flow; the action stays in rillet v12 for a lookup by `account_code` later (needs a key/value list config var, YAML UNVERIFIED). **DealHub's answer (2026-11-26, `stuff/bank-account.md`, git-ignored):** two RevHub flags, `paymentBankAccount` (bank accounts can be created) and `paymentWithBankAccount` (a payment MUST have an existing bank account). Bank accounts exist in both systems; each DealHub bank account's **External ID** holds the ERP's bank account code. Rillet inbound: `payment_bank_account_id` = that code ("Rillet Bank Account.X = DealHub bank account.ExternalID", X not named; they say the Bank Account Code); outbound: Rillet `account_code` = the DealHub bank account's code. Xero is matched the same way (Xero Bank Account.Code). DealHub isn't sure its API exposes bank accounts or that the invoice payload carries one. **Roadmap (client, 2026-11-30):** a DealHub List Bank Accounts endpoint is planned; the maintainer asked for it as a `dealhub-billy` action. With it, Update Invoice Payments can map each payment's Rillet `account_code` to the DealHub bank account whose External ID holds it, replacing the placeholder constant (`DealHub Bank Account Id`). **Outbound (DealHub → Rillet, decided 2026-12-08, design `2026-12-08-rillet-outbound-payments-design.md`):** the event carries no bank account, so Rillet's `account_code` comes from the Subsidiaries row's **Rillet Bank Account** (one per subsidiary, not per currency: a USD payment on the UK subsidiary goes to its GBP account; the maintainer's choice, approach A). | DealHub (product / engineering) | open (trial) |
| 23 | **Credit memos (NetSuite parity check, 2026-12-01):** NetSuite Subskribe handles DealHub's `Credit Memo Sync` and `Credit Memo Application Sync` events (#10, #11; code comments suggest they are recent). Do they apply to Rillet (Rillet has credit memos and their payments), and at which priority? Until a flow exists, the router would send them to the instance's first flow, which is Account Sync on DEV (API order, not YAML order; observed 2026-12-03) and fails. **Answer (DealHub's dev, 2026-12-09):** in scope; "just copy whatever Campfire does" (no PRD). Built that way (design `docs/superpowers/specs/2026-12-09-rillet-credit-memos-design.md`, arc 0009) | DealHub (product) | answered |
| 24 | **Callback message field:** NetSuite's Dealhub Callback writes the text into `payload.erpSyncMessage` (`#2 parseDealhubCallbackData`), ours into `payload.message` (`parse-callback.cjs`). Which field does DealHub show on the invoice and account? **Partly answered (2026-12-01):** the router sends only `message` (success: `"<flow> run SUCCESSFULLY."`; failure: the error), and DealHub showed it for INV-000001 (2026-11-18), so successes use `message`. NetSuite rewrites failures into `message` = the cleaned error and `erpSyncMessage` = `"<flow> execution FAILED, message: …"`; we send the full sentence in `message` only. Open: on failure, does DealHub show `erpSyncMessage` when present? Payments synced by `syncPayment` show an empty "ERP Synced Message" (no message field there; PAY-NFHEGMG0) **Decided (maintainer, 2026-12-01):** use `erpSyncMessage` (semantically right): failure as NetSuite (`message` = the error, `erpSyncMessage` = the flow sentence), success: `erpSyncMessage` = the router's message too. **Answered (2026-12-01, failure scenario on v16):** DealHub's "ERP Synced Message" shows `message` (the bare error, `MAPPING_INCOMPLETE: config var "Rillet Product Id" is empty.`), not `erpSyncMessage`; we keep sending both (NetSuite's split). Also: DealHub's "prismatic invoice sync" job showed Successful at once (09:20:34, the hand-off to Prismatic), though the sync failed: only the invoice's ERP Sync Status reflects the outcome | DealHub (engineering) / maintainer | answered |
| 25 | **Invoice reference prefix (PRD review, 2026-12-02):** `entityId` is the invoice number, not a generated id (ADR 0009 assumed one), so another source writing `CUSTOMER_CUSTOM` = `INV-…` in the same Rillet org would link us to the wrong invoice. Prefix (`dealhub:INV-…`) before production? Later it's a data migration. Outbox A1. **Second reason (2026-12-02):** if DealHub numbers invoices per legal entity, Find Invoice would link a UK `INV-000001` to the US one and report SUCCESS. Ask the client: one sequence across entities, or one per entity? Probed 2026-12-02: Rillet accepts the same external number in two subsidiaries, so only our reference (Find Invoice) collides, not Rillet. PRD: assumes numbers "Unique in the Rillet organization" (not enforced) and an admin-selected identifier (Story 1), but the event has no unique invoice id besides the number. **Client developer (2026-12-02):** each entity has its own sequence, "no duplicates", "as far as I know" (likely distinct prefixes per entity; `entity.invoiceConfigId` hints at per-entity invoice settings). **Confirmed by the developer (2026-12-02): the same number in two entities "cannot happen"** (mechanism not stated). NetSuite keys invoices by the bare number in one multi-subsidiary account too. Decision: keep the bare number; guard: an invoice found by number in another subsidiary than the entity's mapping fails loudly instead of being linked | DealHub (product) | answered (keep the bare number; prefix not needed) |
| 26 | **Uncleared payments (PRD review):** the PRD ingests cleared payments by default; we ingest uncleared ones too (clearing may not fire the webhook). Keep, or add the PRD's toggle (default off)? Outbox A2 | DealHub (product) | open |
| 27 | **Rillet's reason in DealHub's message (PRD review):** rejections reach DealHub as `Rillet POST /invoices failed: HTTP 400`; Rillet's `detail` is withheld on purpose (it can echo customer data). The PRD wants the reason. Outbox A3 | DealHub (product) | open |
| 28 | **Outbound overpayment (Phase 2):** the PRD allows balance + 1¢; Rillet refuses any overpayment. Cap at Rillet's amount due, or fail? Outbox A4 | DealHub (product) | open |
| 29 | **`Order Executed` → "Account Sync" (2026-12-03):** **Temporary (DealHub's developer, Slack, 2026-12-03):** the remap is a hack for all integrations; sales order execution will get its own flow and the remap is to be removed. DealHub's live router maps `Order Executed` (an `ACCOUNT` event sent when an order is executed) to the flow named **Account Sync**, by name. Our Account Sync is the Rillet → DealHub direction and takes `{ customerId }`, so the event fails and DealHub gets a FAILURE for the account (the invoice still creates the customer). DealHub owns the name for DealHub → ERP account events. **Decided (maintainer, 2026-12-03): rename ours to "Rillet Account Sync"** (done in `rillet.yml`, v22 pending). A placeholder "Account Sync" skips `Order Executed` meanwhile (`{ error, ignoreCallback: true }`: no callback on the DEV router). Open: build "Account Sync" for DealHub → Rillet (find or create the Rillet customer from DealHub's account, as Create Account Rillet does), contract per outbox C4. Outbox C4 | DealHub (product) + maintainer | open |

**Findings to report (other DealHub integrations, found while reviewing exports):**
- Credentials in step results: steps returning `{ data: configVars }` (Sage ×1, NetSuite ×2, Xero ×4) store connection secrets with every execution.
- Xero Report Error crashes for its 5 legacy callers (`dataPayload.invoice` with `dataPayload` undefined), and its email builder also returns `configVars`.
- Xero reads an undeclared `"Tenant Name"` config var, so every error email says "Unknown tenant" (Rillet uses `context.customer.name`).
- NetSuite "Get Look Up Entities": `.replace` crashes on non-string values; first of several matches taken silently; default table name typo `subsiadiary` in "Account Look Ups".
- Xero's schema data source calls `/prismatic/schema` with no auth header (also Q11).
- Get Recipients (NetSuite Subskribe, Xero) is `support.concat(client)` with no separator: with the default client value `"[]"` the last support address becomes `…[]`.
- Subskribe Generic Router: with no `EventType`, or no flow of that name, it posts the raw body to the instance's **first** flow, whatever that is (`flowConfigs.nodes.0`, API order: Account Sync on Rillet DEV, 2026-12-03). The HMAC secret is typed into the trigger in the export, and so are API keys in other exports (17 `possible-secret` findings across 11 exports in the DealHub repo).
- Subskribe Generic Router: success callbacks read `id`/`tranId` (NetSuite names) from the flow's last step, so other ERPs must return those keys.

## 12. Change log
- 2026-11-12: ADR 0006: a target-agnostic Rillet component, built in `components/rillet/` and moved to DealHub's repo later. Q21 added.
- 2026-11-12: DealHub repo read (`docs/apps/dealhub-billy.md`): Q16 answered; Q12, Q14, Q15, Q18 partly; findings list extended.
- 2026-10-30: Draft created from the NetSuite baseline and Rillet API research.
- 2026-11-09: Flows end with a Stop Execution step (§6); its name drives the router's `entityType`.
- 2026-11-09: HTTP client decided (ADR 0005).
- 2026-11-09: "Get X" getter steps adopted (§6); Report Error split into Get Recipients + Build Error Email.
- 2026-11-10: `RILLET_ENVIRONMENT` picklist replaces the free-text `RILLET_API_BASE_URL` (§7).
- 2026-11-10: Q1, 2, 4, 5, 7, 8 answered from the PRD; Q3 partly; Q15-20 added; findings to report listed under §11.
- 2026-11-10: Q12 answered: Subskribe platform, "Dealhub Billy Connection" (§7 updated).
- 2026-11-10: Open question 14 (flow endpoint security; the router sends no API key).
- 2026-11-10: Open questions 10-13 added (product resolution, DealHub value lists, DealHub connection, dimensions) after reviewing the mapping config of NetSuite, Sage and Xero.
- 2026-11-16: §4 idempotency corrected (query param on invoice proposals only, no header); find-before-create gap for held invoices (`DECISION NEEDED`).
- 2026-11-17: MVP scoped (spec `docs/superpowers/specs/2026-11-17-rillet-mvp-design.md`): new integration "Rillet" with Invoice Posted, Create Account Rillet, Dealhub Callback; fixed mapping. Invoices/lines reference `CUSTOMER_CUSTOM`, customers `dealhub` (ADR 0009). Build sheet: `README.md`.
- 2026-11-17: `rillet.yml` imported into DEV. Decided: idempotency key = DealHub invoice id (§4); customers are created with `send_invoices_automatically`/`send_payment_reminders` false. Open with DealHub: invoice `externalId` = number or id.
- 2026-11-18: Supervisor review applied: early returns (Stop Execution per case), customer lookup inside Invoice Posted, no step-id constants, comment lines stripped from the YAML, latest public components; idempotency UUID moved into `rillet` v6.
- 2026-11-18: Idempotency key: UUID v8 of `dealhub:invoice:<number>` (rillet v7) replaces the UUID v5 with a private namespace (v6). Rillet accepts any UUID version (checked in the sandbox).
- 2026-11-19: Invoice Posted loops over the invoice lines (Validate Line, Build Line), as DealHub's other integrations do; a bad line (no id, amount or quantity, or a non-numeric amount, tax or period date) stops with `400` `MAPPING_INCOMPLETE`. Same Rillet body for valid invoices. Design: `docs/superpowers/specs/2026-11-19-rillet-line-loop-design.md`.
- 2026-11-23: Arc 0007 Phase 1 built (design `docs/superpowers/specs/2026-11-23-rillet-payments-webhook-design.md`): flows "Rillet Webhook" (rillet v11 trigger verifies Rillet's signature) and "Update Invoice Payments" (FIFO, re-reads by invoice id, syncs SUCCESSFUL and UNCLEARED payments DealHub lacks). Webhook token moved into the Rillet Connection; no `X-Rillet-Id` dedup (§4).
- 2026-11-24: Q22 added (inbound payment bank account): `syncPayment` rejects payments without `payment_bank_account_id`; the PRD leaves the inbound mapping unspecified.
- 2026-11-24: Update Invoice Payments sends `payment_bank_account_id` = the Rillet bank account id (Q22 trial); a payment with no matching bank account fails alone (`bank_account_not_found`); a DealHub rejection logs DealHub's `message`.
- 2026-11-24: Q22 trial result: DealHub answers 409 "Payment bank account with id … was not found or unique" to the Rillet bank account id.
- 2026-11-25: Q22 status: the bank account requirement is a DealHub flag; DealHub decides whether to require it, then the mapping is agreed with the client; the flag reportedly off on the DealHub sandbox.
- 2026-11-25: Q22: `syncPayment` with a DealHub-provided bank account id (`BANK-9FYFPGN`) worked; the field expects DealHub's id.
- 2026-11-25: Q22: without `payment_bank_account_id` (designer edit), Rillet payment `01a212eb-…` → 400 "Payment bank account id cannot be blank.": the flag is still on for the DealHub sandbox.
- 2026-11-25: Q22 interim: config var `DealHub Bank Account Id` (constant, empty = not sent) replaces the Rillet bank account trial; List Bank Accounts leaves Update Invoice Payments.
- 2026-11-26: Rillet Connection lists its Webhook Token input (missing from the YAML since rillet v11, so hidden in the wizard and the Test Runner credentials).
- 2026-11-26: Q22: DealHub's instructions: match by bank account code; DealHub bank account External ID = the ERP code; inbound `payment_bank_account_id` = the code.
- 2026-11-26: Q22 test of DealHub's matching: instance config var `21110` (Test1's External ID set to `21110` by the maintainer) → 409 "Payment bank account with id 21110 was not found or unique" (Rillet payment `01a2182b-…`). `BANK-9FYFPGN` (DealHub's id) worked on 2026-11-25.
- 2026-11-26: Q22: setup confirmed by the maintainer: Test1 = `BANK-9FYFPGN`, Active, External ID `21110`. So `syncPayment` doesn't find the bank account by External ID (or another account shares `21110`, not checked): question to DealHub. Instance config var restored to `BANK-9FYFPGN`.
- 2026-11-26: `invoice_balance` = DealHub's balance before each payment (Rillet `total` − DealHub's payments − earlier missing ones), because `syncPayment` checks it; it was Rillet's `amount_due` + missing payments.
- 2026-11-27: Config var `Payment Sync` (org-only picklist, default `As DealHub`): Update Invoice Payments checks it first and stops at Return Switched Off when Rillet → DealHub is off. The PRD's read-only display of DealHub's direction in the wizard stays open (needs a DealHub endpoint).
- 2026-11-27: Payment Sync labels name the direction (maintainer): `Inbound only (Rillet -> DealHub)`, `Outbound only (DealHub -> Rillet)`. A picklist stores the label, so the old `Inbound only`/`Outbound only` are unknown values now: a run fails loudly until the instance is set again.
- 2026-11-30: Sync Payment re-reads DealHub's payments before each payment and computes `invoice_balance` then (Get Missing Payments no longer pre-computes it). Fixes a refused payment making every later one in the run fail (seen: 400 `invoice_balance cannot be negative`). A payment DealHub already has is skipped. One extra DealHub call per missing payment.
- 2026-12-01: Create Customer sends an Idempotency Key `dealhub:account:<accountId>` (rillet v17): two Invoice Posted runs for a new account at once get one Rillet customer instead of two. Rillet answers the concurrent duplicate 409; the client retries it and gets the first customer when both runs sent the same customer body. With different bodies (another billing contact on the second invoice) the 409 persists: that run fails after ~15 s of retries and a resync links it (sandbox, 2026-12-01). All rillet steps pin v17.
- 2026-12-01: Account Sync scaffolding (arc 0008): Rillet Webhook routes `CUSTOMER` / `UPDATED` to a new FIFO flow "Account Sync" (Get Customer, ours?, name); the DealHub update is a logged stub until DealHub has an endpoint. Payment events unchanged (branch renamed "Route Event"). All rillet steps pin v18.
- 2026-12-01: NetSuite Subskribe parity check: cancellation and lookups marked "P0, not in the MVP, not built" (they were listed as P0 though the MVP spec made them non-goals); credit memos added (Q23); callback message field (Q24); §6 corrected (Create Account Rillet sends its own ACCOUNT callback, as NetSuite).
- 2026-12-01: Dealhub Callback: `erpSyncMessage` carries the sync message (maintainer). Failure: `message` = the error alone, `erpSyncMessage` = `"<flow> execution FAILED, message: <error>"` (NetSuite's split); success: `erpSyncMessage` = the router's message.
- 2026-12-02: PRD review triaged: Q25–Q28 added; all open DealHub questions consolidated in `docs/outbox/2026-12-02-dealhub-questions.md`.
- 2026-12-02: Entity → subsidiary mapping (PRD Stories 1, 8): wizard table "Entity Subsidiary Mapping" (jsonForm, Rillet's legal entities in a dropdown), no default ("Rillet Subsidiary Id" removed), `SUBSIDIARY_NOT_MAPPED`; an invoice found by number in another subsidiary fails instead of being linked.
- 2026-12-02: The Entity Subsidiary Mapping form moved from a code data source in the YAML into the rillet component (data source `subsidiaryMapping`, rillet v20); same table and saved shape. All rillet steps pin v20.
- 2026-12-02: Invoice Posted follows the PRD: the customer by the ERP id DealHub holds first (gone from Rillet → `CUSTOMER_NOT_FOUND_IN_ERP`, no new customer), else by reference (found → ACCOUNT callback with the ids, as NetSuite); zero-total invoices are a success with nothing recorded, negative ones fail with `NEGATIVE_INVOICE_TOTAL`; lines need a quantity of zero or more (Rillet's spec allows zero for usage lines; a negative one stops with `VALIDATION_ERROR`) and both period dates or neither.
- 2026-12-03: Subsidiaries form (demo/dev): with the hidden config var "DealHub API Key", the DealHub entity is picked from DealHub's entities (`GET /entities`); without it, typed as before. The form is the integration's code again (the rillet component knows only Rillet). Same saved mapping.
- 2026-12-03: Flow "Account Sync" (Rillet → DealHub) renamed "Rillet Account Sync", kept in place with `renameAttributes`: DealHub's router sends `Order Executed` account events to a flow named "Account Sync" (Q29). Same steps and behavior.
- 2026-12-03: Placeholder flow "Account Sync": DealHub's `Order Executed` account events are skipped with `{ error, ignoreCallback: true }` (no callback on the DEV router) until DealHub → Rillet account sync is built (Q29).
- 2026-12-03: Flow "Account Sync" (DealHub → Rillet), NetSuite's way: called by DealHub's router (today `Order Executed`) and by Invoice Posted for every invoice; finds the customer by DealHub's ERP id, else by reference; creates it, or updates only what changed (name with name on invoice, billing address, email when Rillet has none); answers as NetSuite (`flowSyncMessage`, `syncSourceId`, `objectUpdatedOn`) and, for invoices, sends the ACCOUNT callback itself. Invoice Posted no longer finds the customer: a failed account sync stops the invoice. Create Account Rillet is no longer called. Placeholder removed.
- 2026-12-02: Account failures reach the DealHub account (PRD Stories 2, 14): Create Account Rillet sends a FAILURE ACCOUNT callback with a typed reason (`AUTH_FAILED`, `VALIDATION_ERROR`, `CUSTOMER_CREATE_FAILED`) instead of failing; Invoice Posted sends one when the linked Rillet customer is gone (`CUSTOMER_NOT_FOUND_IN_ERP`). A failed account callback is logged at error level; a failed router callback fails the Dealhub Callback run. Code steps keep only the personal data they use (the billing email and address, the account name).
- 2026-12-07: Update Invoice Payments skips an invoice DealHub doesn't know (getPaymentsByInvoiceInternalId HTTP 400: a Rillet-only invoice such as INV-TEST-1, or a payment before DealHub's callback linked the invoice): a warning with DealHub's `message`, the run ends at "Return Unknown Invoice" (200) instead of failing. Other DealHub errors still fail the run, now with DealHub's `message`.
- 2026-12-07: Q22, temporary (until DealHub turns its "bank account required" flag off): the DealHub bank account per subsidiary. The Subsidiaries rows take an optional DealHub Bank Account; Sync Payment uses the row of the Rillet invoice's subsidiary, else "DealHub Bank Account Id", else none. DealHub refuses a bank account of another entity ("Payment bank account entity does not match invoice entity", every UK payment until now).
- 2026-12-07: Flow "Rillet Payments Sync" (phase 1, on demand): runs Update Invoice Payments for every Rillet invoice whose payments changed after { since } (default the last 3 days), or for { invoiceIds }. Catches up payments the webhook missed (PRD Story 12 polling, without the schedule yet). Needs rillet v21 (List Payments Updated Since).
- 2026-12-07: Config var "DealHub Bank Account Id" removed: the Subsidiaries rows carry each subsidiary's DealHub bank account (Q22, temporary); a row without one sends no bank account. An instance upgraded from v29 or earlier needs the rows filled.
- 2026-12-08: Product mapping (Q10): each invoice line's Rillet product is the one active product carrying its DealHub SKU (line → plan → product `sku`) in the Rillet custom field named by config var "Rillet SKU Field" (default `DealHub SKU`), which replaces "Rillet Product Id". SKUs the field lacks are added to it (rillet v22 Add Field Values) and the invoice fails `PRODUCT_NOT_MAPPED` (every failing SKU, its lines and why) until an admin picks them on a product; Check Lines now checks every line before any Rillet call.
- 2026-12-08: Flow "Payment Sync" (placeholder): DealHub's outbound payment event is answered with `PAYMENT_SYNC_NOT_BUILT` (FAILURE) and calls nothing, so a real event can be captured before Phase 2 is designed (outbound only; bidirectional not needed, DealHub 2026-12-08).
- 2026-12-08: DealHub → Rillet payments (Phase 2, PRD Story 11; design `docs/superpowers/specs/2026-12-08-rillet-outbound-payments-design.md`): flow "Payment Sync" records a DealHub payment application on its Rillet invoice with the applied amount, its date and the subsidiary's Rillet Bank Account (new Subsidiaries column, from the rillet component's form v23); typed refusals before any write (`PAYMENT_SYNC_OFF`, `VALIDATION_ERROR`, `INVOICE_NOT_FOUND_IN_ERP`, `CURRENCY_MISMATCH`, `AMOUNT_MISMATCH`, `CASH_ACCOUNT_NOT_MAPPED`); a re-sent payment that no longer fits but is on the invoice is answered as recorded. "Payment Sync" is now the instance's one direction (None default / Outbound / Inbound). The Subsidiaries form comes from the component; DealHub entities are typed and the demo "DealHub API Key" is gone.
- 2026-12-09: Credit memos (Q23 answered: copy Campfire; arc 0009). "Credit Memo Sync" creates a posted DealHub memo in Rillet once: reference `dealhub` = the number (Rillet refuses `CUSTOMER_CUSTOM` on memos), keyed; products by "DealHub SKU" as invoices; memos with tax refused (`TAX_NOT_SUPPORTED`). "Credit Memo Application Sync" (FIFO) applies it to the invoice with Campfire's rules on Rillet's full-set endpoint: same amount already there = re-send, otherwise it must fit both balances (`BALANCE_MISMATCH`); only `CREDIT` (an unapply is refused). rillet v26.
