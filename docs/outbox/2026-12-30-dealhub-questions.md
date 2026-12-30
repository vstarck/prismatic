# DealHub × Rillet: open questions (2026-12-30)

Replaces the list of 2026-12-08 (which replaced 2026-12-02). Answer by number ("Q3: …"). Each question says what we do meanwhile,
so nothing is blocked by it today. Sent separately: the security report and the Campfire review
(`2026-12-08-campfire-review.md`).

Live context: Rillet integration v46 on the DEV instance (`rilletdemo_q2r`). End to end on DEV: invoices (lines mapped
to Rillet products by their DealHub SKU, custom and standard fields such as the PO number as Rillet metadata), accounts
(create and update), payments both ways (Outbound and Inbound, one direction per instance), credit memos and their
applications; US and UK entities. Code: branch `DEV-51920` in your repo, draft PR into `DealHub`.

## Router (Subskribe Generic Router, v40)

1. **Failures reach DealHub without a reason.** Since v40 the failure callback's message is
   `erpMessage ?? error.data.error`. Every ERP flow answers a failure as `{ error: "<text>" }` (NetSuite, Campfire,
   Rillet), so both read `undefined` and DealHub shows "… execution FAILED" with nothing after it (seen on
   DH-US0000000003, 2026-12-21). A thrown error reaches the router as a plain string, which `error.data.error` can't
   read either. Could the router also take a string `error` (and `error.message`) as the text?
   *Meanwhile:* Rillet's next release answers `erpMessage` beside `error`, and its success texts as `flowSyncMessage`.
   Thrown errors still arrive without a reason; our Dealhub Callback then says "the router passed no reason".

2. **Send the flow's API key.** The router posts to each instance flow with no headers, so every ERP flow URL has to
   stay open: anyone who learns one can post a fake event. Could the router read the flow's API keys
   (`flowConfigs { apiKeys }`) and send `Api-Key`? Flows could then require a key. (DEV's router trigger is also
   unsigned, unlike the HMAC one in your repo.)
   *Meanwhile:* the same exposure as the other ERPs; Rillet checks every invoice line before writing anything.

3. **Billing runs and the single read.** For an async flow the router waits 100 s and reads the result once; a call
   Prismatic refuses (rate or concurrency limit) is ignored (`maxRetries` 0). How many invoices does a billing run send,
   at once or spaced? Could the router poll until the run ends, and retry a refused call?
   *Meanwhile:* an Invoice Posted run takes 6–15 s and 5–8 Rillet calls (Rillet allows 600 a minute). A run still
   going after 100 s gets no status in DealHub; Resync recovers it.

## Accounts

4. **Account update on an order.** The PRD (Stories 2, 3, 6) updates a synced customer only on an invoice or by
   request ("Update in ERP"), never on an order. Your NetSuite "Account Sync" (DEV-52862) updates changed fields on the
   `Order Executed` call too. Which one should Rillet follow? And which event will "Update in ERP" send: the flow can't
   tell it from an order today (the router passes the payload, not the event type).
   *Meanwhile:* as NetSuite: an order updates the changed fields (one Rillet call, none when nothing changed).

5. **After the `Order Executed` remap.** The remap of `Order Executed` to "Account Sync" is temporary (Slack,
   2026-12-03). What replaces it for account create and update, and when? A sales-order flow would get a skip from
   Rillet (no sales orders there).
   *Meanwhile:* "Account Sync" serves it, and Invoice Posted and Credit Memo Sync call it before writing.

6. **Renaming a DealHub account from the ERP.** Client request: a customer renamed in Rillet renames the DealHub
   account. Which endpoint does that? Could the ACCOUNT callback (`PATCH /prismatic/callback/ACCOUNT/{id}`) accept
   `name`?
   *Meanwhile:* the flow is built on Rillet's customer webhook and logs what it would send.

7. **Parent, child and liability** (PRD Story 8). Which event fields say an account is a child, its parent, and
   whether it is liable? The PRD bills a non-liable child's invoice to the parent's customer, and a reseller's to the
   reseller.
   *Meanwhile:* each invoice goes to the customer of its own account.

8. **Account custom fields.** CPQ account fields live as Billy account attributes: not in the account API, `/schema`
   or the events. Is exposing them (values on the account, plus a list for the mapping page) planned?
   *Meanwhile:* the mapping page is hidden; invoice custom fields work.

## Payments

9. **Payment amounts in `getPaymentsByInvoiceInternalId`.** We send `syncPayment` the balance DealHub expects: the
   Rillet total minus every payment this endpoint lists. (Xero and NetSuite send the ERP's own balance, which blocks
   every later payment with a 409 once the two sides differ.) Are VOID_PAYMENT and UNAPPLY_CREDIT amounts negative? Or,
   simpler: could this endpoint return the invoice balance?
   *Meanwhile:* we subtract every listed amount as it comes.

10. **Bank account on payments.** Will "a payment must have a bank account" stay on for Rillet tenants? If yes, your
    developer's idea (pick DealHub bank accounts and entities by name) needs them readable through the Billy connection
    (a `dealhub-billy` action or data source); the public X-API-Key API can't go to production.
    *Meanwhile:* one DealHub bank account per Rillet subsidiary, typed on our Subsidiaries page.

11. **The tenant's payment direction.** Can Prismatic read it (Outbound, Inbound, Bidirectional)? The PRD shows it
    read-only in the wizard and routes each payment by it.
    *Meanwhile:* a per-instance setting (None, Outbound, Inbound) we set by hand; no bidirectional.

12. **Voided payments** (PRD Story 11). A voided DealHub payment arrives as `applicationType` other than `PAYMENT`.
    Which value, and should the Rillet payment be removed while uncleared, as the PRD says?
    *Meanwhile:* refused as an unsupported type (`VALIDATION_ERROR`); finance removes it in Rillet.

## Credit memos

13. **Unapplying a credit sends no event.** Unapplying CM-000005 on DH-UK0000000005 (2026-12-11) reached no flow, so
    Rillet kept the application and the balances differ. Hide Unapply once synced, or send an event we can act on
    (your API already has `applicationType: UNAPPLY_CREDIT`)? And is there a Credit Memo PRD (ours defers to it)?
    *Meanwhile:* a later application that disagrees fails with `BALANCE_MISMATCH`, naming both balances.

## Invoices

14. **"Not synced" charges** (PRD Story 9). Does any tenant need to keep some charges out of Rillet? Rillet's total
    would then be lower than DealHub's, and payments would hit the balance check of Q9.
    *Meanwhile:* every line is mapped by its product SKU, as in Xero and NetSuite.

## Sandbox and access

15. **DEV sandbox.** Since the Salesforce integration was enabled (2026-12-21), most DEV accounts are read-only in
    DealHub and lack a billing address, so they can't invoice. Can it be reverted, or more editable accounts made?
    *Meanwhile:* Newac22 and test7 serve every end-to-end test.

16. **The DEV DealHub API key** never expires and has full tenant access. Please revoke or rotate it when convenient.
    *Meanwhile:* it isn't stored on any instance; we use it only for local read probes.

## Go-live

17. Which production org(s), who publishes the `rillet` component and the integration there, and the review process
    for the `DEV-51920` PR?
    *Meanwhile:* everything runs on DEV.

## For your information (no answer needed)

- **The add buttons** read "Add to Subsidiaries" and "Add to Invoice Fields": Prismatic's form renderer only offers
  "Add to <label>", so "Add Subsidiary" / "Add Field" can't be set.
- **Invoice idempotency** moved into the `rillet` component (Create Invoice: a UUID v8 of `dealhub:invoice:<number>`):
  no idempotency step in the flow. Please coordinate edits to the "Rillet" integration with us.

## For the PRD owner (no answer needed)

What Rillet does differently from the PRD, and why:

1. **No field mapping pages** (Stories 1, 7). The mapping is fixed in the integration; the wizard maps subsidiaries,
   bank accounts and invoice fields (custom and standard) to Rillet metadata. "Do not overwrite on update" comes with
   mapping pages.
2. **Identifiers are fixed:** the account id, the invoice number, the line id (as Rillet external references).
3. **Product mapping** by the line's product SKU against a Rillet product field (client, 2026-12-08), as Xero and
   NetSuite do, not "product id on the charge, then by charge, then by SKU". A product's "ERP ID" reaches the event as
   the charge's `erpId`; no DealHub integration reads it.
4. **Lines:** no revenue pattern, revenue account or dimensions yet. Quantity: Rillet accepts zero and refuses
   negatives (a negative line fails the invoice with `VALIDATION_ERROR`).
5. **Tax** goes per line only: an invoice-level `tax_amount` makes Rillet count it twice.
6. **PO number and memo** don't exist on invoices in this Rillet mode; the PO number goes to Rillet metadata instead
   (mapped on the Custom Fields page).
7. **Rillet's reason** for a rejection isn't shown (only our code and the HTTP status): Rillet's text can echo customer
   data.
8. **Overpayment:** the PRD allows 1¢ over the balance; Rillet allows none, so we cap at Rillet's amount due.
9. **Uncleared payments** are ingested too, with no toggle: "cleared only" might ingest nothing, as clearing may not
   fire Rillet's webhook. `PAYMENT_REMOVED_IN_ERP` can't be detected reliably: the webhook doesn't always deliver
   deletions. Changes in Rillet are logged, not acted on.
10. **Inbound polling** is a catch-up run on demand; a schedule comes later. The webhook drives inbound payments.
11. **Cash account** comes from the Subsidiaries row (it depends on currency and subsidiary; Rillet accepts a wrong one
    silently), not by payment provider and type.
12. **Idempotency:** Rillet has keys on some endpoints only (we use them on customers, invoices and payments); "kept
    24 h" is Rillet's guide, unverified.
13. **`AR_ONLY`:** undocumented in Rillet; better not offered.
14. **Beyond the PRD:** credit memos and their applications (your developer, 2026-12-09), and Rillet → DealHub account
    renames (client request; waiting on Q6).
