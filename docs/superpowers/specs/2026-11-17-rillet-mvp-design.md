# Rillet integration MVP: design

- Date: 2026-11-17 · Arc: 0005 · Status: approved (maintainer, 2026-11-17)
- Inputs: `integrations/rillet/TARGET.md`, DealHub PRD (`stuff/integration.pdf`, Stories 2 and 8), Xero export
  (`external/prismatic/integrations/xero/xero-export.yml`), Subskribe router (`examples/dealhub-dev/subskribe-generic-router-export.yml`),
  `docs/apps/dealhub-billy.md`, `docs/apps/rillet.md`.

## 1. Intent
Get a "Rillet" integration that DealHub can publish in its embedded marketplace and test end to end
(Subskribe → router → our flows → Rillet → callback → DealHub), as early as possible. Real payloads from that test then
drive the rest of the PRD (mapping wizard, resync, payments, errors).

## 2. Goals, non-goals, anti-goals
**Goals**
- Flows `Invoice Posted`, the account flow and `Dealhub Callback` work on the happy path.
- A **new** integration "Rillet", built in DealHub's DEV org ("DealHub - EU - Dev", eu-west-2) and tested there with
  mocked payloads (maintainer, 2026-11-17).
- Handed to DealHub: they publish it in their embedded marketplace, deploy it to a test tenant and run the end-to-end
  test (maintainer: DealHub owns that part). Success there = DealHub shows SUCCESS with ERP ids on the invoice and the account.

**Non-goals (later)**
- The PRD's mapping wizard (JSON forms, data sources, lookups). Mapping is fixed in code (option A, maintainer 2026-11-17).
- Typed failure reasons, Report Error emails, Get Look Up Entities, resync, Update in ERP, "Do not overwrite".
- Customer update (Story 3), parent/child and liability, multi-entity → subsidiary mapping, product mapping.
- Payments (Stories 11–13), Rillet webhooks, invoice approval proposals (`202`), zero/negative totals, cancellation.

**Anti-goals**
- Duplicates in Rillet: a re-sent event must not create a second customer or invoice (find before create).
- PII or secrets in git, logs or error messages: no `debug` inputs, sanitized fixtures only.
- Writing to a production Rillet org or a real DealHub customer.

## 3. Constraints (found, with sources)
| Constraint | Source |
|---|---|
| The router calls the flow whose **name = `EventType`**, waits 100 s, reads the **last-finishing step's** result, then posts it to the instance's flow named exactly **`Dealhub Callback`** | router `buildDealhubcallbackWebhookQuery`, `getFlowResponse`; `docs/apps/dealhub-billy.md` |
| SUCCESS reads `results.id` → `internalId`, `results.tranId` → `externalId`. An execution `error` → FAILURE | same |
| Entity type = `account` if the last step's **name** contains "account", else `invoice` | same |
| The router calls back for the routed flow only. An account created inside Invoice Posted needs its **own** ACCOUNT callback (Xero's Create Account calls `dealhub-billy/dealhubCallback`, entity `ACCOUNT`, entityId = DealHub account id) | Xero flow #5 steps `buildCallbackPayload`, `dealhubCallback` |
| Invoke Flow returns the callee's result only if the callee is synchronous (~30 s cap) | TARGET §6 |
| Rillet "issued by another system" = `scope: REVENUE_RECOGNITION_ONLY`: required `customer_id`, `invoice_date`, `invoice_number`, `items`, `external_references`. Items: `product_id`, `description`, `quantity`, `total_amount`, `external_references`; optional `tax_amount`, `revenue.period` | `docs/apps/rillet.md` → Invoices; PRD Story 8 |
| The invoice has no top-level currency, but every amount (`total_amount`, `tax_amount`) is a `RoundedMonetaryAmount` object with `amount` (string) and `currency` | OpenAPI `CreateRevenueRecognitionOnlyInvoiceItemRequest` (builder check, 2026-11-17) |
| Subskribe dates are **Unix timestamps** (seconds), not date strings. The sample's period ends at the same time of day as it starts (looks exclusive) | `stuff/invoice-event.json` |
| Tax looked counted twice on a sandbox invoice that had both invoice- and item-level `tax_amount` | log 2026-11-16 |
| No idempotency on customer/invoice create (only approval proposals): find by external reference first | TARGET §4 |
| Customers: org-wide type `dealhub` (must exist before use; an unknown type makes a find return "not found"). **Invoices and lines: exactly one reference of type `CUSTOMER_CUSTOM`** (Rillet rejects other types and a second reference on `REVENUE_RECOGNITION_ONLY` invoices; amended 2026-11-17) | ADR 0009 |
| The `rillet` component lives only in DealHub's DEV org, so the integration is built there | `components/rillet/published/dev.json` |
| Sandbox writes are approved per action. Create Customer: approved. **Create Invoice: needs approval** | facts |

## 4. Approaches
Mapping (the decision that shapes the build):
- **A. Fixed mapping in code steps.** Fastest to an end-to-end run. Rework later for the wizard. **Chosen** (maintainer, 2026-11-17).
- B. Xero-style JSON-form mapping pages now. Closer to the PRD, but several data sources and validation before the first run.

Account flow wiring (my call, from the constraints above):
- **Invoice Posted always invokes the account flow** (find-or-create), the way Xero invokes "Create Account Xero". One
  path, and one invoice event tests both flows. Chosen.
- Invoice Posted finds the customer itself and invokes the account flow only when it's missing. Saves one call, but
  duplicates the find, and a found account never gets its ACCOUNT callback.

## 5. Design

### 5.1 Flows
**Invoice Posted** (webhook trigger, asynchronous; name = `EventType` "Invoice Posted", as in Xero and NetSuite Subskribe)
1. Get Payload: `body.data` → `{ dataPayload, account, entityId, entity, customerExternalId }`. Returns the invoice, the account, the DealHub ids.
2. Invoke Flow → account flow, with `{ id: account.id, encodedId: account.id, account, billingContact, shippingContact, customerExternalId }`
   (the shape Xero's `buildCreateAccountPayload` sends). Takes the Rillet customer id from its result.
3. Find Invoice by External Reference (`CUSTOMER_CUSTOM`, DealHub invoice id; ADR 0009). Found → skip to 6 with that invoice.
4. Build Invoice (code): the request body below.
5. Create Invoice (component, new).
6. Build Invoice Response (code) → Stop Execution **"Return Invoice Response"**: `{ id: <Rillet invoice id>, tranId: <DealHub invoice number> }`.

**Account flow** **"Create Account Rillet"** (webhook trigger, **synchronous**)
1. Get Account Input: from `body.data` (both the invoke shape above and NetSuite's direct shape).
2. Find Customer by External Reference (`dealhub`, DealHub account id). Found → skip to 5.
3. Build Customer (code): request body below.
4. Create Customer (component, live).
5. ACCOUNT callback: `dealhub-billy/dealhubCallback`, entity `ACCOUNT`, entityId = DealHub account id,
   `{ customerExternalId, status: SUCCESS, internalId: <Rillet customer id>, externalId: <DealHub account id>, message }`.
   Rillet customers have no number (Xero sends `ContactNumber`), so `externalId` = the identifier value, as the PRD
   specifies for invoices (my call).
   No `debugInput`.
6. Build Account Response (code) → Stop Execution **"Return Account Response"**: `{ id, tranId }` (same ids).

**Dealhub Callback** (cross-flow trigger, reached through its webhook URL; name fixed by the router)
- Port Xero flow #8 (`cleanMessage`, `parseDealhubCallbackData`, `dealhub-billy/dealhubCallback`). Remove
  Xero-specific message cleaning; keep the shape the router posts:
  `{ payload: { customerExternalId, status, message | internalId, externalId }, entityId, entity, flowName, status, entityType }`.

Every flow ends with a Stop Execution step (TARGET §6 convention).

### 5.2 Fixed mapping (option A)
Customer (`POST /customers`):
| Rillet | From |
|---|---|
| `name` | `account.name` |
| `external_references` | `[{ type: <ref type>, id: account.id }]` |
| `billing_addresses[0]` | `invoice.billingContact.address`: `streetAddressLine1` → line 1, `city`, `zipcode` → postal code, `country` → country code, `state` (US). Omitted when street, city, postal code or country is missing |
| `emails[0]` | `billingContact.email`, type `MAIN_SENDER`. Omitted when empty |
| `send_invoices_automatically`, `send_payment_reminders` | `false` (amended 2026-11-17, maintainer: unverified whether Rillet emails these customers; DealHub owns invoicing) |
| online-payment flag | not sent (Rillet default) |

Invoice (`POST /invoices`, `scope: REVENUE_RECOGNITION_ONLY`):
| Rillet | From |
|---|---|
| `customer_id` | account flow result |
| `subsidiary_id` | config var (one subsidiary for every invoice) |
| `invoice_number` | `invoice.invoiceNumber` |
| `invoice_date` / `due_date` | `invoice.invoiceDate` / `invoice.dueDate`: Unix seconds at the tenant's local midnight → date of the nearest UTC midnight (correct for offsets within ±12 h; amended 2026-11-17 after review: plain UTC shifted EU dates a day early) |
| `external_references` | `[{ type: "CUSTOMER_CUSTOM", id: entityId }]` (ADR 0009) |
| `tax_amount` | **not sent** (line level only; avoids the suspected double count) |
| item `product_id` | config var (one product for every line) |
| item `description` | the charge's `displayName`/`name` from `dataPayload.plans`, else the line number |
| item `quantity` | `quantity` |
| item `total_amount` | `{ amount: String(amount), currency: invoice.currency }`; `amount` is the post-discount line amount, ex tax (UNVERIFIED: check against `listAmount`/`discountAmount` on a real payload) |
| item `tax_amount` | `{ amount: String(taxAmount), currency: invoice.currency }` |
| item `revenue.period` | `periodStartDate` → `periodEndDate` − 1 day, never before the start, dates as above (my call: treat DealHub's end as exclusive, Rillet's as inclusive; check on the end-to-end run) |
| item `external_references` | `[{ type: "CUSTOMER_CUSTOM", id: invoiceItems[].id }]` (ADR 0009) |

Date formats Rillet expects are taken from the OpenAPI schemas during planning.

### 5.3 Config vars
| Var | Type | Visibility | Notes |
|---|---|---|---|
| Rillet Connection | connection (`rillet` component) | customer | TARGET §7 decision still open; customer-level for the MVP |
| Dealhub Billy Connection | connection (`dealhub-billy`) | hidden, scoped | as in Xero |
| External Reference Type | string, default `dealhub` | org | customers only; created in Rillet by hand for the MVP. Invoices use the constant `CUSTOMER_CUSTOM` (ADR 0009) |
| Rillet Subsidiary Id | string | customer | one subsidiary for all invoices |
| Rillet Product Id | string | customer | one product for all lines |

### 5.4 Component (`rillet`, DealHub repo, branch `DEV-51920`)
- New: **Create Invoice** (`POST /invoices?idempotency_key` optional; returns the invoice on `200`; a `202`
  proposal returns `{ held: true, proposal }` rather than an invoice, and the flow treats it as out of MVP scope).
  Same pattern as Create Customer (body as JSON). Needs the maintainer's sandbox-write approval and one opt-in live run.
- Published as v5 through the builder (`check`, publish to DEV, status, record).
- Live already: Find Customer, Create Customer, Find Invoice.

### 5.5 Where the work lives
- Code step sources: `integrations/rillet/steps/*.cjs` (source of truth, pasted into the designer), with unit tests
  against a sanitized fixture built from `stuff/invoice-event.json`.
- A **new** integration "Rillet" (maintainer, 2026-11-17), category "Accounting & Finance" as Xero (my call; Q21 open),
  built in the designer in DealHub's DEV org, then exported to `integrations/rillet/` (`iview check`, secret scan, no
  endpoint keys). "DEV – Rillet" stays as it is (scratchpad, never deployed to a DealHub test customer). The Nov 9 fetch-based steps (`create-customer.cjs`, `create-invoice.cjs`,
  `find-customer.cjs`, …) are replaced by component steps or deleted.
- DealHub repo: the component only. Committing the integration export there is a later request.

## 6. Test plan
1. Unit: code steps against the fixture (Get Payload, Build Customer, Build Invoice, responses, callback payload).
2. Component: offline tests and one approved live Create Invoice run in the Rillet sandbox.
3. Mocked runs in the designer of the new integration (test runs need no deployment; my call, so the flows aren't
   duplicated in "DEV – Rillet"): fixture as the trigger payload, real Rillet sandbox behind it. Account flow alone, then
   Invoice Posted, then Dealhub Callback with the payload the router would post. Re-run the same payload: no new customer
   or invoice. The `dealhubCallback` steps are `onError: ignore` (as in Xero), so runs without a working Billy connection
   still finish; the callback itself is proven only by DealHub's end-to-end test.
4. Mock data: Subskribe payloads from the maintainer when the fixture isn't enough (a real Invoice Posted with
   `accountSyncData`, an account event if one exists); Rillet responses from the sandbox (reads, and approved writes).
5. Hand-off to DealHub for the end-to-end test, with a checklist: only the Rillet instance live on the test customer
   (the router fans each event out to every live instance, and each instance's callback overwrites DealHub's status),
   the scoped "Dealhub Billy Connection" set for that customer, the Rillet connection and config vars filled, the
   `dealhub` reference type present in their Rillet org. Their real payload, sanitized, becomes the new fixture.

## 7. Prerequisites and approvals
- Maintainer approvals: sandbox write for Create Invoice; publishing component v5; creating the integration in
  DealHub DEV and publishing its versions there.
- Rillet sandbox: subsidiary id and product id for the config vars.
- DealHub (after hand-off, not blocking the build): marketplace publish, a Subskribe test tenant and its Prismatic
  customer (`externalId` = `CustomerExternalId`), the instance and its connections.
- `dealhub-billy` has no component card yet: generate it (`npm run cards`) from the Xero export before writing its steps.

## 8. Open and left to the builder
- **Open (DealHub):** whether Subskribe sends an account event through the router (Q15). With the proposed wiring the MVP doesn't depend on it.
- **UNVERIFIED, checked during the build:** the timezone of Subskribe timestamps and whether period ends are exclusive; `amount` vs list/discount amounts; whether the
  router's 100 s sleep is long enough for Invoice Posted (2 invokes + 2–3 Rillet calls should take seconds).
- **Builder's call:** step names other than the two Stop Execution names; code-step split; fixture sanitizing.
