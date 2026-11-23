# Rillet component: List Invoice Payments (design)

Status: approved by the maintainer, 2026-11-20 · Arc 0007 · Component: `external/prismatic/components/rillet` (DealHub's
repo, branch `DEV-51920`), builder config in `components/rillet/` (this repo)

## Why
The Rillet → DealHub webhook flow gets `invoice-payment-updated`, which names the invoice, not the payment. It re-reads
that invoice's payments and syncs to DealHub the ones DealHub lacks (as Xero's "Process Webhook" does).

## Goals / non-goals
- Goal: one read-only action, `GET /invoices/{id}/payments`, in the style of Get Invoice.
- Non-goals: filtering by status (which payments to ingest is a PRD rule, in the integration), paging (the endpoint has
  none), any DealHub logic.

## Approaches
One sensible way: mirror Get Invoice (`found` flag on 404, the maintainer's choice for DealHub-style branching). A plain
`{ payments }` that throws on 404 was set aside for the same reason as in Get Invoice.

## Design
- Action `listInvoicePayments`, label "List Invoice Payments". Inputs: `connection`, `invoiceId` (string, required, trimmed).
- Blank id, `.` or `..` → `RilletApiError("VALIDATION_ERROR")` before any request. The guard moves into a shared helper
  used by Get Invoice and this action (Get Invoice's behavior unchanged).
- `GET /invoices/{id}/payments` (id URL-encoded) through the shared client (GET: 429 and 5xx retried).
- 200 → `{ found: true, payments }` as Rillet returns them (no filter, no reordering); a missing `payments` key → `[]`.
  404 → `{ found: false, payments: [] }`, Rillet's body dropped. Other failures throw.
- Example payload: shaped from a read-only GET on INV-TEST-1 (one UNCLEARED 100.00 payment from the 2026-11-19 spike), ids replaced.
- No `debug` input.
- **Observed 2026-11-20 (live, sandbox):** for an invoice id Rillet doesn't know, this endpoint answers **200 `{"payments": []}`, not 404** (`GET /invoices/{id}` does 404; a malformed id gets 400). So `found: false` doesn't detect an unknown invoice here: flows check the invoice with Get Invoice first. The shape and the 404 handling stay (implementation ruling; dropping `found` is open for the maintainer).
- **Decided 2026-11-23 (maintainer):** `found` dropped. The result is `{ payments }`; a 404 throws like any other error
  (component 9612efe, `rillet` v10). Only Get Invoice says whether an invoice exists.

## Tests
- Mocked: found with payments; empty list; missing `payments` key; 404; trim; encode; blank, `.`, `..` (no request); 401;
  5xx retried.
- Live, read-only: INV-TEST-1 → one payment, `UNCLEARED`, amount 100; unknown id → `{ found: true, payments: [] }` (observed; see Design).

## Around it
Builder surface + probe, README row ✅, release as `rillet` v9 (maintainer pushes and publishes).
