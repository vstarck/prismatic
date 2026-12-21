# Rillet API notes

> Sources: Rillet's official docs (<https://docs.api.rillet.com/llms.txt>; append `.md` to any docs URL) and the
> **OpenAPI spec committed in [`rillet/openapi.json`](rillet/openapi.json)** (v4.0, fetched 2026-11-02; how to query
> it: [`rillet/README.md`](rillet/README.md)). "Spec" below means that file. Where the guides and the spec disagree,
> see *Discrepancies*: neither wins until a sandbox call settles it.
> Researched 2026-10-30, re-checked against the spec 2026-11-02.

Rillet is an AI-native ERP / accounting system with revenue recognition, contracts, invoicing and AR.
**No built-in Prismatic connector exists** (checked the October 2026 Prismatic connector catalog), so we use
HTTP component steps or code steps (`fetch` is built in), or build a custom connector (code, outside low-code).

## Basics

| Topic | Fact | Source |
|---|---|---|
| Auth | API key as `Authorization: Bearer <key>`. **API access must be enabled by the Rillet team**, then keys are created in Organization Settings → API Access | [Getting started](https://docs.api.rillet.com/docs/getting-started) |
| Key check | `GET /api-key` confirms the key and returns organization context. Rillet suggests it "to distinguish invalid keys from broader connectivity failures": use it for *Test connection*. **Observed (sandbox, 2026-11-04): `200` with an empty body, `401` for a bad key.** So test the status code, not the body. `GET /organizations/self` also exists | Spec; sandbox call |
| Base URLs | Production `https://api.rillet.com`, sandbox `https://sandbox.api.rillet.com` | Getting started; spec `servers` |
| Versioning | Header `X-Rillet-API-Version`, integer. **Current: `4`** (spec `info.version: v4.0`, `x-readme` header value `"4"`). **Always send `4` explicitly**: the default without a header is unclear (see *Discrepancies*) | Spec; Getting started |
| Rate limits | Per API key, rolling 1 min: **600 req/min in production, 100 req/min in sandbox**. HTTP 429 above that. No `Retry-After` behaviour documented, and a normal `200` carries **no rate-limit headers** (observed 2026-11-04), so a client can't see how close it is | Getting started; sandbox call |
| Pagination | Keyset, for every list endpoint: `cursor` + `limit` (default 25, max 100). Cursors are valid for **2 h** | Getting started |
| Idempotency | **Weaker than the guide says.** See [Idempotency](#idempotency) | Spec; Getting started |
| Errors | RFC 9457 problem details (`type`, `title`, `status`, `detail`) for some 4xx | Getting started |
| MCP | Rillet runs a remote MCP server (useful for exploring sandbox data with an agent) | [MCP](https://docs.api.rillet.com/docs/mcp) |

## Idempotency

- **Guide:** an `Idempotency-Key` header on every POST, responses kept 24 h, a concurrent duplicate gets `409`
  ([Getting started](https://docs.api.rillet.com/docs/getting-started)).
- **Spec:** no `Idempotency-Key` header is defined anywhere. Only `POST /invoices` and `POST /contracts` take an
  `idempotency_key` **query** parameter (uuid; **enforced**: a non-UUID gets 400 `IllegalArgumentException` *"Invalid UUID
  string"* before anything is created, observed from Prismatic, sandbox, 2026-11-17). Any UUID version passes: the parameter is bound to Java's `java.util.UUID` (error text: *"Failed to convert value of type 'java.lang.String' to required type 'java.util.UUID'"*), which checks only the 8-4-4-4-12 hex shape. A **v8** key passed and the request failed later on the body (`ProductNotFound`; curl, sandbox, 2026-11-18). The key is checked after the body is parsed: an unparseable body gets 400 *"Failed to read request"* first. On invoices it is described as: *"Stable key for retries of an approval
  proposal. Ignored when approvals are disabled or the invoice belongs to a contract. Use a new key for a distinct
  proposal."*
- `POST /customers` and `POST /invoices/{invoice_id}/payments` have no idempotency parameter in the spec.
- **Observed (curl, sandbox, 2026-12-01, approved write):** the `Idempotency-Key` header **is honoured on
  `POST /invoices/{invoice_id}/payments`**: the same key and body posted twice returned 200 both times with the same
  payment id (`01a23198-8d1a-…`), and the invoice held one new payment. Not tested: the retention window (guide: 24 h),
  the same key with a different body, a concurrent duplicate (guide: 409), and `POST /customers`.
- **Observed on `POST /customers` (curl, sandbox, 2026-12-01, approved writes):** honoured too. Same key and body twice
  in a row → 200 both times, same customer id, one customer (`IDEM-TEST-1796134181`). Same key sent **concurrently** →
  one 200 and one **409** with Spring's default body `{"timestamp","status":409,"error":"Conflict","path"}` (not
  problem+json), one customer (`IDEM-RACE-1796134195`). **Same key, different body** (another email), sequential or
  concurrent → the second gets **409** (Spring body), never the first customer; one customer (`IDEM-DIFF-1796134614`,
  `IDEM-DIFFC-1796134614`). **A failed create isn't stored:** a 400 (`Constraint Violation`, no name) with a key, then a
  valid body with the same key → 200, one customer (`IDEM-FAIL-1796134614`), as the guide says. All test customers stay.
- **Guide vs observed (re-read 2026-12-01, [Getting started](https://docs.api.rillet.com/docs/getting-started.md)):**
  the payment result matches the guide: any POST, response saved for 24 h, a failed create (e.g. a validation error) is
  not saved and can be retried with the same key, a request arriving while the first is still processing gets 409. The
  published spec changed since 2026-11-02 (refreshed 2026-12-01, `rillet/README.md`): it defines an
  `Idempotency-Key` header parameter on some newer endpoints (contracts, adjustments, prepaid expenses, subsidiaries;
  there the same key with a different body or path → 409), but still not on `POST /invoices/{invoice_id}/payments`.
  So payments rely on the guide's general rule, confirmed by the test, not on the spec.
- **Until a sandbox test shows the header works on a given endpoint, treat that create as non-idempotent** (payments: works, see above). For customers and invoices,
  search by external reference before creating. Payments have no external reference (see below), so nothing on
  Rillet's side dedups them.

## Endpoints for a billing → Rillet sync

All from the spec. Lists take `limit` and `cursor`. `sort_by` sorts **descending**.

| Object | Endpoints | Notes |
|---|---|---|
| External reference types | `POST /external-reference-types` | Create-or-get: returns `200` unchanged if the `slug` exists, `201` if created. Body `slug` (1–100 chars, no whitespace, case-sensitive) and `name` (3–100 chars). Reserved names are rejected. **No list endpoint** |
| Subsidiaries | `GET /subsidiaries` | |
| Products | `GET /products` (`status`, `currency`, `type`), `POST /products` | No SKU filter |
| Customers | `GET /customers` (`search` = by name, `external_reference_type` + `external_reference_id` (both or neither), `updated.gt`, `sort_by` created\|updated); `POST /customers`; `GET`/`PUT`/`DELETE /customers/{customer_id}`; `GET`/`PUT`/`PATCH /customers/{customer_id}/metadata`; `POST /customers/metadata/bulk` | **No `PATCH` on the customer itself** |
| Invoices | `GET /invoices` (`customer_id`, `subsidiary_id`, `status`, `overdue`, `updated.gt`, `external_reference_type` + `external_reference_id`); `POST /invoices`; `GET`/`PUT`/`DELETE /invoices/{invoice_id}`; `GET`/`PUT`/`PATCH /invoices/{invoice_id}/metadata` | |
| Invoice creation proposals | `GET /invoices/creation-proposals/{invoice_id}` | See [Approval workflow](#approval-workflow) |
| Payments on one invoice | `GET`/`POST /invoices/{invoice_id}/payments`; `PUT`/`DELETE /invoices/{invoice_id}/payments/{payment_id}` | |
| Payments, whole org | `GET /invoice-payments` (`updated.gt`, `sort_by` created\|updated) | |

## External references

- Schema `ExternalReference`: `type` (an external reference type `slug`) and `id` required, `url` optional.
- Carried by customers (`CustomerRequest.external_references`), invoices and invoice items. **Required** on
  `REVENUE_RECOGNITION_ONLY` invoices and on their items. **Payments have none.**
- This is where the DealHub ids go. It replaces the 2026-10-30 idea of using metadata.
- Types are **organization-wide**, not tied to an entity: `ExternalReferenceType` has only `id`, `slug`, `name`, and any
  type can go on any object that carries `external_references` (customers, invoices and items, contracts, credit memos,
  bills, vendors, products, bank transactions, …). Search by reference exists on `GET /customers`, `GET /invoices` and
  `GET /products` (products: observed 2026-12-07, see Products).
- Types can also be created in the Rillet UI (maintainer, sandbox, 2026-11-16: the UI asks for a name and a slug and
  no entity). They are not readable from the API: `GET /fields` (dimensions) and `GET /metadata-definitions` don't list
  them, and there is no list endpoint.
- Once created, a type **can't be edited or deleted** by a regular user in the UI (maintainer, sandbox, 2026-11-16), nor through
  the API. Whether an admin can delete one is UNVERIFIED (asked). Sandbox types: `dealhub` ("DealHub"), `external_id` ("External ID").
- **`REVENUE_RECOGNITION_ONLY` invoices restrict the type (observed, sandbox, 2026-11-17; not in the spec):** the invoice
  and every item need **exactly one** reference of a type Rillet accepts for integrations: TABS, SPHERE, TRABA, SEQUENCE,
  MAXIO, HYPERLINE, SOLVIMON, NEXTCLERK, ORB, CIN7, HOTGLUE, CUSTOMER_HISTORICAL, CUSTOMER_CUSTOM. Any other type: 400
  `ExternalReferenceRequired`; a second reference next to it: 400 `MultipleExternalReferencesOfRestrictedTypeNotAllowed`.
  `CUSTOMER_CUSTOM` is stored as `Customer_Custom` and found with either case. We use `CUSTOMER_CUSTOM` (ADR 0009).
- **Search matching (observed, sandbox, 2026-11-16, customer tagged `dealhub` = `TEST-1` in the UI):** the record returns
  `external_references: [{ type: "dealhub", id: "TEST-1" }]` (the slug, not the label). `external_reference_type` matches
  **case-insensitively** (`DealHub`, `DEALHUB` found it, despite the spec's "case-sensitive" slug); `external_reference_id`
  matches **exactly** (`test-1`, `TEST-` and a trailing space found nothing). A type set in the UI is found by the API search.
- The invoice UI shows no external reference field (maintainer, sandbox, 2026-11-16), so invoice references can only be set
  through the API. The sandbox already has invoices created through the API with type `Customer_Custom` (11 of the first 100,
  on the invoice and its items, ids like `INV-TEST-<timestamp>`): `GET /invoices` by that type and id finds them (type
  case-insensitive here too). Known positive for Find Invoice: type `Customer_Custom`, id `INV-TEST-1794081727182`.

## Products

Web app (sandbox): a product's page is `https://sandbox.rillet.io/accounts-receivable/products/<product id>` (maintainer, 2026-12-08).

Observed in the sandbox on 2026-12-07 (Data Storage and API Calls tagged through the API, then API Calls restored; Data
Storage keeps `dealhub` = `Add On` as the maintainer's UI example).

- A product has no subsidiary and no SKU field: one product serves every subsidiary (the subsidiary goes on the
  invoice), with one revenue account for all of them (one chart of accounts, Rillet's AI agent from the user manual).
- `PUT /products/{id}` replaces the whole product. Send the GET body without `id` and without `include_in_ssp`: Rillet
  answers 400 `include_in_ssp can only be set when SSP is enabled for the organization`, although GET returns it.
- `external_references` with the custom type `dealhub` is accepted, including on a product used on invoices.
- `GET /products?external_reference_id=<id>` matches the id **exactly and case-sensitively** (`add on`, `AddOn` found
  nothing); leading and trailing spaces are ignored. It matches any reference type, and returns INACTIVE products unless
  `status=ACTIVE` is added.
- Rillet accepts the same reference id on two products; the search then returns both.
- **One reference per type per record:** a second `dealhub` reference on the same product → 400
  `DuplicateExternalReferenceType`. So a product carries at most one DealHub SKU under `dealhub`. A different type is
  accepted (Data Storage also has `external_id` = `test`, maintainer's UI example).
- The Rillet UI shows a product's external references on its page (read-only, "External references: DealHub / Add On")
  and in the activity log, where each change is a diff signed by the API key's name ("API Key: TestKey1"). They can't be
  added or edited in the UI (maintainer, 2026-12-07).
- **Custom fields on products (maintainer, UI, 2026-12-07):** a custom field (Settings) can be "Visible on" Product only;
  its values are added in the UI, and the product edit form offers a dropdown (shown under References on the product
  page). The API returns the product's choice in `fields` (`field_id`, `field_value_id`) and the field in `GET /fields`,
  but not the "Visible on" toggles. Products have no filter by field.
- **A product's field values are copied onto every invoice line on it** (sandbox, 2026-12-07, two API invoices on Data
  Storage, then deleted): even with the field's Invoice visibility off, and even when the line is sent with
  `fields: []`. Using a field as the DealHub SKU puts the SKU on every invoice line as a dimension.
- `GET /fields` returns every custom field in one response (no pagination: OpenAPI `FieldsResponse` has only `fields`)
  and has no filter by entity or visibility; a field is found by its exact `name`.
- **Adding a value to a field:** `POST /fields/{id}/values` `{ "name" }` → 200 with the whole field (every value, the
  new one first). The same name again → 400 `DuplicatedFieldValue` (`Value "<name>" already exists.`), so two
  concurrent adds of one SKU leave one value; the loser should re-read the field. The duplicate check **ignores case and
  trims**: `test-sku-…` and `TEST-SKU-… ` (trailing space) were refused against `TEST-SKU-…` (the detail quotes the
  trimmed name); `TEST-SKU-…x` was added. So a field can't hold two values differing only by case.
  `DELETE /fields/{fieldId}/values/{valueId}` → 200 and the value is gone from `GET /fields` (not deactivated).
  _(sandbox, 2026-12-08, test values on "DealHub SKU", deleted)_
- Deactivating a product stops new transactions on it (Rillet's AI agent from the user manual; the API error unverified).

## Customers

- `CustomerRequest`: only `name` is required. Other fields: `address`, `billing_addresses`, `shipping_address`,
  `shipping_addresses`, `emails`, `payment_terms`, `tax_ids`, `fields`, `external_references`, `name_on_invoice`,
  `send_invoices_automatically`, `send_payment_reminders`, `allow_online_payments`. No currency and no subsidiary.
- **`PUT /customers/{customer_id}` is a full replace:** *"omitting any field will set it to null, wiping existing data.
  Always call retrieve-a-customer first."* Exceptions: omitting `metadata` keeps it, and omitting the address fields
  keeps the stored addresses. So an update is always GET, modify, PUT, which loses changes when two run at once.
- **`address` and `billing_addresses` together on `PUT` → 400** (observed, DEV instance, 2026-12-21, Account Sync for
  DH-US0000000002/3): `type: …/conflicting_customer_address_fields`, `detail: "address and billing_addresses cannot be
  sent together; send billing_addresses only."`. Not in the OpenAPI. Rillet fills `address` itself from the billing address.
- **Search by external reference (observed, sandbox, 2026-11-09):** `GET /customers?external_reference_type=…&external_reference_id=…`
  answers `200` with an empty list for an unknown id **and for a type that doesn't exist**. So the search can't detect
  `EXTERNAL_REFERENCE_TYPE_MISSING`; only a create would. None of the 50 sandbox customers listed has an external
  reference yet, so whether `CUSTOMER_CUSTOM` is accepted on create is still unknown.

- **Create (observed, sandbox, 2026-11-17):** `POST /customers` with `name`, `external_references` and one `MAIN_SENDER`
  email answers `200` with the customer; omitted fields come back defaulted (`payment_terms: 0`, empty address lists).
  The new customer is found at once by `GET /customers?external_reference_type&external_reference_id`.
- **Create from Prismatic (observed, sandbox, 2026-11-17, integration "Rillet" test run 1):** `send_invoices_automatically:
  false` and `send_payment_reminders: false` are accepted and stored as sent; `allow_online_payments` (not sent) defaults to
  `false`. The billing address comes back with its own `id`. Rillet also fills `name_on_invoice` (= `name`) and `address`
  (= the billing address), which we don't send. Customer `01a1ea86-aa73-7534-aa53-337e45e55ddc` (`dealhub`/`ACCT-1`).

## Invoices

- **`scope` selects the request shape** (`CreateInvoiceRequest` is a `oneOf` with discriminator `scope`):
  - `FULL`: Rillet issues the invoice and numbers it.
  - `REVENUE_RECOGNITION_ONLY`: *"invoicing is handled outside Rillet"* (`InvoiceScope`). You supply `invoice_number`.
  - `AR_ONLY`: a `CreateArOnlyInvoiceRequest` exists, but **it has no description anywhere**, and `InvoiceScope` (the
    documented enum) lists only `FULL` and `REVENUE_RECOGNITION_ONLY`. Treat it as undocumented.
- `CreateRevenueRecognitionOnlyInvoiceRequest`: required `customer_id`, `invoice_date`, `invoice_number`, `items`,
  `external_references`; optional `due_date`, `exchange_rate`, `subsidiary_id`, `tax_amount`. **No purchase order
  number, memo or metadata at create** (metadata goes through `PATCH /invoices/{id}/metadata` afterwards). The AR_ONLY
  request has the same fields minus `exchange_rate`.
- Revenue-recognition-only item: required `product_id`, `description`, `quantity`, `total_amount`,
  `external_references`; optional `tax_amount`, `fields` (dimensions), `revenue` (`account_code`, `pattern`, `period`).
  No unit price and no discount. `pattern` is `DAILY`, `EVEN_PERIOD` or `PROGRESS`; it defaults to the product's.
- The `Invoice` read model has `status` (`UNPAID`, `PAID`, `PARTIALLY_PAID`, `UNBILLED`, `CREDITED`,
  `PARTIALLY_CREDITED`) and `amount_due`, but **no `scope` field**: you can't tell from a read how an invoice was created.
- Payments on a `REVENUE_RECOGNITION_ONLY` invoice **work** (not documented; observed in the sandbox, see
  [Invoice payments](#invoice-payments)).

- **Observed on a created `REVENUE_RECOGNITION_ONLY` invoice (Prismatic, component v5, sandbox, 2026-11-17, invoice
  `acbb32b8-…`):**
  - Tax sent on items only: invoice `taxed_amount` = sum of item taxes, `total` = net + tax. Not doubled (the Nov 16
    double count came from sending both invoice- and item-level `tax_amount`).
  - Item `total_amount` is the **line total**, not a unit price (quantity 2, `0.30` → net `0.30`). In the **response**,
    item `total_amount` is net **plus** tax and the net is `gross_rate`: don't compare request and response amounts directly.
  - No `revenue.period` → Rillet uses the invoice date as start and end. `pattern` and `account_code` default to the product's.
  - `payment_terms` derived from `due_date − invoice_date` (30). `status: UNPAID`, `amount_due` = total, so payments
    have something to apply to (verified 2026-11-19, see [Invoice payments](#invoice-payments)).
  - `email_selection.mode: ALL_CUSTOMER_EMAILS`, no `sent_at`. UNVERIFIED that Rillet never emails these invoices.

### Approval workflow
- When the organization's approval rules match, `POST /invoices` returns **`202`**: *"Creation is held for approval.
  No invoice, accounting, or sending has occurred."* The body is `InvoiceCreationProposal`: `invoice_id`,
  `approval_request_id`, `status` (`PENDING`, `REJECTED`, `CANCELLED`, `REPLACED`), `proposal`.
- `GET /invoices/creation-proposals/{invoice_id}` returns only a **pending** proposal (404 otherwise). *"Pending
  proposals are excluded from invoice lists"*, so **a search by external reference can't see a held invoice**.
  Keep the `invoice_id` from the 202 and check the proposal before creating again.
- `409`: *"The proposal is closed, requires explicit replacement, or changed concurrently."* `POST /invoices` also
  takes `replaces_request_id`.
- Not documented: any notification when a proposal is approved or rejected.

## Invoice payments

- `InvoicePaymentRequest`: `amount`, `date`, `account_code`, all required, **and nothing else** (no reference, memo or method).
- `InvoicePayment`: `id`, `status` (`SUCCESSFUL`, `FAILED`, `UNCLEARED`), `invoice_id`, `amount`, `updated_at`, plus `date`, `account_code`.
- `PUT` (full replace) and `DELETE` work **only on uncleared payments**: *"cleared or reconciled payments are
  rejected."* The status enum has no "cleared" value, and how a payment leaves `UNCLEARED` is not documented.
- `GET /invoice-payments`: *"Use updated.gt and sort_by when syncing integrations; follow the pagination cursor until no
  next page remains."* Results are sorted **descending**, so a sync must page through everything newer than its
  watermark in one run, and move the watermark only at the end. Cursors expire after 2 h.
- **Observed (curl, sandbox, 2026-11-19, one approved write):** `POST /invoices/{id}/payments` on the
  `REVENUE_RECOGNITION_ONLY` invoice `0995bf9b-…` (INV-TEST-1, total 1304.25 USD), body
  `{"amount":{"amount":"100.00","currency":"USD"},"date":"2026-11-19","account_code":"11111"}`:
  - `200` (not `201`), payment `01a1f3ad-…` with `status: UNCLEARED`. The amount comes back normalized as `"100"`:
    compare amounts as numbers, not strings.
  - Invoice: `status` `UNPAID` → `PARTIALLY_PAID`, `amount_due` 1304.25 → 1204.25, `total` unchanged. The invoice read
    model has no paid-amount field: paid = `total − amount_due`.
  - The invoice's `updated_at` became the payment's `updated_at` (identical timestamp), so `GET /invoices?updated.gt=`
    also sees a new payment.
  - The payment appears in `GET /invoices/{id}/payments` and in `GET /invoice-payments?updated.gt=2026-11-19T00:00:00Z`
    (one page, `pagination: {}`).
  - `account_code` = a bank account's `account_code` from `GET /bank-accounts` (sandbox: `11111` Mercury Checking US,
    USD, US subsidiary). Each bank account belongs to one subsidiary and currency, so the code depends on both.
  - Not tested: a code that isn't a cash account, a currency other than the invoice's, an overpayment, how the payment
    leaves `UNCLEARED`, and whether `invoice-payment-updated` fires. The test payment stays in the sandbox (UNCLEARED, deletable).
- **Observed through the component (rillet v14 Create Invoice Payment, sandbox, 2026-11-27):** the same answer as the
  2026-11-19 curl: payment `UNCLEARED`, amount normalized (`"1.00"` sent, `"1"` back), `amount_due` reduced by it,
  the invoice's `updated_at` set to the payment's.
- **Refusals (curl, sandbox, 2026-12-01, approved writes on INV-TEST-1, USD, $1,203.25 due):** typed problem+json errors,
  nothing created:
  - overpayment by 1¢ ($1,203.26) → 400 `InvoiceOverpaymentError` *"Cannot overpay invoice"* (no tolerance);
  - EUR on a USD invoice → 400 `PaymentCurrencyMismatch` *"Payment currency EUR does not match invoice currency USD"*;
  - `account_code` `40110` (not a bank account) → 400 `AccountNotMappedToACashAccount` *"Account 40110 must be mapped to a
    bank account."*
  - **Accepted:** USD $1.00 on `11112` (Mercury Checking UK, GBP, UK subsidiary) → 200: Rillet doesn't check the bank
    account's currency or subsidiary against the invoice. Picking the right account is on us.
  - The two payments created were deleted (204); the invoice was back to $1,203.25 due.
  - Docs: none of the three error types is documented (the spec gives payments only `200` and `default: Error`; the
    guide says 4xx bodies follow RFC 9457). The spec's description hints at the cash account check ("a GL account code
    that maps to a funded cash account") but says nothing on overpayment, currency, or the account's currency.
- **Unknown invoice id (curl + live test, sandbox, 2026-11-20):** `GET /invoices/{id}/payments` answers **200
  `{"payments": []}`**, not 404, while `GET /invoices/{id}` answers 404; a non-UUID id gets 400
  (`IllegalArgumentException`). So an empty payment list doesn't prove the invoice exists.
- `GET /invoices/{id}` returns item `quantity` as a string (`"1.0000000000"`), amounts as Rillet formats them (`"1200.3"`).
- A deleted payment can't be listed, so polling can't detect deletions (inference: there is no deleted filter or tombstone in the spec).

## Credit memos

Source: a probe script with approved writes (`.tmp/probe-credit-memos.mjs`), sandbox, 2026-12-09. Customer "Acme Test
Inc." `01a25666-…`, US subsidiary, product Enterprise Package, 1.00 USD each.

- **API version matters.**
  - Without `X-Rillet-API-Version: 4` (v1), the memo has `invoice_id` and status `UNPAID`, with no `applications` and no
    `remaining_amount`, and `POST /credit-memos/{id}/applications` is a 404 *"No endpoint POST /public/api/v1/…"*.
    `GET /credit-memos?customer_id=` ignores the filter.
  - With `4`, everything is as in the spec: `status` `UNAPPLIED`/`APPLIED`, `applied_amount`, `remaining_amount`,
    `applications[{ id, credit_memo_id, invoice_id, invoice_number, amount, application_date }]`, and a working
    `customer_id` filter.
  - The component always sends `4`. A probe script must send it too.
- **References:** `CUSTOMER_CUSTOM` is refused, on v1 and v4: 400 `ExternalReferenceTypeNotFound` *"External reference
  type does not exist: CUSTOMER_CUSTOM. Add it under Settings → External References, or register it with
  POST /external-reference-types on API v4"*. Inference, not stated by Rillet: its integration types (`CUSTOMER_CUSTOM` among them) exist only for revenue-recognition-only
  invoices.
  - The org type `dealhub` is accepted, and stored and returned as sent.
  - So memos carry `dealhub` = the DealHub number, like customers.
- **Create:**
  - 200, `credit_memo_number` kept as sent.
  - Currency from the line amounts (USD).
  - `revenue.period` defaults to the memo date, with the product's pattern and account.
  - The amount comes back normalized (`"1"`).
- **A duplicate number is refused:** 400 `DuplicateExternalCreditMemoNumber` *"A credit memo with number … already
  exists"*, on v1 and v4, and nothing is created. Whether the check is org-wide or per subsidiary is not tested.
- **`Idempotency-Key` is honoured** on `POST /credit-memos`, on v1 and v4: the same key twice gives 200 both times, the
  same id, and one memo.
- **Applying to a `REVENUE_RECOGNITION_ONLY` invoice works** (v4, INV-TEST-1208, 1.00 USD).
  - The memo becomes `APPLIED`, `remaining_amount` 0, one application with its id.
  - The invoice goes from `UNPAID` to `PARTIALLY_CREDITED`, and `amount_due` from 1304.25 to 1303.25.
  - **Not a payment:** `GET /invoices/{id}/payments` and `GET /invoice-payments?updated.gt=` stay empty.
  - Rillet sent webhook `INVOICE` / `UPDATED` for the invoice, one second later, not `PAYMENT_UPDATED`. Our "Rillet
    Webhook" flow logged `event_not_handled`.
- Pre-loaded sandbox memos (`CM00000000x`, GBP and USD) show the same outcome: an applied invoice is
  `PARTIALLY_CREDITED`/`CREDITED`, and its payments list is empty.
- Probe objects stay in the sandbox:
  - `PROBE-CM-1796833820`, applied to INV-TEST-1208;
  - `PROBE-CM-1796833820-K` and `-K4`, unapplied.

## Metadata (custom fields on records)

Source: OpenAPI (`docs/apps/rillet/openapi.json`) and sandbox, 2026-12-11 (arc 0010).
- Definitions: `GET /metadata-definitions` → `{ metadata_definitions: [{ id, key, name, description, value_type: TEXT,
  max_length: 256, entity_types: [INVOICE|CUSTOMER|ACCOUNT|BILL|CONTRACT|JOURNAL_ENTRY], status }] }`. At most 50
  active. **No create endpoint:** definitions are made in Rillet Settings (the sandbox's first, by the maintainer:
  `metadata.po_reference` "PO Reference", INVOICE). The `key` is permanent (derived from the name at creation).
- Values: `GET`/`PUT`/`PATCH /invoices/{id}/metadata` (and the same on customers). PATCH is partial and atomic (one bad
  key → 400, nothing written); null/empty clears one key; TEXT ≤ 256 chars, no line breaks; 202 when held for approval.
  A key whose definition is **ARCHIVED** is still accepted and stored (`metadata.po_reference`, designer run on
  INV-TEST-1208-cf, 2026-12-18): only unknown keys are refused.
- Revenue-recognition-only invoice creates take no metadata, so it is written after the create.
- **Live (approved write, 2026-12-11):** rillet's Update Invoice Metadata set `metadata.po_reference` on INV-TEST-1208
  (`8b7facd6-…`, revenue recognition only) to a value with quotes, `<>`, `;` and `,`: 200, and `GET …/metadata` read
  it back unchanged.
- Not the same as custom **fields** (`/fields`): those are pick lists (dimensions) on customers, products and lines,
  carried to journal entries.

## Webhooks

| Topic | Fact |
|---|---|
| Events (spec `webhooks`, 23) | `invoice-created/updated/deleted`, `invoice-payment-updated`, `credit-memo-created/updated/deleted`, `credit-memo-payment-updated`, `customer-created/updated/deleted`, `contract-created/updated/deleted`, plus bills, vendors and journal entries |
| Payloads | Created/updated events send the full object. **`invoice-payment-updated` sends the `Invoice`, not the payment** (its description is copied from invoice-updated). Deleted events send only the uuid |
| Headers | `X-Rillet-Entity` (e.g. `INVOICE`), `X-Rillet-Event` (e.g. `CREATED`), `X-Rillet-Id` (**use it for dedup**), `X-Rillet-Timestamp`, `X-Rillet-Signature` |
| Signature | Base64 HMAC-SHA256 over **`$timestamp.$id.$entity.$event.$body`** (raw body), keyed by the webhook token. The header can hold up to 10 comma-separated signatures (token rotation). Compare in constant time. See *Discrepancies* |
| Delivery | Respond 2xx within **30 s**. Retries come in groups of 3 with exponential backoff, up to 5 groups, then the webhook is marked failed |
| Setup | Dashboard only (Organization Settings → Webhooks); the spec has no webhook-management endpoint. **Max 5 webhooks per organization.** Rillet generates the token (regenerating it invalidates the old one). A webhook **can't be edited**: to change its URL, disable it and create a new one, which gets a **new token** (maintainer, 2026-11-26) |

Source: [Webhooks](https://docs.api.rillet.com/docs/webhooks); spec `webhooks` and `components.parameters`.

**Observed (sandbox → Prismatic, 2026-11-23, `invoice-payment-updated` deliveries after a 1.00 payment and its deletion):**

| Topic | Observed |
|---|---|
| Event headers | `X-Rillet-Entity: INVOICE`, `X-Rillet-Event: PAYMENT_UPDATED` (not `INVOICE_PAYMENT`/`UPDATED`) |
| Customer edit (2026-12-01, DEV instance, maintainer's UI edit) | `CUSTOMER` / `UPDATED`; body `{ entity, event, eventId, timestamp, id }` with `id` = the customer id, no fields (re-read it). Delivered ~0.4 s after the edit. Only sent once `customer:update` is added to the webhook's events (setup step) |
| Customer API `PUT` (2026-12-02, sandbox, approved live test of Update Customer Fields) | Fires `CUSTOMER` / `UPDATED` too: two `PUT`s (rename, rename back) → two deliveries ~7–11 s later; a no-op (no `PUT`) fires nothing. Our own writes come back as events (echo). Both runs re-read the customer after both writes and saw the final state |
| `X-Rillet-Id` | a UUID per delivery (event id), not the invoice id |
| `X-Rillet-Timestamp` | ISO 8601 with nanoseconds (`2026-11-23T12:55:46.038534844Z`), not Unix seconds; signed as is |
| Signature | one value, 44 chars: Base64 HMAC-SHA256 over `timestamp.id.entity.event.rawBody`, **keyed by the Base64-decoded token**. The token used as is doesn't match. Plain HMAC: no AES |
| Body | the invoice after the payment (`PARTIALLY_PAID`, `amount_due` 1203.25), with `external_references`; compact JSON |
| Latency | ~9 s from Rillet's timestamp to the Prismatic execution start |
| Other events | no `invoice-updated` delivery for the payment |
| Payment deleted | **fires the same `INVOICE`/`PAYMENT_UPDATED`**, body = the invoice after the deletion (`amount_due` back to 1204.25). Nothing tells an add from a delete: re-read the payments and compare |
| Latency (2nd) | ~1 s |

Source: `integrations/rillet-webhook-capture/`, Capture step results (arc 0007).

- **Paused webhook (2026-11-27, maintainer):** a payment recorded while the webhook was paused was not delivered after
  re-enabling (no execution seen shortly after). So pausing drops events, it doesn't queue them (one observation): after a
  pause, resync affected invoices by hand.
- **Deletions not delivered (2026-11-30, maintainer, deployed DEV instance):** two uncleared payments deleted in Rillet's
  UI on INV-000001 produced no execution at all (neither Rillet Webhook nor Update Invoice Payments), while payments
  recorded before and after were delivered through the same URL (checked unchanged). So a deletion fired the webhook on
  2026-11-23 (capture integration) and not on 2026-11-30: **don't rely on deletions being delivered.**
- **Latency varies:** ~9 s and ~1 s on 2026-11-23; ~4 min for a $0.01 payment on 2026-11-30 (maintainer).

### Prismatic implications
- Prismatic's built-in **HMAC Webhook trigger hashes only the body**, so it **can't** verify Rillet's signature.
  Use a universal webhook trigger, then a code step that recomputes the HMAC from `rawBody.data` and the
  `X-Rillet-*` headers and throws on mismatch (or write a custom trigger in a custom connector).
- Rillet's 30 s timeout vs Prismatic: use **asynchronous** flows for Rillet webhooks. Prismatic acks immediately.
- **A component trigger runs inside the request, even on an asynchronous flow** (observed, rillet v11 "Rillet Webhook",
  DealHub DEV, 2026-11-23): a delivery it rejects gets **HTTP 400** `{"error":"Rillet webhook rejected: <reason>"}` and
  an ERROR execution; an accepted one gets 200 `{executionId}` at once. So Rillet sees a 400 for a bad signature, a
  stale timestamp or a missing token. Rillet does retry: 5 deliveries within ~6 s after 400s (2026-11-26, bad token).
- The execution record of that trigger shows the verified event only: no `X-Rillet-Signature`, empty `rawBody`
  (observed, same run). Header names arrived lowercased there (`x-rillet-entity`, …) from our test sender.
- **5 webhooks per org** while Prismatic gives one URL per flow per instance: plan one router flow per Rillet org
  (route on `X-Rillet-Entity`/`X-Rillet-Event`), not one webhook per entity flow.
- `invoice-payment-updated` doesn't say which payment changed: the flow must re-read `GET /invoices/{id}/payments`.
- Prismatic webhook payload limit is 6 MB (fine for single-entity events).

## Discrepancies
- **Rate limit:** a third-party guide (Apideck, March 2026) says **60 req/min** and calls v3 "current". Rillet's own
  Getting Started page says **600/min (prod) and 100/min (sandbox)**. We go with the official numbers.
- **API version:** Getting Started shows `X-Rillet-API-Version: 3` and says the default without a header is 1, "changing
  to the latest version on August 1st, 2026". On 2026-11-02 that text was still in the future tense. The spec is v4.0.
  Send `4`.
- **Idempotency:** the guide's `Idempotency-Key` header vs the spec's invoice/contract-only `idempotency_key` query
  parameter (see [Idempotency](#idempotency)).
- **Webhook signature:** the spec's `X-Rillet-Signature` description says *"Computed using HMAC-SHA256 and AES encrypted
  with the configured webhook token"*. The guide describes plain HMAC-SHA256. The guide's code examples reportedly
  Base64-decode the token before using it as the key, which its prose doesn't mention (UNVERIFIED: read via an agent,
  not re-checked). **Settled 2026-11-23 by a real delivery:** plain HMAC (no AES), key = Base64-decoded token (see
  Webhooks, Observed). Prismatic side settled (2026-11-23): a code step gets the exact raw body
  (`rawBody.data`, Buffer), so any recipe over the raw body is checkable.

## Subsidiaries and invoice numbers (Rillet's AI agent, 2026-12-02; not verified)
- Asked whether an invoice number must be unique per organization or per subsidiary. The agent ("Aura") found no rule in
  Rillet's manual for numbers sent from an outside system. The manual's only multi-subsidiary rule: customer-specific
  numbering "sequences across subsidiaries"; used numbers are never reused.
- In our sandbox (1,073 invoices, US and UK subsidiaries) no number repeats, and Rillet's own numbering is one sequence
  across the organization (UK continues after US). All 22 externally sent invoices are in the US subsidiary.
- **Probed (curl, sandbox, 2026-12-02, approved writes, both deleted after: 204, then 404):**
  - A second `INV-000001` (`REVENUE_RECOGNITION_ONLY`) in the UK subsidiary → **200, created**; the US `INV-000001`
    untouched. Rillet doesn't enforce invoice number uniqueness across subsidiaries for external numbers.
  - A USD invoice on the GBP subsidiary → **200**; Rillet sets `exchange_rate: { base: USD, target: GBP, rate, date }`
    (its own rate, dated the invoice date). The PRD's "Rillet applies its own rate" holds; no currency check needed.
  - Our own Find Invoice (search by `CUSTOMER_CUSTOM` = the bare number) would still link a UK `INV-000001` to the US one
    and report SUCCESS: an entity-specific reference is needed if DealHub numbers per entity (TARGET Q25).
- Subsidiaries (`GET /subsidiaries`): `type` `LEGAL_ENTITY` or `ELIMINATION` (a consolidation entity; the sandbox has
  one, child of the US parent). Fields: `id`, `legal_name` (null on the elimination one), `trade_name`, `currency`,
  `timezone`, `parent_subsidiary_id`. A mapping dropdown should offer only `LEGAL_ENTITY`.

## To verify with sandbox access
- ~~Payments on `REVENUE_RECOGNITION_ONLY` invoices~~: accepted, `status` and `amount_due` move (2026-11-19, see
  [Invoice payments](#invoice-payments)).
- ~~Payments: overpayment, wrong-currency or non-cash `account_code` errors~~: all refused, typed (2026-12-01, see [Invoice payments](#invoice-payments)).
- What `AR_ONLY` does, and whether Rillet supports it.
- ~~Whether the `Idempotency-Key` header is honoured on `POST /customers`~~: yes, sequential and concurrent (2026-12-01). Still open: its retention window.
- Approval workflow: does the approved invoice keep its `external_references`? Does `invoice-created` fire on approval?
- How a payment goes from `UNCLEARED` to cleared (a deleted payment fired `invoice-payment-updated` on 2026-11-23, not on 2026-11-30).
- ~~Webhook signature key handling~~: Base64-decoded token (2026-11-23, see Webhooks, Observed).
- The default API version when no header is sent. (A request without the header still gets `200` on `/api-key`, observed 2026-11-04; that doesn't tell which version answered.)
- Tax handling (tax rates are list-only; invoice tax update endpoint).
