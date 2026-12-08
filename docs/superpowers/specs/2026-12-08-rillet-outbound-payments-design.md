# Rillet: DealHub → Rillet payments (Phase 2) and the Subsidiaries form in the component — design

Date: 2026-12-08 · Arcs 0007 (Phase 2) and 0005 (form) · Status: approved (maintainer, 2026-12-08)

## Why

Client request (2): a payment recorded in DealHub appears on the Rillet invoice (PRD Story 11). DealHub's dev switches
our sandbox tenant to outbound on request; scope is **outbound only** (DealHub, 2026-12-08: bidirectional is not a
concern). v32 ships a placeholder "Payment Sync" flow. A real event is known (`docs/apps/dealhub-billy.md`, "Real event",
from DealHub's Campfire instance): it carries no bank account, so Rillet's required cash account (`account_code`) comes
from our mapping. The maintainer chose a "Rillet Bank Account" column on the Subsidiaries page, built by the rillet
component, which also closes the known exception (the integration's form calls Rillet directly; rule 2026-12-07: every
Rillet interaction through the component). "If someone is copying our homework they better copy the best version"
(maintainer): DealHub's Campfire integration is a copy of ours.

## Goals

- A successful DealHub payment application on an invoice synced to Rillet becomes one Rillet payment on that invoice,
  once, with the applied amount, its date and the subsidiary's mapped cash account; DealHub stores the Rillet payment id.
- Every refusal is a typed FAILURE in DealHub (PRD Story 11 codes), decided before any Rillet write.
- The Subsidiaries table is built by the rillet component (no Rillet call left in integration code), with a Rillet bank
  account column; saved rows keep working.

## Non-goals

- Voids and reversals (PRD's void; arc 0007 out of scope), credit memo applications.
- Bidirectional tenants and echo detection: a tenant runs one direction (DealHub's dev, taken as truth; maintainer
  2026-12-08), and the instance says which (below). An "As DealHub" option (follow the tenant's direction) comes back
  once DealHub gives Prismatic a way to read that direction (maintainer, 2026-12-08).
- PRD's general "lost callback" match (link an existing Rillet payment with the same amount and date): it would merge
  two real same-day payments of the same amount. Used only when the payment no longer fits the amount due (see Check
  Payment). Known gap: a partial payment re-sent after Rillet's Idempotency Key window (24 h, Rillet's guide,
  unverified) is recorded twice.
- Cash account by provider/type or by currency (one account per subsidiary, maintainer 2026-12-08).
- The security/load review items (backlog).

## Anti-goals

- A payment booked to the wrong invoice, the wrong subsidiary's bank account, or twice.
- A DealHub key or DealHub knowledge inside the rillet component (ADR 0006; "Rillet should only know about Rillet").

## Constraints

- Event (real, 2026-12-08): `body.data` = `{ entity: "PAYMENT", entityId: <PAY-…>, customerExternalId, dataPayload }`;
  `dataPayload.payment` `{ id, paymentId, currencyCode, state, amount, paymentDate }`, `settlementApplication`
  `{ id, entityId, invoiceNumber, paymentId, applicationType, amount, appliedOn }`, `invoiceSyncData.erpInternalId`
  (the Rillet invoice id), `accountSyncData`. Dates are Unix seconds at the tenant's local midnight.
- Rillet: a payment needs amount, currency, date (`YYYY-MM-DD`) and a bank account's `account_code`; no overpayment
  (zero tolerance, not the PRD's 1¢); created `UNCLEARED`; Create Invoice Payment (rillet v15) takes an Idempotency Key.
  Bank accounts (`GET /bank-accounts`, rillet List Bank Accounts) each have one subsidiary and one currency; the
  sandbox has two USD (US) and two GBP (UK) accounts, while UK invoices are in USD.
- The router reads the run's last step: `{ id, tranId }` = success (it stores `id` as the ERP id), `error` = FAILURE.
- Saved Subsidiaries rows: `[{ "DealHub Entity", "Rillet Subsidiary", "DealHub Bank Account"? }]` (config var "Entity
  Subsidiary Mapping"); Get Subsidiary and Sync Payment read them by those keys.
- Prismatic: a `runCodeString` code data source computes a string config var; a config var reference in a data source
  input reaches the code as its value (observed for `contextValue`). Whether a hidden string var's computed value reaches
  a later page's data source input: UNVERIFIED.

## Approaches (cash account; maintainer picked A)

- **A. A "Rillet Bank Account" column on the Subsidiaries page (picked).** One account per subsidiary; a USD payment on
  the UK subsidiary goes into its GBP account (the sandbox's reality; Rillet accepts it).
- B. A subsidiary + currency → account table: exact for multi-currency subsidiaries, more setup, nothing valid for UK+USD
  in the sandbox.
- Automatic pick by subsidiary and currency: ruled out (two USD accounts in the US, none in the UK).

Form location (maintainer picked the component): the integration's code form plus a second direct Rillet call, rejected.

## Design

### Payment direction: the instance setting "Payment Sync" (maintainer, 2026-12-08)

Replaces today's lever (`As DealHub` / `Inbound only …` / `Outbound only …` / `Off`, "switches off, never on").
- Picklist **`None`** (default), **`Outbound (DealHub -> Rillet)`**, **`Inbound (Rillet -> DealHub)`**; org-only, on the
  Configuration page. Description: the one payment direction this instance runs; None until someone sets it on purpose.
- **Inbound** flows (Rillet Webhook's payment route → Update Invoice Payments, Rillet Payments Sync) run only on
  `Inbound`; otherwise they log and stop as today ("Return Switched Off"). **Payment Sync** (outbound) runs only on
  `Outbound`; otherwise `PAYMENT_SYNC_OFF` (FAILURE, so DealHub shows it and Resync works once set).
- So an outbound tenant never echoes its own Rillet payments back to DealHub, and nothing syncs until the direction is
  chosen: a forced, intentional setup step (instance checklist in the README). An unknown value (e.g. `As DealHub` left
  from v32 or earlier) fails the run naming the expected values: the upgrade forces the choice too.

### Component `rillet` v23: data source "Subsidiary Mapping" (`subsidiaryMapping`)

Builds the whole table, Rillet-generic; the integration passes the DealHub-specific parts as inputs.
- Inputs: `connection`; **Key Column** (string, default `DealHub Entity`: the first column's title and stored key);
  **Key Options** (optional; a JSON array of `{ value, label }`, or a JSON string of it: present and non-empty → the key
  column is a dropdown, else typed); **Extra Columns** (optional; JSON array of `{ title, description }`: typed,
  optional text columns, stored under their title).
- Columns: key (required), `Rillet Subsidiary` (required; dropdown of LEGAL_ENTITY subsidiaries, as today), the extra
  columns, then **`Rillet Bank Account`** (optional; dropdown of ACTIVE bank accounts, label
  `<name> · <subsidiary name> · <currency> · <account_code>`, stored value the `account_code`). When Rillet can't be read,
  the Rillet columns fall back to typed with the reason in their description (today's behavior).
- No DealHub call or key; the key column's descriptions come from the inputs. Tests (nock), probe, README row.

### Integration "Rillet" (after v23 is published)

**Subsidiaries page.** "Entity Subsidiary Mapping" switches its data source from the code step to rillet
`subsidiaryMapping`: Key Column `DealHub Entity`, Extra Columns `[{ "DealHub Bank Account", "BANK-…: …" }]`, Key Options
= config var **"DealHub Entities"**: a new hidden, org-only string var with a `runCodeString` code data source
(`steps/dealhub-entities.cjs`, contextValue "DealHub API Key"): the DealHub entities as a JSON string of
`{ value: entityId, label: "<name> (<displayId>)" }`, `"[]"` without a key or on any error. If the hidden var's value
doesn't reach the form (to verify first, in the designer), Key Options is left unset and entities are typed.
`steps/subsidiary-form.cjs` is deleted (its DealHub part moves to `dealhub-entities.cjs`).
**Outcome of the designer check (2026-12-08, maintainer: option A):** Prismatic parses the `runCodeString` result and
hands the form `[object Object],…`, so the entity dropdown can't be fed this way. Entities are typed; "DealHub Entities",
`dealhub-entities.cjs` and the "DealHub API Key" var go away (the key served only the demo dropdown, and DealHub's
public API isn't for production). The dropdown returns once DealHub offers proper API access (e.g. a `dealhub-billy`
entity list).

**Flow "Payment Sync"** (replaces the placeholder; same name and URL; async; **no FIFO queue**, like Invoice Posted:
whether the router copes with a queued flow is unverified; two simultaneous deliveries are covered by the Idempotency
Key, and the component retries a keyed POST on Rillet's 409; builder check, my call):
1. Trigger.
2. **Get Payment Input** (code): the instance setting "Payment Sync" other than `Outbound (DealHub -> Rillet)` →
   `PAYMENT_SYNC_OFF` (unknown value: named, with the expected values); `applicationType` must be `PAYMENT` and `payment.state` `SUCCEED`, else `VALIDATION_ERROR`
   naming the value; required: `invoiceSyncData.erpInternalId` (else `INVOICE_NOT_FOUND_IN_ERP`: the invoice isn't in
   Rillet yet), application `id`, `amount` > 0, `currencyCode`, `appliedOn`, `entityId`. Output: Rillet invoice id,
   DealHub invoice number, amount, currency, date (`appliedOn` → `YYYY-MM-DD` as invoice dates), DealHub entity,
   payment number, Idempotency Key `dealhub:payment:<settlementApplication.id>`.
3. Branch on it; Else → **Return Payment Error**.
4. **Get Invoice** (rillet Get Invoice). 5. **List Bank Accounts** (rillet). 5b. **List Invoice Payments** (rillet).
6. **Check Payment** (code), first failure wins: invoice not found → `INVOICE_NOT_FOUND_IN_ERP`; not ours (no
   `CUSTOMER_CUSTOM` reference equal to the DealHub invoice number) → `INVOICE_NOT_FOUND_IN_ERP`; currency differs →
   `CURRENCY_MISMATCH`; amount > Rillet `amount_due` → first look for an existing Rillet payment on the invoice with
   the same amount and date (List Invoice Payments, a step before Check Payment): found → **already recorded**, answer
   SUCCESS with its id and create nothing (a re-sent event for a payment that settled the invoice); not found →
   `AMOUNT_MISMATCH` (both values in the message). Only on this path: a genuine second payment of the same amount
   would overpay anyway, so two real payments are never merged (builder check, my call). The Subsidiaries row: the one
   whose DealHub Entity equals the event's entity id (trimmed, any case); else the single row whose Rillet Subsidiary
   is the invoice's subsidiary (as Sync Payment, inbound: rows typed by display id `ENT-1`, since the payment event
   carries only the entity id; my call); its Rillet Bank Account must be an ACTIVE bank account of the invoice's
   subsidiary, else `CASH_ACCOUNT_NOT_MAPPED`. Output: Create Invoice Payment's inputs, or the already-recorded
   payment.
7. Branch; Else → Return Payment Error. 8. **Create Invoice Payment** (rillet), with the Idempotency Key. A Rillet
   refusal → the step fails (the router reports FAILURE with the component's message, `PAYMENT_CREATE_FAILED` wording
   left to the builder).
9. **Build Payment Response** (code) → `{ id: <Rillet payment id>, tranId: <Rillet payment id>, message: "Success.
   Rillet recorded the payment on <invoice>. Rillet invoice status: <status>." }` (status from Get Invoice after the
   payment, or derived: amount = amount due → PAID, else PARTIALLY_PAID; builder's choice). 10. **Return Payment
   Response** (200).
- Return Payment Error answers 200 `{ error }` (the router reads `error`).
- Logs: ids, amounts and codes only; no payloads.

### Docs and release

Component README/card, integration README build sheet and instance checklist (set "Payment Sync" on purpose),
TARGET (config var table, Q22 note, change log), arc 0007, docs/apps notes.
Component first (v23, maintainer publishes); then backup, replace-import, the Subsidiaries page checked in the
designer (saved rows intact; bank dropdown; entity dropdown with the key), designer tests of Payment Sync with the test
config's "Payment Sync" = Outbound (mocked bodies
from the real event, sanitized: a payment on a synced invoice; wrong currency; over the amount due; no bank account),
publish, instance update with "Payment Sync" set on purpose (`Inbound` while DealHub's tenant is inbound, `Outbound`
once switched) and Subsidiaries rows' Rillet Bank Account filled (US → Mercury Checking US 11111, UK → Mercury
Checking UK 11112: maintainer's choice), then the end-to-end payment with DealHub's tenant on outbound.

## Left to the builder

Step names beyond those above; message wording within the codes; test layout; how Key Options is parsed (array or JSON
string); whether the invoice status comes from a second Get Invoice.
