# Rillet component: Get Invoice (design)

Status: approved by the maintainer, 2026-11-20 · Arc 0007 · Component: `external/prismatic/components/rillet` (DealHub's
repo, branch `DEV-51920`), builder config in `components/rillet/` (this repo)

## Why
The payment flows need the Rillet invoice whose id DealHub stores as the invoice's ERP internal id: "Payment Sync"
(DealHub → Rillet) checks its currency, `amount_due` and status; the webhook flow (Rillet → DealHub) checks its
`external_references` (is it one of ours?). First, smallest step of the payments component work.

## Goals / non-goals
- Goal: one read-only action, `GET /invoices/{id}`, in the component's existing style.
- Non-goals: any DealHub logic, mapping or business error codes (they stay in the integration, ADR 0006); payments.

## Approaches
| | On a missing invoice (404) | Trade-off |
|---|---|---|
| **found flag (picked)** | `{ found: false, invoice: null }` | The flow branches on `found`, as DealHub's flows do (Xero's Invoice Posted reads the invoice with errors ignored and branches on the result) and as our Find actions return |
| throw `NOT_FOUND` | the client's default `RilletApiError` | No special case in the component, but the flow needs error handling instead of a branch |

The maintainer picked the found flag (2026-11-20): DealHub handles "not found" as a condition in the flow.

## Design
- Action `getInvoice`, label "Get Invoice". Inputs: `connection`, `invoiceId` (string, required, trimmed).
- A blank id fails with `RilletApiError` `VALIDATION_ERROR` before any request (as the Find actions guard blanks).
- `GET /invoices/{id}` (id URL-encoded) through the shared client: 429 and 5xx/no response are retried (GET is idempotent).
- 200 → `{ found: true, invoice }`, the invoice as Rillet returns it. 404 → `{ found: false, invoice: null }`. Any other
  failure throws the client's `RilletApiError` (`AUTH_FAILED`, `VALIDATION_ERROR`, `RATE_LIMITED`, `UNAVAILABLE`).
- Description: an invoice held for approval doesn't exist until approved (404 → `found: false`).
- Example payload: from a read-only sandbox GET of a test invoice, identifying data replaced.
- No `debug` input.

## Tests
- Mocked (nock): found; 404 → `found: false`; 500 then 200 is retried; 401 → `AUTH_FAILED`; blank id → `VALIDATION_ERROR`
  with no request; an id with reserved characters is URL-encoded.
- Live, read-only: Find Invoice by External Reference locates a test invoice, Get Invoice returns the same id.

## Around it
- `endpoints/invoice.ts`: a `GET` path builder. Builder: surface + probe (`components/rillet/builder.json`, `probes/`).
  README row ✅.
- Release: commit in DealHub's repo in its style (`DEV-51920: <Jira title> - <change>.`), maintainer pushes and publishes
  `rillet` v8 to DEV (approval), `status`, record `published/dev.json`.

## Left to the builder
File names inside `src/` following the existing layout, test names, the probe's content.
