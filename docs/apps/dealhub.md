# DealHub ⇄ ERP contract (as implemented in our integrations)

> **Reverse-engineered** from the sandbox export `examples/dacodes-stm/netsuite-v1.yaml` (2026-10-30, via
> `tools/iview`). It describes what our existing DealHub ↔ NetSuite integration **does**, not DealHub's
> official API. Confirm against DealHub docs, and against real payload samples, before relying on details.

DealHub has **no built-in Prismatic connector**. Our org has a **private custom component**,
`dealhub-billing` (version 1 in the export), with at least these actions: `dealhubCallback` and `getAccount`.

## Inbound: DealHub → Prismatic

DealHub posts events to the **Integration Router** flow's webhook (universal webhook trigger).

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

## Open questions
- Official DealHub webhook and callback docs. Is `eventType` freely configurable on the DealHub side?
- The full `dataPayload` schema per event. We need real samples (capture them with listening mode, then sanitize into fixtures).
- Which other DealHub events exist (account updated? invoice updated? payment?).
