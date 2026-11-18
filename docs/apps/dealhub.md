# DealHub ⇄ ERP contract (as implemented in our integrations)

> **Old platform.** New integrations (Rillet) use Subskribe / Billy: see `dealhub-billy.md`, which is read from
> DealHub's own repo.

> **Reverse-engineered** from the sandbox exports `examples/dacodes-stm/netsuite-v1.yaml` and
> `examples/dacodes-stm/generic-router-export.yml` (2026-10-30, via `tools/iview`). It describes what our existing DealHub ↔ NetSuite integration **does**, not DealHub's
> official API. Confirm against DealHub docs, and against real payload samples, before relying on details.

DealHub has **no built-in Prismatic connector**. Our org has a **private custom component**,
`dealhub-billing` (version 1 in the export), with at least these actions: `dealhubCallback` and `getAccount`.

## Architecture (two routing layers)

```
DealHub ──POST──▶ Generic Router (one integration, one webhook URL)
                    1. listCustomers(externalId = CustomerExternalId)        → Prismatic customer
                    2. GraphQL instances(customer, enabled: true)            → that customer's live instances
                    3. normalize payload (parse the JSON strings in Payload)
                    4. if the customer has an instance named "Webhooks": POST {payload, event} to its "Notify Event" flow
                    5. for each instance (skipping the one named "Generic Router"):
                         find the flow named "Integration Router" → POST normalized payload to its webhook URL
                         (fallbacks when not found or no EventType: POST to the instance's FIRST flow, see review notes)
                  ──▶ <ERP integration instance> "Integration Router" ──▶ entity flow by eventType ──▶ ERP
                                                                   └──▶ "Dealhub Callback" ──▶ DealHub
```

**Contract for any ERP integration (NetSuite today, Rillet next):** its instances must have a flow named exactly
**`Integration Router`** (the Generic Router looks it up by name), and that router must accept the normalized payload
below. The integration needs **no per-customer DealHub webhook**: the Generic Router fans events out to every live
instance of the customer.

### Raw event (DealHub → Generic Router), observed fields

| Field | Meaning |
|---|---|
| `CustomerExternalId` | Prismatic customer **external id** (used to find the customer) |
| `EventType` | Target flow name in the ERP integration (`Invoice Created`, `Invoice Cancelled`, …) |
| `Id`, `Entity` | DealHub entity id and type |
| `Payload` | Object, or a JSON **string**, containing `Data` (JSON string), `Account` (JSON string) and `CanceledInvoice` (JSON string, required for `Invoice Cancelled`) |

### Normalized payload (Generic Router → Integration Router)
`{ dataPayload, account, entityId, entity, canceledInvoice, eventType }`. This is what the next section describes.

## Inbound: Generic Router → ERP integration

The Generic Router posts the normalized payload to the **Integration Router** flow's webhook (universal webhook trigger).

| Field (in `body.data`) | Meaning (observed) |
|---|---|
| `eventType` | **Must equal the name of the target flow** (e.g. `Invoice Created`, `Invoice Cancelled`, `Create Customer Account NS`). The router looks up `trigger.results.webhookUrls[eventType]`. |
| `entity` | Entity type, echoed back in the callback |
| `entityId` | DealHub id of the entity, echoed back in the callback |
| `dataPayload` | Entity data for invoice flows (invoice with `id`, `tranDate`, `startDate`, `endDate`, `dueDate`, `total`, lines with `SKU`, `taxCode`; plus `account`) |
| `encodedId` | DealHub account id (customer flow) |
| `canceledInvoice` | Invoice cancelled event. Carries `erpInternalId` (the ERP id we stored earlier) |

⚠️ **Coupling:** because `eventType` is a flow name, **the DealHub-side configuration must know our flow names**
(`Create Customer Account NS` has "NS" in it). A new ERP integration must either keep identical flow names
or agree on new event names with whoever configures DealHub.

## Outbound: Prismatic → DealHub (sync status callback)

The `Dealhub Callback` flow (cross-flow trigger) calls `dealhub-billing/dealhubCallback` with
`entity`, `entityId` and `entityData`:

| `entityData` field | Value |
|---|---|
| `erpSyncStatus` | `SUCCESS` or `FAILURE` |
| `erpInternalId` | ERP internal id (NetSuite record id) |
| `erpExtId` | ERP human-readable id (NetSuite `tranId`) |
| `erpSyncMessage` | Human-readable result (e.g. `Invoice INV-123 has been created.`). On failure: `<flow> execution FAILED, message: …` |
| `erpLastSyncDate` | ISO timestamp |

So DealHub stores the ERP ids on its records. That's how `Invoice Cancelled` later finds the ERP invoice (`erpInternalId`).

## Current mechanics (and their weaknesses)

- **Router:** HTTP-POSTs the payload to the target flow's URL, **sleeps 40 s**, fetches the execution's last
  step through the Prismatic API (`prismatic/rawRequest`, using an org-only Prismatic API key connection),
  then calls back DealHub with success or failure.
  - A target flow slower than 40 s produces a wrong or incomplete callback. Every event costs at least 40 s of runtime.
  - What's good about it: polling the execution catches **any** failure of the target flow, including unhandled
    exceptions, which a callback at the end of the target flow can't. A synchronous Invoke Flow would avoid
    polling, but synchronous flows are capped at ~30 s.
- **Customer flow** (`Create Customer Account NS`, synchronous) fetches the full account from DealHub
  (`getAccount`), maps it with customer-configurable JSON-form mappings, creates it in the ERP, and **calls
  DealHub back itself**. That's a second callback path, inconsistent with the router.
- **Errors:** a `Report Error` flow sends SendGrid emails to the support and client recipients (config vars).
- **Mappings:** the customer maps fields in the config wizard (JSON forms for account, address, invoice,
  invoice lines and credit memo), plus "look up" fields resolved by `Get Look Up Entities`.

## How the other ERP integrations map invoice lines

Read from DealHub DEV exports on 2026-11-18 (current "NetSuite" and "QuickBooks", exported read-only, not committed;
`examples/dealhub-dev/xero-export.yml`, `netsuite-v-1-export.yml`, `sage-native-export.yml`).

- **Payload:** only **Xero** and the current **NetSuite** read Subskribe's `invoice.invoiceItems`. NetSuite V1, Sage
  and QuickBooks read the older platform's `InvoiceLines` (a JSON string).
- **Fields come from a per-instance mapping**, not code: a `jsonForm` config var "Invoice Lines Custom Mapping" (rows of
  `Billing Field` → ERP field), whose options come from DealHub's `/prismatic/schema?object=INVOICE` (`InvoiceItem`
  properties plus related objects). The values each customer picked live in the instances, not the export.
  - NetSuite's default rows: `quantity` → `quantity`, **`listAmount` → `rate`** (NetSuite's unit price). `validateMappings`
    requires `quantity` (and `rate` in V1). Mapping `listAmount` uses the price **before** discount, and as a unit
    price it is only right when quantity is 1 (inference from the payloads: `listAmount` is a line total).
  - Xero: no default rows. `buildItem` divides the value mapped to `UnitAmount` by the mapped quantity, so it expects a line total.
- **Quantity:** every integration reads `quantity` (directly or through the mapping). None reads `precisionQuantity`,
  `listUnitPrice` or `sellUnitPrice` in code.
- **Item:** both look up an existing ERP item by the Subskribe **product SKU** (`products[plans[planId].productId].sku`)
  and stop with a Report Error when it has no SKU or the item doesn't exist. They never create items.
- **Tax:** NetSuite maps a tax code per line (`taxCode`). Xero has "Tax calculation in DealHub": when true it sends the
  line `taxAmount` with the configured Xero tax rate; otherwise the ERP computes tax.
- **Discounts and service periods:** not used in code by either (`discountAmount`, `periodStartDate` appear nowhere);
  a customer could still map them.
- **Lookups:** "Invoice Lines Look Up Fields" resolves related ERP entities per line (e.g. classes, departments) through
  a "Get Look Up Entities" flow.

## Open questions
- Official DealHub webhook and callback docs. Is `eventType` freely configurable on the DealHub side?
- The full `dataPayload` schema per event. We need real samples (capture them with listening mode, then sanitize into fixtures).
- Which other DealHub events exist (account updated? invoice updated? payment?).
