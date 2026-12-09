# Rillet: DealHub → Rillet credit memos and their applications — design

Date: 2026-12-09 · Arc 0009 · Status: approved (maintainer, 2026-12-09)

## Why

DealHub asked for credit memos next (daily, 2026-12-09). Their dev walked the maintainer through creating a memo for a
customer and applying it to an invoice, and was "pretty insistent on 'just copy whatever Campfire does'". There is no
PRD. This answers TARGET Q23 (credit memos: in scope, Campfire's way). DealHub won't apply a memo that hasn't reached the
ERP: "Credit memo CM-000002 on DH-UK0000000004 has not reached the ERP; resync it first, then retry the credit
application" (DEV, 2026-12-09). Our instance has no memo flow, so today nothing can be applied on our tenant.

## Goals

- A posted DealHub credit memo becomes one Rillet credit memo, once, for the same customer, subsidiary, currency,
  products and amounts. DealHub stores the Rillet id.
- A DealHub credit application ("Apply to Invoices") becomes the matching Rillet application of that memo on that
  invoice, once. DealHub stores the Rillet application id.
- Every refusal is a typed FAILURE in DealHub, decided before any Rillet write. Resync works once the cause is fixed.

## Non-goals

- DealHub's other memo actions: Void Credit Memo, Record Refund, and unapplying a credit (`UNAPPLY_CREDIT`).
  Each one is refused with a typed error if it reaches us. No such event has been seen.
- Invoice Cancelled (TARGET row "Invoice cancellation"), memo edits after sync, Rillet → DealHub memo events.
- Memos with tax (see Design: refused, typed).
- Approach B (mirror DealHub's totals per invoice). It can replace A later without changing what DealHub sees.

## Anti-goals

- A credit applied to the wrong invoice, twice, or more than the memo or the invoice can take.
- A memo created twice in Rillet (DealHub re-sends: CM-000001 arrived three times on Campfire's tenant).
- DealHub knowledge inside the rillet component (ADR 0006).

## Constraints

- Events (real, from Campfire's DEV instance 2026-12-08; `docs/apps/dealhub-billy.md`, "credit memos"):
  - **Credit Memo Sync**: `creditMemo { creditMemoNumber, status POSTED, currencyCode, amount, entityId, accountId,
    creditMemoDate, postedDate, lineItems[{ chargeId, amount, taxAmount, startDate, endDate }] }`, plus `plans`,
    `products`, `account`, `entity` and `accountSyncData`.
    - Lines carry only `chargeId`: chargeId → the plan whose `charges` holds it → `plan.productId` →
      `products[productId].sku`.
    - No invoice link. All seen lines have `taxAmount` 0.
  - **Credit Memo Application Sync**: `settlementApplication { id, invoiceNumber, creditMemoNumber, applicationType,
    amount, appliedOn }`, `creditMemoSyncData.erpInternalId`, `invoiceSyncData.erpInternalId`.
    - Seen: `applicationType` CREDIT, `amount` positive (the whole memo).
    - Not seen: expected balances (`expectedInvoiceBalance` / `expectedCreditMemoBalance`). Campfire reads them when
      present.
  - Dates are Unix seconds at the tenant's local midnight.
- The router routes by `eventType` = flow name. It reads the run's last step: `{ id, tranId }` means success, `error`
  means FAILURE.
- Rillet (`docs/apps/rillet/openapi.json`):
  - `POST /credit-memos` takes `{ credit_memo_number?, customer_id, subsidiary_id?, credit_memo_date, items[{ description,
    price { product_id, quantity, amount_per_unit {amount, currency} }, revenue?, tax_rate? }], external_references? }`.
    - No currency field: the currency rides on the amounts.
    - Tax only as `tax_rate { percentage, country, type, description }`. There is no per-line tax amount, unlike
      invoices.
  - `GET /credit-memos` filters by `customer_id` and `subsidiary_id`. There is no search by number or reference.
  - The read model has `status`, `total`, `remaining_amount`, and `applications[{ id, invoice_id, amount,
    application_date }]`.
  - `POST /credit-memos/{id}/applications` is a **full reconcile**: the body is the memo's whole desired set of
    applications. Missing ones are removed. Each application is one invoice with one amount.
  - The spec defines no idempotency parameter for memos.
- Our invoices are `REVENUE_RECOGNITION_ONLY` with one `CUSTOMER_CUSTOM` reference = the DealHub invoice number
  (ADR 0009). Products come from the "DealHub SKU" field (rillet v22 Find Products by Field Values / Add Field Values).
- Every Rillet call goes through a rillet component action. Sandbox writes need the maintainer's approval, one per
  action.

## Approaches (application flow; maintainer picked A, 2026-12-09)

The memo flow is the same in both approaches.

- **A. Apply the event's amount (Campfire's way), picked.**
  - Each application event adds its amount to the memo's application on that invoice.
  - A re-send is recognized by amount, as in Campfire.
  - Known gaps, inherited from Campfire and listed below.
- **B. Mirror DealHub's totals.** Ask DealHub for the invoice's settlements, then set Rillet's application to their total.
  - This suits Rillet's reconcile endpoint and has no re-send ambiguity.
  - It depends on DealHub listing CREDIT settlements (unverified), which can't be checked until a memo syncs.
  - Deferred.

## Design

> **Superseded by the probes (2026-12-09, `docs/apps/rillet.md` "Credit memos"):**
> - Rillet refuses `CUSTOMER_CUSTOM` on credit memos. Every "`CUSTOMER_CUSTOM` = the DealHub number" below means, for
>   memos, the type in config var "External Reference Type" (`dealhub`, as customers). That holds for Build Credit Memo,
>   Find Credit Memo, and the "not ours" check of the memo. Invoices keep `CUSTOMER_CUSTOM`.
> - The Idempotency-Key is honoured, so the memo flow uses it and has no queue.
> - Rillet also refuses a duplicate memo number.
>
> The integration plan carries these changes.

### Before building: sandbox probes (each write approved by the maintainer)

1. **Create a memo.** `POST /credit-memos` for a sandbox customer:
   - `credit_memo_number` = a test number, one `CUSTOMER_CUSTOM` reference, one USD line.
   - Check: are both kept as sent? Is the memo in USD, including on the UK subsidiary? Is a duplicate number refused?
2. **Idempotency.** `Idempotency-Key` on `POST /credit-memos`, same key twice: is one memo created? (It is honoured on
   payments and customers, `docs/apps/rillet.md`.)
3. **Apply to one of our invoices.** Apply that memo to a `REVENUE_RECOGNITION_ONLY` invoice of the same customer.
   - Is it accepted? What happens to `amount_due` and the invoice status (`CREDITED` / `PARTIALLY_CREDITED`)?
   - **If Rillet refuses, the application flow can't be built as designed: stop and bring it back to the maintainer.**
   - Read-only, right after: does the credit show up in `GET /invoices/{id}/payments` / `GET /invoice-payments`?
     Does Rillet send `invoice-payment-updated` (Rillet Webhook runs on our instance)?
   - If yes, the inbound payment flows (Inbound tenants only) would push the credit to DealHub as a payment. **Stop and
     bring it back.** Fixing live flows is outside this design.
   - Outbound Payment Sync needs no change. A credited invoice has a lower `amount_due`, and so does DealHub's balance.

Results go to `docs/apps/rillet.md`. Test objects stay in the sandbox, as for earlier probes.

### Component `rillet` v26: four Rillet-only actions

Each comes with nock tests, a builder surface and a probe, and a README row. The read actions get a live read test.

- **Create Credit Memo**:
  - Inputs: the request body as JSON, as Create Invoice takes it, and an optional Idempotency Key.
  - With a key, the POST is retried on 409, as Create Invoice Payment does.
  - If probe 2 shows the header is ignored, the key input stays but the flow doesn't rely on it.
- **Find Credit Memo by External Reference**:
  - Inputs: customer id, reference type, reference id.
  - Pages through `GET /credit-memos?customer_id=` and matches the reference exactly, as Find Invoice by External
    Reference does.
  - Returns `{ found, creditMemo }`. Several matches throw.
- **Get Credit Memo**: by id; a 404 returns `{ found: false }`, as Get Invoice does.
- **Reconcile Credit Memo Applications**:
  - Inputs: memo id, plus applications as a JSON array of `{ invoice_id, amount, application_date }`.
  - Posts the desired set as given and returns the memo.
  - The component doesn't decide the set.

### Flow "Credit Memo Sync" (async), following Campfire flow #9

1. Trigger.
2. **Get Credit Memo Payload** (code). First failure wins, with `VALIDATION_ERROR` / `MAPPING_INCOMPLETE` naming the
   value:
   - Body, memo, number, account id and currency are present. `status` is `POSTED`.
   - There is at least one line. Line amounts are finite and ≥ 0, and the total is > 0.
   - Every line has `taxAmount` 0, else `TAX_NOT_SUPPORTED`, naming the line. Rillet needs a tax rate, country and type
     that DealHub doesn't send. My call: refuse rather than guess.
   - Each line's SKU via chargeId → plan → product, with own-property lookups. A missing link → `MAPPING_INCOMPLETE`
     naming the line.
   - Output:
     - number and DealHub entity;
     - date (`creditMemoDate`, else `postedDate`, → `YYYY-MM-DD`, as invoice dates);
     - currency and lines (SKU, amount, charge name, period);
     - Account Sync's request, built as Invoice Posted builds it.
3. **Get Subsidiary**: the Subsidiaries row for the memo's entity, as Invoice Posted does (`SUBSIDIARY_NOT_MAPPED`).
4. **Sync Account** (invoke Account Sync) and a branch. A failure returns the customer error, as Invoice Posted does.
5. **Find Credit Memo** (rillet): this customer, `CUSTOMER_CUSTOM` = the DealHub number.
   - Found → answer its id; nothing is created. This covers re-sends.
6. Else, run the same steps Invoice Posted uses: **Find Products** → **Add Field Values** for new SKUs → **Resolve
   Products**. Any failure → `PRODUCT_NOT_MAPPED`, listing every SKU.
   - No fallback account (Campfire has one; we have no such thing in Rillet, and a wrong product is an anti-goal).
7. **Build Credit Memo** (code). It builds:
   - `credit_memo_number` = the DealHub number; `customer_id`; `subsidiary_id`; `credit_memo_date`;
   - `external_references [{ type: CUSTOMER_CUSTOM, id: <number> }]`;
   - one item per line: description = the charge name, `price { product_id, quantity 1, amount_per_unit { amount,
     currency } }`, `revenue.period` from start/end (end exclusive → minus one day, as `build-line.cjs`).
8. **Create Credit Memo** (rillet). Idempotency Key `dealhub:credit-memo:<number>` if probe 2 confirms it works.
   - No queue on this flow (my call). The re-sends seen were minutes apart (CM-000001: 09:42, 11:05, 11:06), and
     Find Credit Memo covers them.
   - Two copies at the same moment are covered only by the key. If probe 2 shows the header is ignored, this flow gets
     the FIFO queue too.

The reference is the bare DealHub number (`CUSTOMER_CUSTOM` = `CM-000001`), as for invoices. It follows TARGET Q25
(prefix, per-entity numbering) when Q25 is decided, together with the invoices.
9. **Build Credit Memo Response** → `{ id: <Rillet memo id>, tranId: <DealHub number>, message }`, then Return (200).

Errors return 200 `{ error }`, as in Payment Sync. Logs carry ids, amounts and codes only.

### Flow "Credit Memo Application Sync" (async, FIFO), following Campfire flow #10

The FIFO queue (one run at a time) is my call. One DealHub "Apply to Invoices" can send one event per invoice at once.
With a full-reconcile endpoint, two parallel runs each read the memo, add their own application and post: the second
post removes the first.
- The queue's YAML key is known: `queueConfig { singletonExecutions: false, usesFifoQueue: true }`, already used by
  Update Invoice Payments and Rillet Account Sync (`integrations/rillet/build-yaml.mjs`, `FIFO`, keys from a scratch
  export). Still to check: how the router behaves with a queued run.
- The queue is **required**. A re-read after the post can't replace it: the later run removes the earlier run's
  application after that run has already checked and reported success. If the queue can't be set, the application flow
  doesn't ship: stop and bring it back to the maintainer.
- Router timing: the router waits a fixed 100 s, then reads the run's last step (`docs/apps/dealhub-billy.md`, router).
  Each run is a few Rillet calls, so a burst of about 15 applications fits.
  - A run still queued at 100 s gives DealHub a wrong callback. How DealHub handles that is UNVERIFIED (likely a FAILURE
    or no id). Resync fixes it.
  - Accepted, and noted in the README.

1. Trigger.
2. **Get Application Input** (code):
   - `applicationType` must be `CREDIT`, else `VALIDATION_ERROR` naming it. (Campfire applies an unapply as a credit;
     we refuse it.)
   - Required: settlement id; `amount` > 0; `appliedOn` (→ `YYYY-MM-DD`, never a future day, as Campfire);
     `creditMemoSyncData.erpInternalId` (else `CREDIT_MEMO_NOT_FOUND_IN_ERP`); `invoiceSyncData.erpInternalId`
     (else `INVOICE_NOT_FOUND_IN_ERP`); the memo and invoice numbers.
   - Expected balances are read when present.
3. **Get Credit Memo** and **Get Invoice** (rillet).
4. **Check Application** (code). First failure wins:
   - Memo or invoice missing → the `…_NOT_FOUND_IN_ERP` code.
   - Not ours: no `CUSTOMER_CUSTOM` reference equal to the event's number → the same codes.
   - The memo's and the invoice's customers differ → `VALIDATION_ERROR`.
   - Currencies differ → `CURRENCY_MISMATCH`.
   - Then Campfire's rules, against the memo's application on this invoice (amount E, or none). Here X is the event's
     amount:
     - **With expected balances**: Rillet's balances (invoice `amount_due`, memo `remaining_amount`) equal the
       expected ones minus X → **already applied**. They differ from the expected ones → `BALANCE_MISMATCH`, with
       both values.
     - **Without**: E = X → **already applied**. X > invoice `amount_due` or X > memo `remaining_amount` →
       `BALANCE_MISMATCH`, with the values.
   - Output: the desired set, which is the memo's current applications with this invoice's amount set to E + X (its date
     kept), or a new `{ invoice_id, amount X, application_date }` added. Or "already applied", with that application's
     id.
5. Branch → **Return Application Error**. Branch "already applied" → skip the write.
6. **Reconcile Credit Memo Applications** (rillet) with the desired set.
7. **Build Application Response** (code) → `{ id: <Rillet application id for this invoice>, tranId: <settlement id>,
   message }` (includes the invoice's new amount due), then Return (200).

**Known gaps (A, Campfire's):**
- Two real applications of the same memo to the same invoice, for the same amount, read as one re-send, so the second
  is lost.
- A re-send of an earlier application, arriving after a later one on the same invoice, is added again. Only the balance
  check limits it.
- Both are rare, and both need several partial applications of one memo to one invoice. B removes them.

### Docs and release

- Docs:
  - Arc 0009 (new, to approve).
  - TARGET: Q23 answered, flows table, change log.
  - Integration README build sheet; component README and card.
  - `docs/apps/rillet.md` (probe results); `docs/apps/dealhub-billy.md`.
  - TODO.
- Release order, each step with the maintainer's approval:
  1. Probes.
  2. Component v26: commit, maintainer pushes and publishes, record.
  3. Integration: backup, replace-import.
  4. Designer tests with mocked bodies from the real events (sanitized): a memo; a re-send; an unmapped SKU; an
     application; a re-sent application; over the balance; `UNAPPLY_CREDIT`.
  5. Publish, instance update.
- End to end: the maintainer posts or syncs CM-000002 in DealHub ("Sync To ERP"), then applies it to DH-UK0000000004.
  We read both callbacks and check what DealHub lists for the invoice (input for B).

## Left to the builder

Step ids and file names; message wording within the codes; test layout; whether Get Subsidiary and the product steps
are shared files or copies with the memo payload; how the actions page (cap as Find Invoice).
