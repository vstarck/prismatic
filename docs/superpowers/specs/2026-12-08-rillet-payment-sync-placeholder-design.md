# Rillet: "Payment Sync" placeholder flow, to capture DealHub's outbound payment event — design

Date: 2026-12-08 · Arc 0007 (Phase 2) · Status: approved (maintainer, 2026-12-08)

## Why

Phase 2 (DealHub → Rillet payments) needs a real "Payment Sync" event: we only know it from Xero's and NetSuite's code.
DealHub's dev will switch our sandbox tenant from inbound to outbound on request. Scope: outbound only; bidirectional is
not a concern (DealHub, 2026-12-08). Without a "Payment Sync" flow the router sends the event to the instance's first
flow, Account Sync, which would act on a payment body (find, update or try to create a Rillet customer).

## Approaches

1. **A placeholder "Payment Sync" flow (picked).** Captures the event safely; the trigger body is stored on the run;
   DealHub shows an honest FAILURE; later it becomes the real flow under the same name (same URL).
2. Let the event land on Account Sync: no release, but writes driven by a payment body.
3. Ask DealHub's dev for a sample: no risk, slow (outbox Q9).

## Design

- New flow **"Payment Sync"** (the router's flow name, as Xero and NetSuite), asynchronous like Invoice Posted, last in
  the flow list (the router's fallback is the first flow), `customer_optional`:
  1. `Payment Sync Trigger` (webhook).
  2. `Not Built` (code, `steps/payment-sync-placeholder.cjs`): logs the body's shape (keys of the top level and of
     `dataPayload`, never values: the trigger body on the run holds the values) and returns
     `{ response: { error: "PAYMENT_SYNC_NOT_BUILT: DealHub → Rillet payments are not supported yet; nothing was
     recorded in Rillet." } }`.
  3. `Return Not Built` (stop, `200`, ref `notBuilt.results.response`): the router reads `error` as FAILURE.
- No Rillet or DealHub call. No step name contains "account".
- Docs: README build sheet, TARGET change log, arc 0007 log.

## Release and capture (each step with the maintainer's approval)

Backup (draft == v31 source), replace-import, re-export == `rillet.yml`, the 8 test URLs unchanged, publish v32,
instance update. Then: instance "Payment Sync" setting → "Outbound only" (Update Invoice Payments stops quietly);
DealHub's dev switches the tenant to outbound; one payment recorded in DealHub on an invoice synced to Rillet; we read
the run's trigger body (`prism executions step-result get … -s "Payment Sync Trigger"`) and write the Phase 2 design.

## Left to the builder

Test layout; exact log wording.
