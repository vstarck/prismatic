# DealHub × Rillet: open questions (2026-12-08)

> **Replaced by `2026-12-30-dealhub-questions.md`** (refreshed; not sent). Kept as the record.

Replaces the list of 2026-12-02. Answer by number ("Q3: …"). Each question says what we do meanwhile, so nothing is
blocked by it today.

Live context: Rillet integration v31 on the DEV instance. Invoices (lines mapped to Rillet products by their DealHub SKU),
accounts and Rillet → DealHub payments work end to end, US and UK entities.

## Questions

1. **Router: send the flow's API key.** The router posts to each instance flow with no headers, so every ERP flow URL
   (Xero, NetSuite, Rillet) has to stay open: anyone who learns one can post a fake invoice. Could the router read the
   flow's API keys (`flowConfigs { apiKeys }`) and send `Api-Key`? Flows could then require a key.
   *Meanwhile:* the same exposure as the other ERPs; Rillet checks every invoice line before writing anything.

2. **Billing runs and the router's single read.** The router calls a flow, waits 100 s and reads the result once; a call
   Prismatic refuses (rate or concurrency limit) is ignored. How many invoices does a billing run send, at once or
   spaced? Could the router poll until the run ends, and retry a refused call?
   *Meanwhile:* an Invoice Posted run takes 6–12 s and 5–8 Rillet calls (Rillet allows 600 a minute). A run still
   going after 100 s gets no status in DealHub; Resync recovers it.

3. **Payment amounts in `getPaymentsByInvoiceInternalId`.** We send `syncPayment` the balance DealHub expects: the
   Rillet total minus every payment this endpoint lists. (Xero and NetSuite send the ERP's own balance, which blocks
   every later payment with a 409 once the two sides differ, e.g. after a payment is deleted in the ERP.) Are
   VOID_PAYMENT and UNAPPLY_CREDIT amounts negative? Or, simpler: could this endpoint return the invoice balance?
   *Meanwhile:* we subtract every listed amount as it comes.

4. **Bank account on payments.** Will "a payment must have a bank account" stay on for Rillet tenants? If yes, a List
   Bank Accounts action in `dealhub-billy` would let us pick each payment's DealHub bank account by its Rillet account
   code (the bank account's External ID).
   *Meanwhile:* one DealHub bank account per Rillet subsidiary, set on our Subsidiaries page.

5. **Updating a DealHub account from the ERP.** Client request: a customer renamed in Rillet renames the DealHub
   account. Which endpoint does that? Could the ACCOUNT callback (`PATCH /prismatic/callback/ACCOUNT/{id}`) accept `name`?
   *Meanwhile:* the flow is built (on Rillet's customer webhook) and logs what it would send.

6. **Account events after the `Order Executed` remap.** The router's remap of `Order Executed` to "Account Sync" is
   temporary (Slack, 2026-12-03). What replaces it for account create and update, and when? When the sales-order flow
   comes, Rillet answers it with a skip (Rillet has no sales orders).
   *Meanwhile:* "Account Sync" (DealHub → Rillet, NetSuite's way) is built for it and is also called by Invoice Posted.

7. **Credit memos.** NetSuite handles `Credit Memo Sync` and `Credit Memo Application Sync`. In scope for Rillet, and
   when?
   *Meanwhile:* not built; such an event would reach the instance's first flow and fail.

8. **"Not synced" charges** (PRD Story 9). Does any tenant need to keep some charges out of Rillet? If yes, Rillet's
   total would be lower than DealHub's and its payments would hit the balance check of Q3: what should they do?
   *Meanwhile:* every line is mapped by its product SKU, as in Xero and NetSuite.

9. **Go-live.** Which production org(s), who publishes the `rillet` component and the integration there, and the review
   process for branch `DEV-51920` in your repo. When are DealHub → Rillet payments (Phase 2) needed? Testing them needs
   a sandbox tenant whose payments go out to the ERP (ours: "payments are managed in the ERP") and a real "Payment
   Sync" event. Later, not blocking: a way for Prismatic to read a tenant's payment direction, so the instance can follow
   it ("As DealHub") instead of the admin setting Outbound or Inbound by hand.
   *Meanwhile:* everything runs on DEV; Phase 2 is not started.

10. **Account update on an order** (added 2026-12-30). The PRD (Stories 2, 3, 6) updates a synced customer only on an
    invoice or by request ("Update in ERP"), never on an order. Your NetSuite "Account Sync" (DEV-52862) updates changed
    fields on the `Order Executed` call too. Which one should Rillet follow? And which event will "Update in ERP" send:
    the flow can't tell it from an order today (the router passes the payload, not the event type).
    *Meanwhile:* as NetSuite: an order updates the changed fields (one Rillet call, none when nothing changed).

## For the PRD owner (no answer needed)

1. Tax: sent per line only. An invoice-level `tax_amount` makes Rillet count it twice.
2. Idempotency: Rillet has keys on some endpoints only (we use them on customers, invoices and payments); "kept 24 h"
   is Rillet's guide, unverified.
3. Overpayment (Phase 2): the PRD allows 1¢ over the balance; Rillet allows none.
4. Uncleared payments: we ingest them too. "Cleared only" might ingest nothing: clearing may not fire Rillet's webhook.
5. `PAYMENT_REMOVED_IN_ERP` can't be detected reliably: Rillet's webhook doesn't always deliver deletions.
6. Cash account (Phase 2): it depends on currency and subsidiary; Rillet accepts a wrong one silently.
7. `AR_ONLY`: undocumented in Rillet; better not offered.
8. Line quantity: Rillet accepts zero (usage with no usage) and refuses negatives: a negative line fails the invoice
   with `VALIDATION_ERROR`.
9. Product mapping: the line's product `sku` against a Rillet product field (client, 2026-12-08), as Xero and NetSuite
   do, not the PRD's "product id on the charge, then by charge, then by SKU". The charge route exists in the event (a
   product's "ERP ID" arrives as the charge's `erpId`); no DealHub integration reads it.
