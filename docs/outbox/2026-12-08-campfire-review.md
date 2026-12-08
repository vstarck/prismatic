# Campfire integration: review notes (2026-12-08)

Read-only review of the "Campfire" export shared with us (10 flows). Only security and behavior issues; most
important first. Step names as in the export. Several steps come from our Rillet integration; where our current
version already differs, we say so.

## Security

1. **Part of the Campfire API key reaches messages and logs.** On a 401/403, the `campfire()` helper's `keyShape()` puts
   the key's length and first 4 characters into the error, and `authFailure()` copies it into the `AUTH_FAILED`
   message, which DealHub shows as the ERP sync message. Suggest: name the cause ("wrong key" vs "role lacks access")
   and nothing about the key.
2. **Personal data in logs.** The `campfire()` helper (pasted into every Campfire-calling step) logs each request body at
   info: customer name, email and billing address on create/update, whole invoices, memos. The callback steps
   (`parseCallback` wrapper, `buildAccountResponse`) and `syncPayment` log their payloads too. In Update Invoice
   Payments, `getDealhubPayments` logs DealHub's full response and puts the raw body into thrown errors.
   Suggest: log ids and counts only.

## Behavior

3. **Product matching can pick the wrong product silently** (Invoice Posted, `matchProducts`). Up to 13 terms per line
   (ERP ids, SKU, product/plan ids, then product, plan and charge names) are searched and the first term with exactly
   one hit wins. A numeric ERP id can match Campfire's internal product id, and a name can match an unrelated product;
   inactive products aren't excluded. Revenue then posts to the wrong product's accounts with no error. Suggest: one
   agreed identifier, exact match, a single active product, else fail (DealHub's Xero/NetSuite: the product `sku`
   against one ERP field).
4. **An "unapply credit" can be applied as a credit** (Credit Memo Application Sync, `applyCreditMemo`). The amount is
   taken as `Math.abs(...)` and `applicationType` isn't read. Without the expected-balance fields (not in the
   CREDIT_MEMO_APPLICATION schema), the duplicate check falls back to "same amount already applied", which also skips
   a legitimate second application of the same amount.
5. **Payment Sync** (`getPaymentPayload`, `recordPayment`):
   - reads fields the PAYMENT schema doesn't list (bank account, `paymentInternalId`, `dataPayload.invoice`), so those
     paths will be empty;
   - ignores `payment.state`: a failed or voided payment would be recorded;
   - books `payment.amount`, not the amount applied to this invoice (SettlementApplication);
   - with no unique bank match, deposits to the first bank account with only a warning;
   - duplicate protection depends on Campfire honouring `bank_description=` (unverified), and the flow has no queue, so
     two deliveries can both create a deposit.
6. **Update Invoice Payments fails on invoices DealHub doesn't know yet.** `getDealhubPayments` has no branch for
   `getPaymentsByInvoiceInternalId`'s HTTP 400 (a payment before DealHub's callback, or an invoice created outside
   DealHub): the run fails, with DealHub's body in the error. (Our current version stops quietly there.)
7. **Duplicate customers.** Create Account Campfire and Account Sync create customers without an idempotency key, and
   `findCustomer` uses the first of several matches with only a warning, so a duplicate goes unnoticed. A customer found
   by ERP id isn't checked to be a customer (`vendor_type`).
8. **One-page searches.** Invoices (`limit=100`) and customers (`limit=10`) are read one page and filtered in code; if
   Campfire ignores the `invoice_number` / `external_id` filter, existing records are missed and duplicated.
9. **Dates can move a day.** `toDate()` rounds Unix seconds to the nearest midnight: right for midnight timestamps, but
   the fallbacks (`appliedOn`, `createdOn`) after 12:00 UTC land on the next day.
10. **Account Sync can exceed the synchronous limit.** Each Campfire call has a 30 s timeout and retries 429 up to 5
    times (up to 10 s each); with the custom-field reads and read-backs, one slow call passes Prismatic's 30 s for a
    synchronous flow and Invoice Posted fails at "Sync Account".
11. **Credit Memo Sync** takes `Math.abs` of line amounts and tax, doesn't compare the line sum with the memo total, and
    posts unmatched products to a fallback revenue account with an info log only.

## Maintenance

12. The `campfire()` helper is copied into about 25 code steps: each fix above has to be made in every copy. A private
    component (as `rillet`) or one shared step would keep it in one place.
