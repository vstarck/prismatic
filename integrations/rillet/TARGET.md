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
| Environments | DealHub stage (connection "Dealhub Billing Connection Stage") | `sandbox.api.rillet.com` / `api.rillet.com`. **API access must be enabled by Rillet** |
| Limits | Unknown | 600 req/min (prod), 100 req/min (sandbox). Pages up to 100 |
| Events | Posts `{eventType, entity, entityId, …}` to our router | Webhooks with HMAC (custom format). Max 5 per org |
| Prismatic connector | Private custom component (exists) | **None**: HTTP/code steps (or new custom connector) |

## 3. Scope: entity matrix (draft = NetSuite parity, plus Rillet questions)
| Entity | Direction | Trigger | Operations | Source of truth | Priority | NetSuite baseline flow |
|---|---|---|---|---|---|---|
| Customer | DealHub → Rillet | DealHub event (customer account) | create (+ update? `DECISION NEEDED`) | DealHub | P0 | `Create Customer Account NS` |
| Invoice (+ lines) | DealHub → Rillet | DealHub event `Invoice Created` | create; upsert customer first | DealHub | P0 | `Invoice Created` |
| Invoice cancellation | DealHub → Rillet | DealHub event `Invoice Cancelled` | credit memo + apply (NetSuite way) **or** delete/void in Rillet | DealHub | P0 | `Invoice Cancelled` |
| Sync status | Rillet → DealHub (callback) | end of each flow | SUCCESS/FAILURE + ids | — | P0 | `Dealhub Callback` |
| Lookups (items/SKUs, tax codes, subsidiaries) | Rillet read | inside flows | read/validate | Rillet | P0 | `Get Look Up Entities` |
| Payments / invoice status | Rillet → DealHub | Rillet webhook `invoice-payment-updated` | update DealHub | Rillet | **P1?** `DECISION NEEDED` | — (new) |
| Contracts | DealHub → Rillet | ? | ? | ? | **`DECISION NEEDED`** (see §11 Q1) | — (new) |

Out of scope (proposed): bills, vendors, journal entries, reports, bank.

## 4. Identity, matching and idempotency
- **DealHub → Rillet ids:** keep NetSuite's contract. Callback `erpInternalId` = Rillet id, `erpExtId` = Rillet
  human-readable number (invoice number?, UNVERIFIED field name).
- **Rillet ← DealHub ids:** store DealHub `entityId` on the Rillet record via **metadata** or an **external
  reference type**. `DECISION NEEDED` after reading both endpoint schemas. This is what makes "match existing" and dedup possible.
- **Matching existing customers:** NetSuite used a configurable "Account Validation Field" (picklist). Equivalent for Rillet: `DECISION NEEDED`.
- **Idempotency:** send `Idempotency-Key` on every Rillet POST, derived from the DealHub event (e.g. `<entity>:<entityId>:<eventType>`). Rillet keeps it 24 h.
- **Rillet webhooks:** dedup on `X-Rillet-Id`.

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
| Dealhub Callback | cross-flow | — | reuse as is. **Only the router calls it** (single callback path; NetSuite's customer flow also called it directly) |
| Report Error | cross-flow | — | reuse as is (SendGrid) |
| Rillet Router (P1) | Rillet webhook | async | verify HMAC in code → dedup `X-Rillet-Id` → route on entity/event |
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
- **HTTP calls:** prefer code steps with `fetch` plus the shared helper (retry on 429 with backoff, Idempotency-Key, version header)
  over many raw HTTP component steps. That gives fewer steps and one place to handle rate limits. Alternative: a Rillet custom connector (code, outside low-code).

## 7. Configuration
| Config var | Type | Visibility | Purpose |
|---|---|---|---|
| Rillet Connection (API key + environment) | connection | `DECISION NEEDED`: customer vs org-managed | Auth + base URL |
| Rillet API Version | string | org | Pin `X-Rillet-API-Version` |
| Dealhub Billing Connection | connection (scoped) | hidden | Same as NetSuite integration |
| Field mappings (account, invoice, lines, credit memo) | jsonForm | customer | As in NetSuite integration |
| Error email recipients (support / client) | string | org / customer | As in NetSuite integration |
| Rillet Webhook Token (P1) | string (secret) | org | HMAC verification |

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
| 1 | **Invoices vs contracts in Rillet:** push standalone invoices (NetSuite parity), or push contracts and let Rillet generate the invoice schedule (Rillet's native rev-rec model)? This changes the whole design | Client accounting | open |
| 2 | Cancellation semantics in Rillet: credit memo + apply, or delete/void? | Client accounting | open |
| 3 | Which DealHub events exist, and are their names configurable? | DealHub config owner | open |
| 4 | Rillet → DealHub direction (payments, status) in scope? | Client | open |
| 5 | Where to store DealHub ids in Rillet: metadata vs external reference type | Us (after sandbox) | open |
| 6 | Customer matching rule for pre-existing Rillet customers | Client | open |
| 7 | Multi-subsidiary? Currencies? Tax engine? | Client accounting | open |
| 8 | Who owns the Rillet API key (customer-provided connection vs org-managed)? | Client / us | open |
| 9 | Volumes and initial backfill | Client | open |

## 12. Change log
- 2026-10-30: Draft created from the NetSuite baseline and Rillet API research.
