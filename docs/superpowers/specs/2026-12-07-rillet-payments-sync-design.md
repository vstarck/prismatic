# Rillet: "Rillet Payments Sync" flow (phase 1, on demand) — design

Date: 2026-12-07 · Arc 0007 · Status: draft for approval

## Why

Rillet → DealHub payments run only on Rillet's webhook (client's choice, 2026-11-19). A payment DealHub refused is retried
only when its invoice gets another payment event, so a fully paid invoice never retries: DH-UK0000000002 needed a manual
POST to Update Invoice Payments (2026-12-07). PRD Story 12 makes polling the inbound mechanism; NetSuite retries refused
payments with a daily poll. Phase 1 gives a named, on-demand flow that syncs every invoice whose payments changed in a
window; phase 2 (later) schedules it.

## Goals

- One flow, callable by its URL, from the designer, or by Invoke Flow, that re-syncs the Rillet invoices whose payments
  changed since a date, or given invoices.
- No new sync logic: Update Invoice Payments stays the only place that decides what DealHub lacks.

Non-goals (phase 2 or later): the schedule and its Schedule config var; a persisted watermark; PRD's "Ingest uncleared
payments" setting and inbound field mapping; typed codes.

## Approaches

1. **A new flow that lists changed payments and invokes Update Invoice Payments per invoice (picked).** Small, reuses
   the tested flow, safe to re-run.
2. Loop the sync logic inline in the new flow. Duplicates Update Invoice Payments' steps; two places to keep right.
3. A schedule trigger on Update Invoice Payments itself. One trigger per flow: it would lose its webhook input.

## Design

- **Component `rillet`, new action "List Payments Updated Since"** (key `listPaymentsUpdatedSince`): `GET
  /invoice-payments?updated.gt=<since>&sort_by=updated`, following `next_cursor` to the end; returns `{ payments }`
  (each `{ id, status, invoice_id, amount, date, account_code, updated_at }`, as Rillet returns them). Inputs:
  connection, `since` (ISO date-time, required). Rillet calls live in the component ("Rillet should only know about
  Rillet"); a component release (builder, maintainer pushes DealHub's branch) comes before the integration release.
  Verified in the sandbox (2026-12-07): the filter, the sort and the cursor work.
- **Flow "Rillet Payments Sync"** (async, webhook trigger, so also invokable by Invoke Flow and by URL):
  1. Get Input (`steps/payments-sync-input.cjs`): body `{ since?, invoiceIds? }`. `invoiceIds` (non-empty array of
     strings) skips the listing; else `since` (ISO date-time; default now − 3 days). Anything else → 400-style error.
  2. If listing: "List Payments Updated Since" (rillet).
  3. Get Invoices (`steps/payments-sync-invoices.cjs`): distinct `invoice_id`s (listing) or the given `invoiceIds`; logs
     how many.
  4. Loop: Invoke Flow "Update Invoice Payments" with `{ invoiceId }` for each.
  5. Return `{ since, invoiceIds }` (200). Update Invoice Payments is async: this flow dispatches, each invoice's result
     is in its own linked run (Prismatic links Invoke Flow executions).
- Payments on invoices that aren't ours or that DealHub doesn't know are dispatched too: Update Invoice Payments skips
  them quietly (Is Ours, DealHub Knows Invoice, v27).
- **Docs:** README build sheet (new flow, action), TARGET change log, component card/README row.
- **Release:** component first, then backup, replace-import, designer test (`{ "invoiceIds": [...] }` and `{}`),
  publish, each with the maintainer's approval.

## Open / to verify during build

- Many Invoke Flow calls into a FIFO flow from one run: two queued calls are verified (2026-11-26); dozens are not.
  Check in the designer test; if it misbehaves, cap the invoices per run.
- No "run now" for a deployed instance's webhook flow (UNVERIFIED): manual use is its URL or the designer.

## Left to the builder

Step and file names beyond those above; the default window as a constant; test layout; exact log wording.
