# DealHub × Rillet: open questions and requests (2026-12-02)

> **Replaced by `2026-12-08-dealhub-questions.md`** (boiled down; not sent). Kept as the record.

Consolidates everything we're waiting on, so it can be answered item by item. Numbers are stable: answer as "B3: …".
Already answered points are left out. Live context (updated 2026-12-08): Rillet integration v31 on the DEV instance,
invoices (lines mapped to Rillet products by DealHub SKU), accounts and Rillet → DealHub payments working end to end.

## A. Decisions (product)

1. **Invoice numbers across legal entities.** *(Answered by the client's developer, 2026-12-02: one sequence per entity,
   no duplicates; confirmed "cannot happen". Resolved; A1b, the prefix, isn't needed.)* Does DealHub number invoices with one sequence across entities, or one
   per entity (two entities can both issue `INV-000001`)? The invoice event carries no unique invoice id besides the
   number, and Rillet accepts the same number in two subsidiaries (tested). If numbers repeat per entity, the reference
   we use to find an invoice again must include the entity, or a UK `INV-000001` would be linked to the US one.
1b. **Invoice reference before production.** The router's `entityId` turned out to be the invoice *number*
   (`INV-000005`), and we store it as the Rillet invoice's reference. Another source writing the same number into the same
   Rillet org would make us link to the wrong invoice. Prefixing (`dealhub:INV-000005`) is cheap now and a data migration
   later. OK to prefix?
2. **Uncleared payments.** The PRD's default ingests only cleared Rillet payments; we ingest uncleared ones too, because
   it's unknown whether clearing fires Rillet's webhook (so "cleared only" might ingest nothing). Uncleared payments are
   the ones Rillet lets users edit or delete. Keep ingesting them, or add the PRD's "Ingest uncleared payments" toggle
   (default off) and accept the risk?
3. **Rillet's reason in DealHub's message.** A Rillet rejection reaches DealHub as `Rillet POST /invoices failed: HTTP
   400`. Rillet's explanation is withheld on purpose: it can echo customer data (names, emails). The PRD wants
   "Rillet rejected the invoice: {reason}". Show Rillet's text (with the data risk), or keep it out?
4. **Outbound overpayment (Phase 2).** The PRD allows up to 1¢ over the balance; Rillet refuses any overpayment, even 1¢.
   Cap the amount at Rillet's amount due, or fail the payment?
5. **Credit memos.** NetSuite handles `Credit Memo Sync` and `Credit Memo Application Sync`. Do they apply to Rillet,
   and with which priority? Until a flow exists, these events would land on our Invoice Posted flow and fail.
6. **Multi-entity tenants.** Every invoice goes to one configured Rillet subsidiary today. Is there a tenant that needs
   entity → subsidiary mapping (PRD)?
7. **Pre-existing Rillet customers** (TARGET Q6). Customers created in Rillet before the integration (by hand or
   migration) don't carry our reference, so we'd create a duplicate. Match by name, email, a backfill, or by
   `accountSyncData.erpInternalId` when DealHub already holds it?
8. **"Not synced" charges** (PRD Story 9). The PRD lets the admin mark a charge Not synced: its line is skipped and the
   message gives the number of lines and the total difference. Rillet (v31) maps every line by its product SKU, as Xero
   and NetSuite do, and can't skip one. Does any tenant need it? If so, the Rillet total is lower than DealHub's, which
   collides with `syncPayment`'s balance check (D4): what should payments on such invoices do?

## B. Endpoints and API (engineering)

Additive changes only: existing callers (Xero, NetSuite) must not break.

1. **Invoice balance.** `syncPayment` checks `invoice_balance` against DealHub's balance (409 "refresh first"), but no
   endpoint returns that balance, so we compute Rillet total − DealHub payments. Any difference between the two invoice
   totals (credits, rounding, adjustments) blocks every later payment on that invoice. Either make `invoice_balance`
   optional (DealHub checks the amount itself), or add `POST /prismatic/getInvoiceBalance { invoiceInternalId }` →
   `{ invoiceBalance, currency }`.
2. **`getPaymentsByInvoiceInternalId`:** a real item (2026-12-02) has `applicationType` ("PAYMENT"), `creditMemoNumber`,
   `negatedSettlementId` and `status` (null). Which `applicationType` values exist (credit memo applications?), is a
   voided payment shown as a negating entry (`negatedSettlementId`, negative amount?), and when is `status` set? Are
   voided or failed payments listed otherwise? **Most important: are VOID_PAYMENT and UNAPPLY_CREDIT
   settlement amounts negative?** (schema shows those types; we subtract every listed amount from the invoice total.) We count every listed payment in the balance. A per-payment `source` (`ERP` or `DEALHUB`) would help too.
3. **`syncPayment`:**
   - idempotent on the ERP payment id (`internalId`): return the existing payment instead of creating a second;
   - a JSON response `{ id, internalId, created, status, invoiceBalance }` (today's success body is undocumented);
   - typed errors (`AMOUNT_MISMATCH`, `CURRENCY_MISMATCH`) instead of free-text 400s.
4. **List Bank Accounts** (on your roadmap): with it we map each Rillet payment's bank account to the DealHub bank
   account (External ID = Rillet account code) instead of one placeholder for every payment. Ideally as a
   `dealhub-billy` action.
5. **Account updates, Rillet → DealHub** (client request, "Account Sync"): which endpoint updates a DealHub account from
   the ERP? Could the existing ACCOUNT callback (`PATCH /prismatic/callback/ACCOUNT/{id}`) also accept fields such as
   `name`?
6. **Account updates, DealHub → Rillet:** how does a DealHub account change reach Prismatic: a router event (which
   `EventType`, which payload)? Who calls NetSuite's "Create Customer Account NS" directly today?
7. **Phase 2 (DealHub → Rillet payments):**
   - a real "Payment Sync" payload, and which fields it guarantees;
   - a sandbox tenant on Outbound or Bidirectional (ours is Inbound, so we can't test);
   - how Prismatic reads the tenant's payment direction;
   - does the payment callback (`PATCH /prismatic/callback/PAYMENT/{id}`) work (Xero and NetSuite have it switched off)?
     We need it to store the Rillet payment id, or DealHub to link the echo itself, before Bidirectional is safe;
   - a "Payment Void" event (PRD Story 11).
8. **Manual payment resync:** a router event that re-runs the payment sync for one invoice, so a lost Rillet webhook
   can be recovered from DealHub.
9. **Invoice data:** which quantity should Rillet get, `quantity` or `precisionQuantity`? INV-000006 shows 1,200,000 in
   Rillet. Please compare with its total in DealHub. And is a line's `amount` after discount?

## C. Router and sync status

1. **The router reads each flow's execution once, 100 s after posting.** A run not finished by then gets no status (the
   router's step fails) or a mid-run result. Runs take 6–12 s, so a large billing run sent at once would overflow it:
   could the router poll until the run ends? This affects every ERP integration. And how does a billing run send its
   events: all at once, or spaced?
2. **`callFlow` ignores errors,** so an event Prismatic refuses (rate limit, concurrency limit) is dropped silently.
3. **The "prismatic invoice sync" job** shows Successful as soon as the event is handed to Prismatic, even when the ERP
   sync fails (seen 2026-12-01): only the invoice's ERP Sync Status shows the outcome.
4. *(Partly answered 2026-12-03, Slack: a temporary hack; sales order execution gets its own flow later and the remap goes. Open: the account event that replaces it, and the flow contract.)* **`Order Executed` → "Account Sync" (added 2026-12-03).** The router now maps `Order Executed` (an `ACCOUNT`
   event sent when an order is executed) to a flow named "Account Sync". What contract does DealHub expect from that
   flow: create or update the customer in the ERP, from `{ account, billingAddress, shippingAddress, entity }`, and
   return the ERP id (`id`/`tranId`, as the router's success callback reads)? Is it meant for every ERP? In Rillet,
   "Account Sync" was the name we gave the Rillet → DealHub direction, so today the event fails there and DealHub records
   a FAILURE for the account.

## D. PRD corrections (from building against Rillet)

1. Tax: send line tax only. An invoice-level `tax_amount` makes Rillet count tax twice.
2. Idempotency: Rillet's spec has an idempotency key only on some endpoints (the guide says every POST; we confirmed it
   on customers and payments). "Rillet keeps it 24 h" is the guide's claim, not verified.
3. AMOUNT_MISMATCH "+1¢": Rillet has zero tolerance (A4).
4. "Not synced" charges make the Rillet total lower than DealHub's, which collides with `syncPayment`'s balance check (B1).
5. "Ingest uncleared payments" default off: may ingest nothing (A2).
6. `PAYMENT_REMOVED_IN_ERP` can't be detected reliably: Rillet's webhook doesn't always deliver deletions.
7. Cash account: it depends on currency and subsidiary, not only provider and type; Rillet accepts a wrong one silently.
8. `AR_ONLY`: undocumented in Rillet; better not offered.
9. Invoice number "Unique in the Rillet organization" (Story 8 table): Rillet doesn't enforce it across subsidiaries
   (tested: a second `INV-000001` in another subsidiary is accepted). The identifier the admin selects (Story 1) needs a
   field unique across entities; the invoice event has only the number, so entity + number if numbering is per entity.
10. Line quantity "must be above zero" (Story 9): Rillet's current spec accepts zero on revenue-recognition-only items
    (usage lines with no usage); negative quantities are refused. Does Subskribe send negative quantities (e.g. seat
    reductions on an amendment)?
11. Product mapping (Story 9: "the Rillet product id on the charge, then the mapping by charge, then by SKU"): Rillet
    (v31) follows Xero and NetSuite instead: the line's product `sku` is matched to a product custom field in Rillet,
    and new SKUs are added to it (client, 2026-12-08: "Yes custom field is ok"). The charge route exists in the event
    (a product's "ERP ID" arrives as the charge's `erpId`) but no DealHub integration reads it; not used.
