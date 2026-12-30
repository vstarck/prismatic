# Field mapping: DealHub → Rillet (2026-12-18)

What each DealHub field becomes in Rillet today, and what has no counterpart. TARGET §5.

Sources:
- DealHub: `GET /prismatic/schema?object=ACCOUNT|INVOICE|CREDIT_MEMO&tenantId=1526` (2026-12-18). Real events:
  Newac22's Order Executed (2026-12-16), `fixtures/invoice-posted-dev*.json`, Credit Memo Sync runs (2026-12-09).
- Rillet: `docs/apps/rillet/openapi.json` (`CustomerRequest`, `CreateRevenueRecognitionOnlyInvoiceRequest` and its
  item, `CreateCreditMemoRequest` and its item).
- Ours: `steps/build-customer.cjs`, `decide-account-sync.cjs`, `build-invoice.cjs`, `build-line.cjs`,
  `build-credit-memo.cjs`, `credit-memo-lines.cjs`, `map-custom-fields.cjs`.

"Seen": present in a real DEV event. DealHub leaves out unset fields, so "no" means unset on our test records, not
never sent.

## Account → customer

| DealHub | Seen | Rillet | Today |
|---|---|---|---|
| `id` | yes | `external_references` (config var type, `dealhub`) | ✅ |
| `name` | yes | `name`; on rename also `name_on_invoice` | ✅ |
| billing contact address (Order Executed `billingAddress`, Invoice Posted `billingContact.address`) | yes | `billing_addresses` | ✅ line1, line2, city, state, zip, country. `streetAddressLine3` dropped (Rillet has no line3) |
| billing contact `email` (Invoice Posted only) | yes | `emails` (`MAIN_SENDER`) | ✅ fills an empty list, never replaces |
| shipping contact (`shippingAddress`, `shippingContact`) | yes | `shipping_addresses` | ❌ |
| `crmId`, `crmType` | yes | a second `external_references` type (UNVERIFIED: two custom types on one customer) | ❌ |
| `externalId` | yes | external reference | ❌ |
| `legalName` | no | `name_on_invoice` | ❌ (`name` copied there) |
| `address` (account level) | no | — | ignored: the billing contact's address is used, as NetSuite |
| `currency`, `entityIds` | yes | none on the customer: set per invoice | used on invoices |
| `taxExemptionUseCode` (Avalara A–R) | no | none | — |
| `excludeFromDunning` | no | `send_payment_reminders` | always `false`: DealHub dunns |
| `supportedPaymentTypes`, `acceptedPaymentTypes`, `hasAutomaticPayment`, `automatedPaymentRetries` | partly | `allow_online_payments` | left out: DealHub collects |
| `phoneNumber`, `description`, `timezone`, `isReseller`, `excludeFromBatchOperations` | no | none (metadata at most) | — |
| `erpId` | no | — | `accountSyncData.erpInternalId` used instead |
| `customFields` | no | customer metadata | v39, dormant (CPQ fields aren't exposed, arc 0010) |
| — | | `payment_terms` | unset: each invoice has its due date |
| — | | `tax_ids` (EU VAT, generic VAT) | no DealHub source |
| — | | `fields` (dimensions), customer families | TARGET Q13, Q17 |

## Invoice → invoice (`REVENUE_RECOGNITION_ONLY`)

Rillet's revenue-recognition-only invoice has no `purchase_order_number`, `memo`, billing/shipping address or email
selection: those exist only on `FULL` invoices. Metadata is written after the create.

| DealHub | Seen | Rillet | Today |
|---|---|---|---|
| `invoiceNumber` | yes | `invoice_number`; `external_references` (`CUSTOMER_CUSTOM`) | ✅ |
| `invoiceDate`, `dueDate` | yes | `invoice_date`, `due_date` | ✅ (`paymentTerm` is carried by the due date) |
| `accountId` (+ `billingContact`) | yes | `customer_id` (Account Sync) | ✅ |
| `entityId` | yes | `subsidiary_id` (Subsidiaries page) | ✅ |
| `currency` | yes | the items' money currency | ✅ |
| `taxTotal` | yes | per-line `tax_amount` (no header `tax_amount`: Rillet would count it twice) | ✅ |
| `total`, `subTotal`, `totalDiscount` | yes | — | `total` checked (zero: skipped; negative: refused) |
| `exchangeRate`, `exchangeRateDate`, `exchangeRateId` | no | `exchange_rate` `{ base, target, rate, date }` | ❌ Rillet applies its own rate (PRD) |
| `functional*` totals | no | — | — |
| `customFields` | yes | invoice metadata | ✅ arc 0010 |
| `purchaseOrderNumber` | yes (INV-000015, INV-000016, 2026-12-14) | invoice metadata | ✅ when mapped (Invoice Standard Field Map, v40) |
| `note` | yes (INV-000016) | invoice metadata | ✅ when mapped (≤ 256 characters, one line) |
| `taxTransactionCode` | no | invoice metadata | ✅ when mapped (schema type `string`, so offered; checked 2026-12-30) |
| `resellerAccountId` | no | — (a customer family?) | ❌ TARGET Q17 |
| `subscriptionId` | yes | — (Rillet contracts out of scope) | — |
| `shippingContact` | yes | customer `shipping_addresses` | ❌ (see account) |
| `status`, `postedDate`, `voidedDate`, `voidsViaCreditMemo`, `reversedByCreditMemoNumber` | partly | — | void out of scope (TARGET Q2) |
| `emailNotifiersList`, `generationMethod`, `generatedBy`, `purchaseOrderRequired` | yes | — | DealHub sends invoices |
| `customAttributes`, `erpId` | no | — | — |

## Invoice line → invoice item

| DealHub | Seen | Rillet | Today |
|---|---|---|---|
| `id` | yes | item `external_references` (`CUSTOMER_CUSTOM`) | ✅ |
| `chargeId` → plan → product `sku` | yes | `product_id` (SKU field lookup) | ✅ |
| `chargeId` → charge name | yes | `description` | ✅ (`Line <n>` fallback) |
| `quantity` | yes | `quantity` | ✅ integer; `precisionQuantity` not used (test invoice pending) |
| `amount` | yes | `total_amount` | ✅ assumed after discount, before tax (test invoice pending) |
| `taxAmount` | yes | `tax_amount` | ✅ |
| `periodStartDate`, `periodEndDate` | yes | `revenue.period` (end − 1 day) | ✅ |
| `listAmount`, `discountAmount`, `listUnitPrice`, `sellUnitPrice` | yes | none on the item | — |
| `taxRate` (`taxPercentage`, `taxCode`, `name`) | no | none on this item type | — |
| charge `recognitionRuleId`, `ledgerAccountMapping` | no | `revenue.pattern`, `revenue.account_code` | product's defaults used |
| `invoiceLineNumber` | yes | — | used in messages |
| `customAttributes` | no | `fields` (dimensions) | ❌ Q13; line custom fields out of scope (arc 0010) |
| `planId`, `orderId`, `orderLineItemId`, `subscriptionCharge*`, `functional*`, `drawdown*`, `isBilled`, `triggerOn` | partly | — | — |

## Credit memo → credit memo

| DealHub | Seen | Rillet | Today |
|---|---|---|---|
| `creditMemoNumber` | yes | `credit_memo_number`; `external_references` (config var type: Rillet refuses `CUSTOMER_CUSTOM` here) | ✅ |
| `creditMemoDate` (else `postedDate`) | yes | `credit_memo_date` | ✅ |
| `accountId` | yes | `customer_id` (Account Sync) | ✅ |
| `entityId` | yes | `subsidiary_id` | ✅ |
| `currencyCode` | yes | the items' money currency | ✅ |
| `amount` | yes | — | the line sum is checked (zero refused) |
| `exchangeRate`, `exchangeRateDate`, `exchangeRateId` | no | `exchange_rate` | ❌ Rillet's own rate |
| `notes` | no | none (Rillet has no credit memo metadata) | — |
| `sourceType` (`STANDALONE`, `CONVERTED_INVOICE`, `INVOICE_VOID`) | no | — | not read |
| `status` | yes | — | only `POSTED` syncs; any other status is refused (`VALIDATION_ERROR`) |
| `voidedDate`, `voidedNote` | no | — | a void in DealHub isn't carried to Rillet |

## Credit memo line → credit memo item

| DealHub | Seen | Rillet | Today |
|---|---|---|---|
| `chargeId` → product `sku` | yes | `price.product_id` | ✅ |
| `chargeId` → charge name | yes | `description` | ✅ |
| `amount` | yes | `price.amount_per_unit`, `quantity` 1 | ✅ |
| `startDate`, `endDate` | yes | `revenue.period` (end − 1 day) | ✅ |
| `taxAmount` | yes | `tax_rate` needs `percentage`, `country`, `type`, `description` | non-zero refused (`TAX_NOT_SUPPORTED`) |
| — | | `fields` (dimensions) | Q13 |

## Candidates (not decided)

1. Account `crmId` as a second external reference: it's filled on real accounts, and gives TARGET Q6 (matching
   existing Rillet customers) a key. Probe first: two custom reference types on one customer.
2. `exchange_rate` from DealHub's rate, so Rillet's functional amounts match DealHub's. Only valid when the entity's
   `functionalCurrency` equals the subsidiary's currency (not DHUK: USD in DealHub, GBP in Rillet). Today the PRD
   says Rillet uses its own rate.
3. ~~Invoice `purchaseOrderNumber` (and `note`) → invoice metadata~~: built (2026-12-18), any top-level text or number
   invoice field can be mapped on the Custom Fields page.
4. Shipping address → customer `shipping_addresses`: cheap, low value (Rillet doesn't tax or send).
5. Small fixes: `streetAddressLine3` appended to line2; `legalName` → `name_on_invoice` when set.
6. Questions for the client: VAT numbers (`tax_ids`, no DealHub source); `resellerAccountId` and parent–child (Q17);
   credit memos with `sourceType: INVOICE_VOID` (synced as any memo) and voided memos (refused, not reversed).
