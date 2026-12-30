# DealHub Billy (Subskribe) ⇄ ERP contract

> **Source:** DealHub's own Prismatic repo, cloned read-only into `external/prismatic` (git-ignored; branch
> `DealHub`, `a3be880`, read 2026-11-12). Reverse-engineered from the `dealhub-billing/` component source and the
> exports `integrations/subskribe generic router/…` and `integrations/netsuite subskribe/ns-billy-export.yml`
> (Version 40, last changed 2026-10-21). This is the platform new integrations use (Rillet included, TARGET Q12).
> `dealhub.md` describes the **old** platform (Generic Router + `dealhub-billing`).

## Repo layout (`external/prismatic`)

| Path | What it is |
|---|---|
| `dealhub-billing/` | Source of the private component **`dealhub-billy`** (folder name is historical). Spectral 9.0.4, TypeScript, `package.json` version 0.0.1 |
| `integrations/<name>/*.yml` | One export per integration, committed per ticket (`DEV-xxxxx: …`). NetSuite has 5 variants: `netsuite subskribe` (Billy, current), `netsuite` (Billy, older), `netsuite v1` (old platform, current), `netsuite old`, `netsuite_obsolete` |
| `integrations/*/source/flows/…` | Loose JS copies of some code steps (QuickBooks, Stripe, HubSpot, NetSuite obsolete). Not used by the exports |

Other integrations there: Xero (+ webhooks), QuickBooks (+ native, webhooks), Sage, Stripe, HubSpot (+ native),
Infraspeak, custom events (+ router), Generic Router (old platform), Subskribe Generic Router.

## Component `dealhub-billy`

- **Connection** `billingToken` ("DealHub Billy Connection."): `baseUrl`, `secretKey`, `tenantId`. `tenantId` is
  declared but no action or data source reads it; the payment endpoints' code steps do (see *ERP payments*).
- **Auth to DealHub = HMAC, not a bearer token.** Every request carries
  `X-Prismatic-Timestamp` (Unix seconds) and `X-Prismatic-Signature` = hex HMAC-SHA256(`secretKey`,
  `timestamp + "." + JSON.stringify(body)`); an empty body signs `timestamp + "."`. Source: `src/client.ts`,
  `src/util/hmac.ts` (commits DEV-45914, DEV-46564).
- **Actions**

  | Action | Request | Notes |
  |---|---|---|
  | `dealhubCallback` | `PATCH /prismatic/callback/{entity}/{entityId}`, body = `entityData` | `customerExternalId` input is required but unused. It signs twice (client wrapper + explicit headers, same values) |
  | `getAccount` | `GET /account?extId={extId}` | Returns the old-style `ResultObjects[]` envelope (`src/types/models/account.ts`) |
  | `createPayment` | `POST /createPaymentErp`, body = `paymentData` | Example fields: `AccountId`, `PaymentToken`, `Amount`, `DueDate`, `Currency`, `bi_InvoiceID`, `Status` |

- **Data sources** (all `GET /prismatic/schema?entity=…`, HMAC-signed):
  `entitySchemaJsonFormDataSource` (Entity = INVOICE | ACCOUNT | PAYMENT → array of `{billingField, externalField}`),
  `entitySchemaPicklistDataSource` (same fields as a picklist), `invoiceLinesSchemaDataSource`
  (`InvoiceLines.items.properties` → `{billingField, netsuiteField}`). On a fetch error they log and return an
  empty enum, so a misconfigured connection shows an empty dropdown, not an error.
  Xero does not use them: it calls `/prismatic/schema?object=…&tenantId=…` from its own code, unsigned.

## Two components, one folder (history)

The `dealhub-billing/` folder has published two different components over time (`src/index.ts` key):

| Key | Auth | Where it lives | Used by (DEV org) |
|---|---|---|---|
| `dealhub-billing` (old platform) | `AppKey` + `AccessToken` headers | branch `dealhub-billing-component` (forked at `76f475e`, 2026-02-04; adds unmerged allowance, tenant-hierarchy and flat-price actions) | NetSuite v1, Sage, one Xero step (v15/16/21) |
| `dealhub-billy` (Subskribe) | HMAC | branch `DealHub` (renamed via `dealhub-billing-v2`, 2026-03/04) | Xero, NetSuite Subskribe (v5) |

`DealHub` is the main line (`master` stopped at 2025-04-16). The Jest tests on `DealHub` still build the old
connection (`userName`/`appKey`/`accessToken`) and are live HTTP tests, so they fail on `validateConnection` (no
`secretKey`). Nothing links a published version to a commit.

## Subskribe Generic Router (`subskribe-generic-router-export.yml`, 1 flow, 33 steps)

```
Subskribe ──POST (HMAC)──▶ Subskribe Generic Router
   1. hash/hmacWebhookTrigger: sha256, header X-Prismatic-Signature, secret typed into the trigger
   2. listCustomers(externalId = CustomerExternalId) → live instances of that customer
   3. if an instance is named "Webhooks": POST {payload, event} to its "Notify Event" flow
   4. for EACH live instance:
        EventType set → find the flow whose name == EventType
            found:  POST getPayload → that flow (no auth header, onError: ignore)
                    sleep 100 s → GraphQL executionResult → last step (latest endedAt) → download results (msgpack)
                    POST callback payload → the instance's "Dealhub Callback" flow
            not found: POST the raw body to the instance's FIRST flow   (⚠ any flow)
        EventType missing: POST the raw body to the instance's FIRST flow  (⚠ any flow)
```

⚠ **"FIRST flow" is `flowConfigs.nodes.0` from an unfiltered GraphQL query, not the YAML's first flow.** On the DEV
Rillet instance (v21) the API returns Account Sync, Rillet Webhook, Update Invoice Payments, Invoice Posted,
Create Account Rillet, Dealhub Callback, so unmatched events would land in **Account Sync**. What the order is based
on is UNVERIFIED. The fallback branch posts and stops: no wait, no callback to DealHub.
_(source: `prism graphql query` on the instance's `flowConfigs` + router `Get Webhook URL v3` step, 2026-12-03)_

**DealHub's developer (Slack, 2026-12-03):** a temporary hack for every integration on the router; sales order execution will get its own flow, and the remap should be removed. While testing account sync, order execution (also in Billy) triggered only Account Sync.

⚠ **The live router maps `Order Executed` → flow `Account Sync`** (hard-coded in "Get Flow Name" and "Build WebhookUrl
Query"), and checks whether the called flow is async ("Flow Type", "Flow Is Async?": an `executionId` in the response)
before the 100 s sleep. Both are in our export since the v40 re-export (2026-12-30). _(source: DEV Subskribe Generic
Router export v40, 2026-12-30; execution logs showing `flowConfigs(flow_Name: "Account Sync")`, 2026-12-03)_

⚠ **DEV differs:** the router exported from DealHub DEV (`examples/dealhub-dev/subskribe-generic-router-export.yml`) uses a plain `webhook-triggers` trigger, not the HMAC one, so the repo and DEV are out of sync on auth.

**Raw event** (`body.data`): `EventType` (= target **flow name**), `Payload` (object, must contain `account`),
`Id` (DealHub entity id), `Object` (entity type), `CustomerExternalId`.

**What the integration flow receives** (`body.data`): `{ dataPayload, account, entityId, entity, customerExternalId }`
- `dataPayload` = Subskribe's `Payload`. In NetSuite Subskribe's Invoice Posted it holds `invoice`, `account`,
  `entity` (the selling entity, used for the subsidiary) and **`accountSyncData`** (`erpInternalId`, `erpExtId`, …:
  what DealHub stored from earlier callbacks).
- ⚠ `entity` at the top level is the **object type** (`Object`), not the selling entity.

**What the router reads back** ("Get Flow Response", v40): for a **synchronous** flow, the HTTP answer (its `data`
if present); for an **async** one, after the 100 s sleep, the results of the last-finishing step (decoded msgpack, its
`data` if present), or `{ error }` when the execution failed. If that response has `error` → FAILURE, else SUCCESS
with `internalId: id`, `externalId: tranId` (NetSuite names); `ignoreCallback: true` → no callback.

**Callback payload** (v40) posted to the "Dealhub Callback" flow: `{ payload, entityId, entity, flowName, status }`,
`payload` = `{ customerExternalId, status, message, internalId, externalId, syncSourceId, objectUpdatedOn, eventType }`.
- SUCCESS `message`: the response's `flowSyncMessage`, else "`<flow>` run SUCCESSFULLY." ("Invoice `<tranId>` has been
  created." for Invoice Created).
- FAILURE `message`: the response's **`erpMessage ?? error.data.error`**, plus `testErrorMessage: error.message`.
  Every ERP flow (NetSuite, Campfire, Rillet) answers `{ error: "<text>" }`, where both read `undefined`: **the
  callback carries no message**. Seen live: DH-US0000000003's FAILURE (Invoice Posted, 2026-12-21 10:41Z) reached our
  Dealhub Callback as `{ customerExternalId, status: "FAILURE", objectUpdatedOn, eventType }` (decoded trigger result,
  2026-12-30). An `erpMessage` in the flow's answer is the only text the router passes on.
- `syncSourceId` / `objectUpdatedOn`: the response's, else the event's `SyncSourceId` / `dataPayload.account.updatedOn`
  (FAILURE only; that fallback throws if the payload has no `account`).
- `entityType` (last step's name contains "account") is still computed but no longer sent.

That flow (cross-flow trigger, reached through its webhook URL) cleans the error message (NetSuite
`o:errorDetails`), sets `erpSyncMessage = "<flow> execution FAILED, message: …"` on failure, and calls
`dealhubCallback(entity, entityId, payload)`.

Compared with the old platform (`dealhub.md`): same "EventType = flow name" coupling, but no "Integration Router"
middle flow (the router calls entity flows directly), a 100 s sleep instead of 40 s, and callback fields renamed
(`status/internalId/externalId/message` instead of `erpSyncStatus/erpInternalId/erpExtId/erpSyncMessage`).

## Invoice event: catalog and ERP ids (observed 2026-12-08, DH-UK0000000005 on the DEV instance)

- `dataPayload.products[<id>]`: `id`, `name`, `displayName`, `sku`, `externalId`, `entityIds`, `inUse`, `updatedOn`. No ERP
  field, even after the product's "ERP ID" (UI: System Product Attributes) was set: its `updatedOn` didn't change.
- The product's **"ERP ID" reaches the event as the charge's `erpId`** (`plans[<id>].charges[].erpId`); a charge without
  one has no `erpId` key. Invoice lines carry no ERP or item field.
- `dataPayload.entity.erpId`: the ERP id an admin set on the DealHub entity (here the Rillet UK subsidiary id).
- Editing a product attribute (e.g. ERP ID) in DealHub's UI means duplicating the catalog configuration, editing the copy
  and activating it (maintainer, 2026-12-08; rolled back the same day). Not a casual per-tenant setting.
- Product mapping in Xero and NetSuite Subskribe (exports, 2026-12-08): line → plan → product `sku` (NetSuite: the product
  field is a config var, default `sku`) matched to an ERP item field; neither reads a product's or charge's ERP id, nor
  writes product ids back to DealHub. ERP ids are used for accounts and invoices only (`erpInternalId`).
- **The invoice callback's result is not in the public API's `erpId`** (DH-US0000000002, 2026-12-21): DealHub's UI shows
  ERP Sync Status "Success", ERP Internal ID = the Rillet invoice id, ERP Last Sync Date and ERP Synced Message ("Invoice
  Posted run SUCCESSFULLY."), while `GET /invoices/{n}` answers `erpId: null`. Check sync state in the UI, not with that field.

## Account flow (NetSuite Subskribe "Create Customer Account NS", synchronous)

- Called two ways:
  1. Directly (it's a webhook flow). Body: `customerExternalId`, `account`, `billingContact`, `shippingContact`,
     `entity`, `encodedId`, `id`.
  2. From Invoice Posted via Invoke Flow, when the account isn't in NetSuite yet. Body:
     `{ id, encodedId, account, customerExternalId }` (no contacts, no entity).
  Subskribe does send account events through the router: `EventType: Order Executed`, `Object: ACCOUNT`, `Id` =
  the account id, `Payload` = `{ account, billingAddress, shippingAddress, entity }` (the selling entity, with
  `erpId`), sent when an order is executed. The router delivers it to the flow named **`Account Sync`** (see the
  mapping above), and reports that flow's result to DealHub as the account's sync status. _(source: DEV Generic
  Router execution and export, 2026-12-03, "UK Based Company")_
- Maps `account` fields with the "Account Field Mapping" JSON form. `customFields.<Name>` resolves against
  `account.customFields`, an object of `{name, value}`. `subsidiary` takes its value from `entity`.
- It calls `dealhubCallback` itself (`entity: "ACCOUNT"`, `entityId: encodedId`,
  `{customerExternalId, status: "SUCCESS", internalId, externalId, message}`), then returns the NetSuite id
  from a Stop Execution step.
- Invoice Posted finds the account by `accountSyncData.erpInternalId` first, then by the configured validation
  field ("Account Validation Field Billing/NetSuite"; `crmId` is read from `account`). It sends an ACCOUNT callback
  when NetSuite has the account but DealHub lacks `erpInternalId`/`erpExtId`.

## Error emails (DEV-51250, NetSuite Subskribe and Xero)

- "Report Error" = Get Recipients → Build Email → SendGrid. Subject: `[<Tenant Name>] <object> <id> failed to sync to <ERP> - <code>`.
- NetSuite Subskribe declares a **"Tenant Name"** string var (Error Reporting page). Xero reads it but doesn't declare it.
- ⚠ Get Recipients is `support.concat(client)`: no separator. With the shipped defaults (5 support addresses,
  client `"[]"`), the last support address becomes `…[]`. Same code in both.

## ERP payments (Xero, NetSuite Subskribe)

Read from the exports on 2026-11-19 (`integrations/xero/xero-export.yml` 942cebd, `xero-webhooks-export.yml` dee6d0a,
`integrations/netsuite subskribe/ns-billy-export.yml` ddd7b81). Maintainer, 2026-11-19: DealHub's developers own these
endpoints and will make reasonable changes we need (requirements below).

### Endpoints (DealHub backend, `{baseUrl}` of the Billy connection)
Called with `fetch` from code steps; no `dealhub-billy` action exists for them. Signed differently from the component:
hex HMAC-SHA256(`secretKey`, `timestamp.tenantId.body`), headers `X-Prismatic-Timestamp`, `X-Prismatic-Signature`,
`X-Prismatic-Tenant-Id`, query `?tenantId=`.

- **Designer test runs use the Billy connection's Test Runner credentials**, not a customer's values. In DEV they had
  a `baseUrl` and `tenantId` that were not the real ones, and `getPaymentsByInvoiceInternalId` answered **HTTP 501**
  (2026-11-23). The endpoints also need a feature enabled for the tenant (enabled by the client; its name is
  UNKNOWN). After both fixes the signed call answered `200 []` (2026-11-24, maintainer's cURL). That connection is
  shared by every integration using it (Xero, NetSuite, router): agree with DealHub before changing it.

| Endpoint | Body | Returns | Used by |
|---|---|---|---|
| `POST /prismatic/getPaymentsByInvoiceInternalId` | `{ invoiceInternalId }` (= the invoice's ERP internal id) | DealHub's payments on the invoice, each with `paymentInternalId` (the ERP payment id) | Xero, NetSuite |
| `POST /prismatic/syncPayment` | `invoiceInternalId`, `externalId`, `internalId` (both = ERP payment id), `amount`, `invoice_balance`, `currency`, `payment_date` (ISO), `payment_type` (`EXTERNAL`), `note` | text; NetSuite stores it on the ERP payment (likely the DealHub payment id, UNVERIFIED) | Xero, NetSuite |
| `PATCH /prismatic/callback/PAYMENT/{id}` | `{ customerExternalId, status, externalId, internalId, message }` | — | Xero Payment Sync, switched off (`performSync = false`) |

**DealHub endpoints used across DealHub's integrations (inventory, 2026-12-02, from the exports at `external/prismatic`):**
Billy: `POST /prismatic/getPaymentsByInvoiceInternalId` and `POST /prismatic/syncPayment` (signed; Xero, NetSuite
Subskribe, Rillet), `PATCH /prismatic/callback/PAYMENT/{id}` (signed; Xero, NetSuite Subskribe, switched off),
`dealhub-billy/dealhubCallback` (Xero, NetSuite, NetSuite Subskribe, Rillet), `GET /prismatic/schema?object=INVOICE|
ACCOUNT|CREDIT_MEMO&tenantId=…` (**unsigned**, only `tenantId`; field names for the wizard mapping forms; Xero, NetSuite
×3, Sage, QuickBooks native, HubSpot native; older form `?entity=INVOICE`), `/prismatic/test/…` (old NetSuite).
Old platform (`dealhub-billing`): `GET /account?extId=…` (`getAccount`), `POST /createPaymentErp` (`createPayment`),
`dealhubCallback`. No integration calls an entities endpoint yet.

**`getPaymentsByInvoiceInternalId`, a real item (2026-12-02, INV-000005, signed call from a throwaway DEV code step):**
`{ id: <uuid>, entityId: "ENT-WNKGYB2", customerAccountId, invoiceNumber: "INV-000005", paymentId: "PAY-NFHEGMG0",
creditMemoNumber: null, applicationType: "PAYMENT", amount: 1.00, note, appliedOn, exchangeRateId, exchangeRate,
exchangeRateDate, functionalAmount, createdOn, status: null, negatedSettlementId: null, paymentInternalId: <Rillet
payment id> }`. `id` is the settlement's id (not the `PAY-…` number); `paymentInternalId` confirmed as the ERP payment
id; `amount` a number. `applicationType` and `creditMemoNumber` suggest credit memo applications are listed too, and
`negatedSettlementId` reversal entries: if so, "total − everything listed" already counts credits and voids (inferred,
not seen; one credit memo or void on a DEV invoice would show it).

**Entities (2026-12-02):** DealHub announced `GET /entities` ("just like the other endpoints"). Probed from Prismatic with
the Billy connection's HMAC signing on service-eu3-billy: `GET /prismatic/entities`, `GET /prismatic/entities/{id}` and
`POST /prismatic/getEntities` → 404 `{"code":404,"message":"HTTP 404 Not Found"}`; `GET /entities` → 401 "Credentials are
required to access this resource." So not (yet) a `/prismatic/` endpoint there; path and credentials asked. Second probe:
`/prismatic/entities` and `/prismatic/entity` are 404 signed and unsigned (the path, not the auth).

**NetSuite "Account Sync" (DealHub's own, read 2026-12-03):** DealHub's repo, branch `DEV-52862` (`df8e1b7`,
vbodak, 2026-11-30; also `DEV-51775` `a027bac`), `integrations/netsuite/net-suite-export.yml` flow #9; **not merged** then, merged into `DealHub` since (PR #69, `db6947c`; branch deleted, seen 2026-12-18)
into `DealHub`/`master`. Synchronous, 38 steps. What it does:
- Envelope: `body.data.dataPayload` = `{ account, accountSyncData, billingAddress, shippingAddress, entity | entities }`,
  plus `CustomerExternalId`, `EventType` (default "Account Sync"), `SyncSourceId`, `Id` (account id),
  `calledFromInvoicePosted`, `syncReseller`; `account.updatedOn` → `objectUpdatedOn`.
- Find: `accountSyncData.erpInternalId` first, else the configured validation field (SuiteQL).
- Decide: **create** (not found); **update** only the mapped fields that changed (and the address-book lines);
  **frozen** → FAILURE when the account is a reseller (unless `syncReseller`) or the customer's **subsidiary or currency**
  differs ("Frozen field changed: subsidiary"); **fail** when the ERP id is given but the customer is gone ("NetSuite
  customer <id> was not found."). `entity.erpId` = the NetSuite subsidiary id; extra entities → extra subsidiaries.
- Answer to the router (200): success `{ id, tranId, syncSourceId, objectUpdatedOn, flowSyncMessage }` with
  `flowSyncMessage` "Success. NetSuite created the customer." or "Success. NetSuite updated these fields: <list>."
  (the PRD's wording); failure `{ error, status: "FAILURE", syncSourceId }`. Called from Invoice Posted
  (`calledFromInvoicePosted`), it sends the ACCOUNT callback itself and returns `ignoreCallback: true`.
- Its description says "Order Executed is not handled here", yet the live router maps `Order Executed` to "Account
  Sync": the branch may predate the router change, or the text is stale. New fields `syncSourceId`, `objectUpdatedOn`,
  `flowSyncMessage` suggest a newer router contract (PRD Story 5 sync table) than our flows answer.

**The public API is not for production (2026-12-07):** Subskribe's API docs: "The Subskribe API is available only to
Subskribe platform customers. It is not currently available to DealHub CPQ customers." Everything below that uses
`X-API-Key` (`/entities`, `/products`, `/plans`, `/settlements/applicablePaymentBankAccounts`) is demo/dev only. The
integration relies on the event payloads and the Billy connection's `/prismatic/` endpoints.

**`GET /entities` works (2026-12-03):** on the tenant's own host (`https://service-eu3-billy.dealhub.io/entities` for
DEV tenant 1526; `api.app.subskribe.com` answers 401 to an EU tenant's key) with header `X-API-Key: <key>`. The key is a
Subskribe API key (JWT, claims `iss` Subskribe, `tid` = tenant, no `exp`; never expires, confirmed by DealHub's developer 2026-12-03), issued per tenant by DealHub, not the Billy
connection's HMAC. Answer: a JSON array of entities `{ entityId, displayId, name, prorationScheme, prorationMode,
invoiceConfigId, invoiceConfig, creditMemoConfig, timezone, functionalCurrency, wireInstruction, companyContact (personal
data: name, email, address), accountReceivableContact, erpId, taxId }`. DEV has 3: `ENT-TE657BZ` (DHUS, USD), `ENT-34XEK8K`
(DHUK, GBP), `ENT-WNKGYB2` (ENT-1, USD). **`erpId`** is a per-entity field an admin fills in DealHub's UI: the
maintainer entered the Rillet subsidiary ids on 2026-12-02 (DHUS → the Rillet US subsidiary `01a10f22-87ae-…`, as our
mapping; DHUK → `01a10f22-b7f6-…`); ENT-1 left `null`. DealHub doesn't derive it. The invoice event's `entity` has
no `erpId` (real DEV payloads, 2026-11-18/25: `entityId, displayId, name, prorationScheme, prorationMode,
invoiceConfigId, functionalCurrency`).

**`GET /prismatic/schema` (probed 2026-12-02):** unsigned works (only `tenantId`); it returns DealHub's JSON Schema of an
object (`com.subskribe.billy.prismatic.model.*`, e.g. `Account` with `id`, `name`, `legalName`, `currency`, `erpId`,
`externalId`, `entityIds`, `address`, `customFields`, …). Accepted `object` values: `ACCOUNT`, `INVOICE`,
`ACCOUNT_CONTACT`, `PAYMENT`, `CREDIT_MEMO`, `CREDIT_MEMO_APPLICATION` (400 otherwise); no entity object.
- `object=PAYMENT` → four objects (the "Payment Sync" payload's parts, as Xero/NetSuite read `dataPayload.payment` and
  `dataPayload.invoiceSyncData.erpInternalId`): `Payment` (`id`, `paymentId` PAY-…, `accountId`, `paymentMethodId`,
  `currencyCode`, `state` CREATED|CONFIRMED|CAPTURED|PROCESSING|CARD_DECLINED|ACH_TRANSFER_FAILED|RECONCILED|INITIATED|
  FAILED|SUCCEED|VOIDED, `status`, `amount`, `paymentDate`, exchange-rate and functional amounts), `SettlementApplication`
  (`id`, `status` ATTEMPTING_PAYMENT_COLLECTION|APPLIED_PAYMENT|FAILED, `note`, `amount`, `createdOn`, `entityId`,
  `invoiceNumber`, `creditMemoNumber`, `customerAccountId`, `paymentId`, exchange-rate fields, `applicationType`
  PAYMENT|VOID_PAYMENT|CREDIT|UNAPPLY_CREDIT, `appliedOn`, `negatedSettlementId`), `InvoiceSyncData` and
  `AccountSyncData` (`objectType`, `objectId`, `erpSyncStatus` SUCCESS|FAILURE, `erpSyncMessage`, `erpLastSyncDate`,
  `erpInternalId`, `erpExternalId`). No bank account or payment provider field.
- `object=CREDIT_MEMO_APPLICATION` → `SettlementApplication` (as above, without `negatedSettlementId`),
  `CreditMemoSyncData`, `InvoiceSyncData`.
- **Risk for our balance:** `getPaymentsByInvoiceInternalId` lists settlements of every `applicationType`. Sync Payment
  subtracts every listed amount from the Rillet total; right for PAYMENT and CREDIT, wrong if VOID_PAYMENT or
  UNAPPLY_CREDIT entries carry positive amounts (they should add back). Sign unknown: a void or an unapplied credit on a
  DEV invoice would show it.

Unknown (DealHub's backend is not in the repo): whether `syncPayment` rejects an `internalId` it already has. Both
callers check for duplicates themselves first.

**Observed (Rillet DEV instance, 2026-11-30, INV-000001):** `syncPayment` checks `amount` against DealHub's remaining
balance. $5 sent with `invoice_balance` 1 (DealHub's balance) → **400 `amount exceeds remaining balance`**, nothing
created. A plain 400 with a message, no typed code (the PRD's `AMOUNT_MISMATCH`). Not tested: the tolerance (PRD: balance
plus one cent) and an amount exactly equal to the balance.

### Bank accounts per entity (2026-12-07)
- Tenant feature flags (DEV tenant 1526, DealHub UI settings call, 2026-12-11): `PAYMENT_WITH_BANK_ACCOUNT` and `PAYMENT_BANK_ACCOUNT` are both on, which is likely why `syncPayment` wants a bank account of the invoice's entity. Other flags on: `REVENUE_HUB_ORDER_CREATION`, `REVENUE_HUB_CRM_SUBSCRIPTION_SYNC`, `EU_VAT`, `MULTI_ENTITY_AUTH`, `PRISMATIC`. UNVERIFIED that the flag drives the check.

- `syncPayment` refuses a bank account of another entity: HTTP 400 `Payment bank account entity does not match invoice
  entity.` Seen on every Rillet payment on the UK invoices DH-UK0000000001/2/3 (instance v23, config var "DealHub Bank
  Account Id" = the US entity's account). US invoices sync.
- DealHub bank accounts belong to entities (`PaymentBankAccountJson.entityIds`). The DEV tenant has one, "Test1"
  `BANK-9FYFPGN` (USD, entity `ENT-WNKGYB2` "ENT-1", the US invoices' entity; maintainer, DealHub UI → Bank Accounts); **none for DHUK or DHUS**, so UK payments can't sync with any id until one
  is created in DealHub.
- Public API (tenant host, `X-API-Key`; spec at `https://service-eu3-billy.dealhub.io/swagger.json`, kept out of git
  in `stuff/dealhub/swagger.json`: its examples hold email addresses): `GET /settlements/applicablePaymentBankAccounts?invoiceNumber=<n>` lists the bank
  accounts usable for an invoice (INV-000011 → Test1; DH-UK0000000003 → `[]`). `GET /payments/bank-account/{id}` reads
  one; no list endpoint. Not under `/prismatic/` (the Billy connection can't call it).
- `getPaymentsByInvoiceInternalId` answers HTTP 400 for a Rillet invoice DealHub doesn't know: INV-TEST-1 (a Rillet-only
  test invoice) and DH-UK0000000003 26 s after creation, before DealHub's callback stored its Rillet id. DealHub's
  message (designer run, 2026-12-07): `No synced Billy invoice found for invoiceInternalId=<id>`. Since the fix
  (`8342eef`) the run logs it and stops at "Return Unknown Invoice".

### DealHub → ERP: router event "Payment Sync"
Flow name `Payment Sync` (= `eventType`) in Xero and NetSuite. `dataPayload.payment` (`id`, `amount`, …) and
`dataPayload.invoiceSyncData.erpInternalId` (the ERP invoice id). Xero creates the payment and returns `{ id, tranId }` =
the Xero `PaymentID`; the router's callback stores it in DealHub, where the inbound check later finds it as
`paymentInternalId` (inference from both sides).

**Real event (2026-12-08, DealHub's Campfire instance, flow "Payment Sync"; raw file in `stuff/`, git-ignored):**
`body.data` = `{ entity: "PAYMENT", entityId: <payment number PAY-…>, customerExternalId, dataPayload }` (no `eventType`
in the body the flow receives). `dataPayload`:
- `payment`: `id` (UUID), `paymentId` (`PAY-…`, = `entityId`), `accountId`, `paymentMethodId`, `currencyCode`,
  `state` (`SUCCEED`), `amount` (number), `paymentDate` (Unix seconds at the tenant's local midnight, here 08:00 UTC).
- `settlementApplication`: `id`, `entityId` (the DealHub legal entity, `ENT-…`), `customerAccountId`, `invoiceNumber`,
  `paymentId`, `applicationType` (`PAYMENT`), `amount` (applied to this invoice), `appliedOn`, `createdOn`.
- `invoiceSyncData`: `objectType` INVOICE, `objectId` / `erpExternalId` (the invoice number), `erpInternalId` (the ERP
  invoice id), `erpSyncStatus`, `erpSyncMessage`, `erpLastSyncDate`.
- `accountSyncData`: the same shape for the account (`erpInternalId` = the ERP customer id).
- **No bank account** on the payment or the application (only `paymentMethodId`), no `paymentInternalId`, no invoice
  object: Campfire's flow reads those paths, they are empty.
- The trigger result also carries Prismatic's context: `customer.externalId` (= the body's `customerExternalId`) and
  `webhookApiKeys` (empty for every flow: no flow keys in use).

Both flows, step by step (read 2026-11-26 from `xero-export.yml` and `netsuite subskribe/ns-billy-export.yml` at
DealHub `ddd7b81`; not run). Only these two implement it: NetSuite v1/old, QuickBooks, QuickBooks native and Sage have
no "Payment Sync" flow; HubSpot's "DealHub (Payment)" is a CRM flow on the old platform.

| | Xero "Payment Sync" (24 steps) | NetSuite Subskribe "Payment Sync" (29 steps) |
|---|---|---|
| Fields read | `payment.amount` only (`payment.id` unused) | `payment.amount`, `payment.paymentId`, `payment.id` |
| Invoice | `invoiceSyncData.erpInternalId` → GET; not found → "Report Error" flow + error | SuiteQL by id (interpolated); not found → error |
| Already paid | Xero `Status` PAID → log, stop 200 | status "Paid In Full" → stop 400 `{ error }` |
| Bank / cash account | the first active BANK account in Xero | none (NetSuite default) |
| Date, currency, method | not sent (`date` commented out) | not sent |
| Create | `POST /Payments` `{ invoice, account.Code, amount }` | `customerPayment` applied to the invoice, `externalId` = `payment.paymentId`, `tranId` = `payment.id` |
| Duplicate on re-sent event | nothing checks: a second Xero payment | NetSuite's unique `externalId` likely rejects it (UNVERIFIED) |
| Echo | race with "Process Webhook" (above) | none: "Process Payments NS" reads only `externalid IS NULL` |
| Result for the router | `{ id, tranId }` = Xero `PaymentID` | stop 200 `{ id, tranId }` = NetSuite payment id |

- Both carry the code for `PATCH /prismatic/callback/PAYMENT/{DealHub payment id}` (`{ customerExternalId, status,
  externalId, internalId, message }`) behind `performSync = false`: the router's callback after its 100 s sleep
  stores the ERP id instead. That code signs `timestamp.body`, not `timestamp.tenantId.body` like the other
  `/prismatic/*` calls, and sends no tenant header: whether the endpoint works is UNKNOWN.
- The NetSuite PATCH reads the DealHub payment id from the NetSuite payment's `externalId` (= `payment.paymentId`), so
  `payment.paymentId` is likely DealHub's payment id and `payment.id` its number (inference).
- Plausible (unverified): the "already paid" stops are not execution errors, so the router may report SUCCESS with no id.
- NetSuite: steps 10–11 (account validation, after the branch) are unreachable, since every branch stops, and read a
  `getAccount` step the flow doesn't have (copied from another flow).

### DealHub → ERP: credit memos (real events, observed 2026-12-09)
Source: trigger bodies of DealHub's Campfire instance in DEV (4 "Credit Memo Sync", 2 "Credit Memo Application
Sync", 2026-12-08; copies in `.tmp/credit-memo/`, git-ignored). Peers: Campfire flows #9/#10, NetSuite Subskribe #10/#11.

- **"Credit Memo Sync"**: body `{ entityId: <memo number>, entity, account, customerExternalId, dataPayload: { creditMemo,
  plans, products, account, entity, accountSyncData } }`. `creditMemo`: `creditMemoNumber` (`CM-000001`), `status`
  (`POSTED`), `currencyCode`, `amount` (total, **positive**), `entityId` (ENT-…), `accountId`, `creditMemoDate`,
  `postedDate`, `createdOn`, `updatedOn` (epoch seconds), `lineItems[] { chargeId, amount (positive), taxAmount,
  startDate, endDate, … }`. **No invoice link** and no `invoiceSyncData`: a memo is standalone, applied by the next
  event. `plans` and `products` are objects (as in Invoice Posted): line → `chargeId` → plan → product `sku`.
  The same memo arrived **three times** (CM-000001: one ERROR run, then two SUCCESS runs): re-sends happen.
- **"Credit Memo Application Sync"**: body `{ entityId: <settlement id>, entity, customerExternalId, dataPayload: {
  settlementApplication: { id, entityId, customerAccountId, invoiceNumber, creditMemoNumber, applicationType, amount,
  appliedOn, createdOn }, creditMemoSyncData, invoiceSyncData } }`. Both sync data blocks carry `erpInternalId` (the
  ERP ids of the memo and the invoice, from earlier callbacks) and `erpSyncStatus`. Seen: `applicationType: CREDIT`,
  `amount` positive (each = the whole memo). Not seen: `UNAPPLY_CREDIT`, expected-balance fields (both peers read
  `expectedInvoiceBalance` / `expectedCreditMemoBalance` if present).
- Both peers answer `{ id: <ERP id>, tranId, … }`; the router turns it into the callback (as for invoices).

### ERP → DealHub
| | Xero "Process Webhook" | NetSuite "Process Payments NS" |
|---|---|---|
| Trigger | Xero webhook INVOICE UPDATE, via the "Xero - Webhooks" router | schedule (polling) |
| Payments read | all payments on the invoice (Xero has no payment event) | SuiteQL: `CustPymt` with `externalid IS NULL` |
| Skip | ERP payment id already a `paymentInternalId` in DealHub | the same |
| After success | nothing | writes the `syncPayment` answer into the NetSuite payment's `externalId` |
| On failure | deletes the Xero payment (if AUTHORISED, not reconciled) | log only |

NetSuite's older "Payment Via ERP" (schedule) still uses the old platform's `dealhub-billing` `createPayment`.

NetSuite polling in detail ("Process Payments NS"): everything runs in the instance; DealHub only answers the two calls.
- Schedule trigger, fixed in the integration: `00 12 * * */1`, America/Buenos_Aires (daily at noon).
- State lives in NetSuite: a payment is "synced" once its `externalid` holds `syncPayment`'s answer. No watermark, no
  Prismatic state. One SuiteQL page (limit 1000), no paging.
- Per payment, per invoice allocation: read the NetSuite invoice, `getPaymentsByInvoiceInternalId`, skip if the NetSuite
  payment id is a `paymentInternalId`, `syncPayment`, then PATCH the NetSuite payment's `externalId`.
- Echo: NetSuite's "Payment Sync" creates DealHub's payments **with** `externalId` = the DealHub payment id, so the poll
  (`externalid IS NULL`) never reads them back. No race, unlike Xero.
- Plausible gap: a payment split across invoices is marked synced after the first allocation succeeds, so a later
  allocation that failed is never retried.

### "Xero - Webhooks" (separate integration, 1 synchronous flow)
Xero has one webhook URL and signing key per **app** (third-party sources; Xero's docs block automated reads), so all
tenants' events reach one URL. The flow checks `x-xero-signature` (base64 HMAC-SHA256 of the raw body; 401 when bad, for
Xero's intent-to-receive check), lists the "Xero" integration's instances through the Prismatic API, and POSTs each event
to the "Process Webhook" flow of the enabled instance whose "Xero Tenant Id" equals the event's `tenantId`. It answers
Xero only after all of that.

### Issues found in DealHub's code (reportable: behavior and security)
- **Security:** `xero-webhooks-export.yml` carries what `iview check` flags as a real Prismatic connection `apiKey`
  (45 chars; value not looked at). That key can read every instance's config: rotate.
- **Security:** `verifySignature` logs the Xero verifier token and both signatures on every delivery.
- Xero: every failed `syncPayment` (DealHub down, 4xx, missing currency) deletes the customer's Xero payment when it is
  AUTHORISED and not reconciled, whatever the reason, temporary ones included ("Process Webhook", Else branch of
  `syncPaymentSuccess?`: `#buildDeletePaymentPayload` then `deleteXeroPayment`, `POST /Payments` with `Status: "DELETED"`;
  `xero-export.yml` L6116-6305 at DealHub `942cebd`). When the payload step holds back (payment missing, not AUTHORISED,
  reconciled), `deleteXeroPayment` still runs with no payload: it deletes nothing, but probably fails, which would stop
  the flow before `reportPaymentError` sends the failure email (UNVERIFIED).
- Xero (plausible, unverified): a payment from "Payment Sync" makes Xero send INVOICE UPDATE within seconds, before the
  router's callback stores its id in DealHub, so "Process Webhook" can sync it back (duplicate, or rejection → delete).
- Xero "Payment Sync": pays into the first active BANK account, no currency match, no payment date.
- Xero "Process Webhook" (read from the code, 2026-11-26; not run): `invoice_balance` = Xero `Total − AmountPaid + this
  payment`, Xero's balance before that payment. `syncPayment` checks it against DealHub's balance (409 "Invoice balance
  amount has been updated, please refresh first.", seen on Rillet 2026-11-26). So it fails when Xero and DealHub disagree
  (a synced payment deleted or edited in Xero), and when two payments are missing at once: each uses the same
  `AmountPaid`, which already counts the other. Each such failure also deletes the Xero payment (issue above).
  In practice (each payment is re-read from Xero inside the loop): with two valid payments missing at once, the first
  gets a 409 and is **deleted in Xero**, then the second, re-read without it, syncs. A refused payment followed by a
  valid one: the refused one is deleted, so the valid one syncs; if the refused one can't be deleted (reconciled), the
  next ones 409 and are deleted in turn. `max(0, …)` turns a negative balance into a 409. (Read 2026-11-30, not run.)
- NetSuite "Process Payments NS": the committed query still has a debug filter `AND t.tranid='PYMT44'`.

### Inbound webhook security across DealHub's integrations (2026-11-19)
Every webhook flow in every export is `customer_optional` (Prismatic API key only if set at deploy; whether it was is
not in the exports). Signature checks:

| Integration | Inbound from | Check | Payload used as |
|---|---|---|---|
| Subskribe Generic Router | DealHub | built-in HMAC trigger (`X-Prismatic-Signature`, sha256); the secret is typed into the trigger, so it is in the committed export (44 chars, masked) | data (trusted sender) |
| Xero - Webhooks | Xero | HMAC in a code step, `!==`, logs the token | hint (re-reads from Xero) |
| QuickBooks - Webhooks | Intuit | HMAC in a code step (`intuit-signature`), `!==`, throws on mismatch | not checked |
| HubSpot | HubSpot | none: only checks that `X-HubSpot-Signature` is present, to tell callers apart | — |
| Stripe "ACH Webhook" | Stripe | **none** (no `Stripe-Signature` check) | **data**: creates/updates DealHub payments from the body, no re-read from Stripe |

No integration checks timestamps (replay) or compares in constant time. **Security (reportable):** Stripe's ACH webhook
accepts unsigned events and acts on them, so anyone with the URL can post a fake `payment_intent.succeeded`; the Subskribe
router's HMAC secret is committed.

### Custom fields (2026-12-11)
- Types: `STRING`, `PICKLIST`, `MULTISELECT_PICKLIST` (swagger `CustomFieldDefinitionCreateInput`; same three in the UI's
  "New Custom Field" form). Parents in the API: ACCOUNT, ORDER, ORDER_ITEM, PLAN, CHARGE, INVOICE, SALES_ROOM,
  SUBSCRIPTION, SUBSCRIPTION_ITEM, OPPORTUNITY; the DEV tenant's billing UI only offers **Invoice** (maintainer).
- At most **20 definitions per object** (`systemSettings.customFieldSettings.definitionsPerObject`, the UI's GraphQL
  `GetCustomFieldDefinitions`).
- Read with the public API key: `GET /customFieldDefinition/{parentObjectType}` → `[{ fieldName, fieldLabel, fieldType,
  options }]`. DEV tenant 1526: INVOICE `custom_field_1` ("CF1", STRING, id `CF-BC0HHBT0`, created 2026-12-11 15:12Z);
  CHARGE `defaultTag`, `tags`; none on ACCOUNT, ORDER, SUBSCRIPTION.
- On a record (`GET /invoices/{number}` → `customFields`), keyed by definition id:
  `{ "CF-BC0HHBT0": { type, name: "custom_field_1", label: "CF1", value: "test", selections: [], options: [], required,
  source: "USER", defaultValue } }`. A picklist's choice is in `selections`.
- DH-UK0000000005 has CF1 = "test" but was posted 2026-12-08, before the field existed: the value was set after posting
  and no event carried it. Values only reach the ERP if set before Post (Invoice Posted is the only invoice event).
- The Invoice Posted event carries them as `dataPayload.invoice.customFields` (INV-000013, 2026-12-11), keyed by id.
  A multi-select's `value` is DealHub's text: selections joined `"; "` in pick order; `options` are plain strings (no ids).
  Unset fields come without `value`. Labels and options take any characters (tested with quotes, `<>`, `;`, `°`, `Ñ`).
- In `GET /prismatic/schema?object=INVOICE`, `Invoice.properties.customFields` names each defined field under
  `properties`. With **no field defined** it has only `{ type, additionalProperties }`, with no `properties` key (DEV
  tenant 1526 after the maintainer deleted its three fields, 2026-12-14). The same shape is on `Account`, `Plan` and `Subscription`.
- **Account custom fields are another kind** (maintainer, from DealHub's backend, 2026-12-15). They're defined in the
  DealHub (CPQ) project, which needs a new project version published, and are filled from the CRM through the Salesforce
  integration's "Account Input Mapping" (DEV: "Account Custom1" ← `Account.Id`). Invoice custom fields are made in the
  billing UI. On tenant 1526, neither `/customFieldDefinition/ACCOUNT` nor the ACCOUNT schema lists the CPQ field.
  Whether its value ever reaches the billing account or the account event is unknown.
- **Observed on a CPQ-side account (Newac22, `JGhFRwpVYCdZIB7N`, 2026-12-16).** DealHub's developer made an editable
  account with the CPQ field filled. Its account event (Account Sync, 12:13Z) has **no `customFields` key** on
  `account` or `dataPayload.account`. Billing's record, `GET /accounts/{id}` (public API key; `/account/{id}` and
  `/account?extId=` answer an error envelope), has `customFields: {}`, also after an edit at 12:18Z;
  `/customFieldDefinition/ACCOUNT` is `[]`. So a CPQ account field doesn't reach billing. NetSuite (both
  `origin/DealHub` and `DEV-52862`'s Account Sync) and Campfire read the event's `account.customFields` only, so
  no ERP integration would see it either. It must exist as a billing ACCOUNT custom field (question sent to DealHub).
- **Why (DealHub developer, from their code, via the maintainer, 2026-12-18).** CPQ sends a CRM field's value to
  Billy, which stores it on the account as **attributes**, a Billy addition made only for the CPQ integration. The
  Subskribe account API doesn't expose attributes, `/schema` lists only Billy custom fields (`custom_field_definition`,
  none on ACCOUNT here), and the sync to Prismatic doesn't carry them. Supporting them needs a Billy change: the values
  are easy (already in Billy), but the field list (names, labels, types) is known only to CPQ, so CPQ needs a new
  endpoint that Billy calls. Not planned on our side.

### Other ERPs: credit memos, invoice lines, custom fields (2026-12-18)
Read from DealHub's exports (`external/prismatic`, DEV-51920 = `origin/DealHub` + ours): Campfire, NetSuite, Xero
(Billy); Sage, QuickBooks (old billing). Agent reads, spot-checked where marked.

| | Campfire | NetSuite | Xero | Sage | QuickBooks |
|---|---|---|---|---|---|
| Credit memo source | DealHub CREDIT_MEMO (flow 9) | DealHub CREDIT_MEMO (flow 7) | invoice cancellation (`canceledInvoice`, flow 3 "Credit Memo Posted") | invoice cancellation ("Invoice Cancelled": AR adjustment copying the Sage invoice's lines, negated) | cancellation invoice (branch of the invoice flow) |
| Memo header | fixed: number, date, entity, client, currency, `notes` → message | fixed (`externalId` = number, date, `notes` → memo, `location: 1`) + "Credit Memo Mapping" page (flat keys only) | mapping var read but never defined (L2552, checked): always empty | fixed | "Invoice Dynamic Mapper" (PO, Deal_ID → QBO custom fields) |
| Memo lines | amount, tax (sent when non-zero), description; product by bulk search; no quantity or period | item by SKU, amount, quantity (default 1), description = `chargeId`; no tax, no period | old-billing shape (`InvoiceLines`, `SKU`): likely throws on Billy payloads (UNVERIFIED) | copied from the Sage invoice | as the invoice |
| Applications | flow 10: `POST invoice/{id}/pay`, balance checks, `BALANCE_MISMATCH` | flow 8: `PATCH creditmemo` apply, balance checks | allocation to the cancelled invoice | none | $0 payment linking both |
| Status / void / `sourceType` | not read | not read | — | — | — |
| Invoice lines | fixed: quantity, amount (rate = amount/qty), tax, `service_date` = period start, description, product | configurable ("Invoice Lines Mapping", flat keys; quantity and rate required, defaults `quantity`, `listAmount`), tax code lookup | configurable (defaults `quantity`, `listAmount` as line total), tax code when "Tax calculation in DealHub" | configurable (GL account, amount, location, item, tax; department/class lookups) | fixed (description, qty, unit price, SKU, tax on/off) |
| `precisionQuantity`, discount | not read | only if mapped | only if mapped | — | — |
| Custom fields: account | ✅ | ✅ | ✅ | ❌ | ❌ |
| Custom fields: invoice header | ✅ | ✅ | listed, not resolved (`customFields.*` unhandled) | built, insertion commented out | ✅ (PO, Deal_ID only) |
| Custom fields: invoice line | page reads `InvoiceItem.customFields`, which DealHub's schema doesn't have (checked, tenant 1526): never finds a value | listed, not resolved (flat lookup) | not resolved | ✅ flat key → Sage `customfield` | ❌ |
| Custom fields: credit memo / lines | ❌ | listed, not resolved | ❌ | ❌ | header only (same mapper) |

- DealHub's INVOICE schema: lines have **no `customFields`**, only `customAttributes` (string map); invoices have
  both. `customAttributes` never seen in an event; possibly where CPQ attributes would surface (UNVERIFIED, ask).
- Campfire's custom field engine (`customFieldMapper`): matches by name or label, coerces to the target type, never
  fails the sync, reads the record back to log what was kept.
- Reportable (behavior): Xero credit memos (undefined mapping var; old payload shape), Sage `datedue` hardcoded to
  2025-10-03 inside `if (true)` (L913-920, checked), NetSuite and Xero mapping pages offering `customFields.*` and
  related-object paths their code can't resolve, Campfire line custom fields reading a field DealHub doesn't send,
  NetSuite credit memo SKU lookup hardcoding `product.sku` (vs the configured field) and an unreachable error branch.
