---
id: 0009
title: Rillet credit memos (DealHub → Rillet)
status: active
started: 2026-12-09
finished:
depends_on: [0005, 0007]
---

# 0009. Rillet credit memos (DealHub → Rillet)

DealHub's next request (daily, 2026-12-09). There is no PRD. DealHub's dev: "just copy whatever Campfire does"
(Campfire flows #9 and #10). This answers TARGET Q23. Design: `docs/superpowers/specs/2026-12-09-rillet-credit-memos-design.md`
(approach A, approved by the maintainer 2026-12-09).

## Goal
A posted DealHub credit memo appears in Rillet once, and each credit application in DealHub applies it to the matching
Rillet invoice once. DealHub stores the Rillet ids, and every refusal is a typed FAILURE in DealHub.

## Out of scope
- DealHub memo actions other than posting and applying: void, refund, unapply (refused, typed).
- Memos with tax (refused, typed). Invoice Cancelled. Memo edits after sync. Rillet → DealHub memo events.
- Approach B: mirroring DealHub's per-invoice totals.

## Exit criteria
- [x] Sandbox probes done (create, Idempotency-Key, apply to a `REVENUE_RECOGNITION_ONLY` invoice), with results in `docs/apps/rillet.md` (2026-12-09)
- [x] DealHub → Rillet: a posted memo appears in Rillet with DealHub's number, and DealHub stores its id (end-to-end, DEV, 2026-12-09)
- [x] DealHub → Rillet: applying it to an invoice in DealHub applies it in Rillet, and DealHub stores the id (end-to-end, DEV, 2026-12-09)
- [x] Re-sent memo and application events create nothing twice (designer tests: runs 15 and 18, 2026-12-09)
- [x] Rules tested (`npm test`), component v26 published, build sheet and importable YAML committed (2026-12-09)

## Tasks
- [x] Implementation plan (`docs/superpowers/plans/2026-12-09-rillet-credit-memos-{component,integration}.md`)
- [x] Sandbox probes (each write approved)
- [x] Component rillet v26: Create / Find by External Reference / Get Credit Memo, Reconcile Credit Memo Applications (DealHub `22bad72`, `da4841d`; published to DEV 2026-12-09)
- [x] Flow Credit Memo Sync (part 2, 2026-12-09)
- [x] Flow Credit Memo Application Sync (FIFO queue) (part 2, 2026-12-09)
- [x] Release: backup, replace-import, designer tests, publish v35, instance update (2026-12-09)
- [x] End to end: CM-000002 "Sync To ERP", then apply it to DH-UK0000000004 (2026-12-09)
- [x] Docs: TARGET (Q23, flows, change log), README build sheet, component README/card, docs/apps (2026-12-09)

## Open questions
- Does DealHub list CREDIT settlements in `getPaymentsByInvoiceInternalId`? This decides approach B, and whether the
  inbound balance (`sync-payment.cjs`) is right on credited invoices.
- Does DealHub send credit memo events only for flows the integration has? Our instance received none for
  CM-000001 and CM-000002.

## Log
- 2026-12-09: Arc opened. The maintainer picked approach A (Campfire's way) and approved the design. A builder check
  raised four questions (FIFO fallback, credits leaking into payment flows, duplicate memos without a key, the
  reference format); all settled in the design.
- 2026-12-09: Probes (approved writes, `docs/apps/rillet.md` "Credit memos"). The gate passed:
  - Applying works on a `REVENUE_RECOGNITION_ONLY` invoice (`PARTIALLY_CREDITED`). It isn't a payment: Rillet sends
    webhook `INVOICE/UPDATED`, which we ignore.
  - The Idempotency-Key is honoured, and a duplicate memo number is refused.
  - Changes to the design, from the evidence:
    - Memos refuse `CUSTOMER_CUSTOM`, so they carry the org type `dealhub` (config var "External Reference Type").
    - The memo flow uses the key, with no queue.
  - The API version matters: v1 has no applications endpoint and ignores `customer_id`. The component sends v4.
- 2026-12-09: Component actions built (part 1, Tasks 2–3). The four actions have mocked tests and a live read test.
  The builder check passes.
- 2026-12-09: Opt-in live write test (approved), run once. It passed:
  - a keyed create twice gave one memo, `LIVE-CM-1796834609260`;
  - applying it gave `APPLIED` with remaining 0;
  - INV-TEST-1208's amount due went to 1302.25.

  The memo stays in the sandbox.
- 2026-12-09: rillet v26 published to DEV (maintainer) from `da4841d`; `builder status` shows the record and live version both at v26.
- 2026-12-09: Integration flows built (part 2, Tasks 1–4).
  - Credit Memo Sync and Credit Memo Application Sync (FIFO) are in `build-yaml.mjs`, with all rillet steps on v26.
  - Mocked runs 14–20 added. `validate-yaml` passes.
  - Memo dates are timestamps, not local midnights (real event): a whole hour uses the invoice rule, any other value its
    UTC day.
  - Waiting on the release: backup, replace-import, designer runs, publish v35.
- 2026-12-09: DEV draft replace-imported (approved) from `ee7e6a4`. Backup `ba2a979` (== the v34 source plus `configuration.instance.version`, the designer test configuration reference Prismatic now exports; kept on import, maintainer). Re-export == `rillet.yml` (0 diffs). The 9 existing test URLs are unchanged, plus Credit Memo Sync and Credit Memo Application Sync.
- 2026-12-09: Designer runs 14–20 (approved; tag 1208, run 3's INV-TEST-1208 and customer ACCT-1208). Each did what it should:
  - 14 created memo CM-TEST-1208 (`01a25c04-…`); 15 found it and created nothing.
  - 16: `PRODUCT_NOT_MAPPED` (the SKU was already in the field from an earlier run 10).
  - 17 applied 1.00 (application `01a25c0a-…`; amount due 1302.25 → 1301.25); 18 answered "already had"; 19: `BALANCE_MISMATCH`; 20: `VALIDATION_ERROR` (unapply).
  - Runs 17–19 first failed with `INVOICE_NOT_FOUND_IN_ERP` because the mocked `--invoice` was the number. Our invoices hold the DealHub `entityId` as reference (`INV-ID-<tag>` in mocked runs; equal to the number in real events). Docs fixed.
- 2026-12-09: Handoff (session closed, work continues on the laptop). Next, in order: publish v35 to DEV (ask first); the maintainer updates the instance to v35; then end to end: CM-000002 "Sync To ERP", apply it to DH-UK0000000004, read both runs and callbacks, check whether DealHub lists the CREDIT settlement (input for B), tick the two end-to-end criteria.
- 2026-12-09: v35 published to DEV (approved) from `40b9c78` (draft re-export == rillet.yml, 0 diffs; version id `SW50ZWdyYXRpb246NjRkNmRmNmQtNTgzYS00MzJjLThiN2MtN2Q4NzQ5NGNlNjYx`). Next: the maintainer updates the instance to v35, then the end to end.
- 2026-12-09: End to end on the instance (v35), CM-000002 → DH-UK0000000004:
  - Credit Memo Sync ran in 11 s. In Rillet, memo `01a25cf4-…` is `UNAPPLIED`, 1.00 USD, reference `dealhub: CM-000002`, on the invoice's customer and subsidiary (UK). DealHub shows ERP Sync Status Success with that id. The journal entry is in GBP (£0.77): Rillet converts to the subsidiary's currency itself.
  - Applied 1.00 in DealHub: in Rillet the memo is `APPLIED` (remaining 0), application `01a25cf9-7158-70c7-9850-dc288c3262d1`, and the invoice's amount due went 1,094.67 → 1,093.67. The invoice stays `PARTIALLY_PAID`, not `PARTIALLY_CREDITED`: a payment's status wins over a credit's.
  - Still to confirm: DealHub stores the application id, and whether its payments list shows the credit (open question; our `.env` has no Billy connection secret, so we can't read `getPaymentsByInvoiceInternalId` from here).
- 2026-12-09: DealHub stores the application id. The UI doesn't show it; the maintainer found it in the browser's HTTP calls: `GET /rh/settlements/<settlement id>/erpSync` answers `erpSyncStatus: SUCCESS`, `erpInternalId` = the Rillet application id (`01a25cf9-…`), `erpExternalId` = DealHub's settlement id, message "Credit Memo Application Sync run SUCCESSFULLY." Both end-to-end criteria met. Left: whether DealHub's payments list (`getPaymentsByInvoiceInternalId`) includes CREDIT settlements.
- 2026-12-09: Rillet's UI of CM-000002 (maintainer screenshot) agrees with the API: Applied, $1.00 to DH-UK0000000004, remaining $0.00, FX rate 0.767181, source "Rillet" (API-created; the DealHub link is only the `dealhub` reference). Its "Apply/unapply" button can change applications in Rillet that DealHub never hears of (we sync one way); a later DealHub application on that memo then reconciles against Rillet's current set, so a Rillet-side unapply is not reverted.
- 2026-12-10: Daily call (maintainer). DealHub confirmed: working on credit memos in Rillet (apply/unapply, edits) is not supported; Rillet only shows them. DealHub tests credit memos this weekend; today is our testing round on the DEV instance first.
- 2026-12-11: Testing round, case 1 (multi-line memo) passes. CM-000003, 4 lines × 5.00 USD on 4 DealHub products (RH-ENTERPISE, Add On, test, Support): Rillet memo `01a26587-…`, 4 items each on its own Rillet product (by "DealHub SKU"), accounts from the products (40110, 40120), `UNAPPLIED` 20.00. DealHub sent the event twice, 7 s apart: the second run found the memo ("already had", same id), so case 8 (re-send) passes too. Helpers: `.tmp/cm-check.mjs`, `.tmp/runs.sh`; `prism executions step-result get` needs `--yes` and `-p <file>` (stdout fails with OUTPUT_SCHEMA_MISMATCH).
- 2026-12-11: Case 3, first half: 5.00 of CM-000003 applied to DH-UK0000000004 (run 11:40:42 local, 3 s; Rillet application `01a2658c-…`, memo `PARTIALLY_APPLIED` 15.00 left, invoice due 1,092.67 → 1,087.67). Applying the rest to DH-UK0000000005 about a minute later was refused **by DealHub**: "An earlier credit application of CM-000003 to DH-UK0000000004 has not reached the ERP; resync it first, then retry the credit application." Cause: the router waits a fixed 100 s before reading our answer; the Dealhub Callback run came at 11:42:24 (102 s). Until then DealHub holds the application as pending and blocks the next one on the same memo. So from DealHub's UI, applications of one memo are serialised by DealHub itself (our FIFO queue is a second guard), and users must wait ~2 min between them. Worth telling DealHub's testers; a router change (poll instead of a fixed wait) is DealHub's call.
- 2026-12-11: Case 3 passes. 15.00 of CM-000003 to DH-UK0000000005 (run 11:43:26, 4 s): memo `APPLIED`, 0 left, two applications (`01a2658c-…` 5.00 on 004 kept by the full-set reconcile, `01a2658f-…` 15.00 on 005). DH-UK0000000005 due 3,300 → 3,285, status `PARTIALLY_CREDITED` (no payments on it, so the credit status shows).
- 2026-12-11: Cases 4 and 5 pass.
  - Case 5: DealHub's UI refuses an application above the memo's balance ("Amount exceeds balance") before anything is sent; our `BALANCE_MISMATCH` stays a second guard.
  - Case 4: CM-000004 (10.00 USD, 1 line) applied in full to DH-UK0000000005, the second memo on it: application `01a26595-…`, invoice due 3,285 → 3,275.
  - CM-000004's sync again came twice, 3 s apart (11:45:22 and 11:45:25), this time overlapping. The first created the memo; the second, delayed by its Account Sync, found it ("already had", same id). Had both reached Create together, the Idempotency-Key (`dealhub:credit-memo:<n>`) gives one memo. Every memo so far arrived twice: DealHub seems to send the event on post and again on Sync To ERP (to confirm).
  - The 11:43 application's callback came at 11:45:08 (102 s), as expected.
- 2026-12-11: Case 9 can't be reached from the UI: DealHub's credit memo form (maintainer screenshot) has no tax field. Each line is a product's charge with a total; Start/End Date sit on the memo, not on the line; the currency is fixed by the account (greyed out). Every event so far carried `taxAmount: 0`. Our `TAX_NOT_SUPPORTED` check stays as a guard for other sources (DealHub's API, a future tax field).
- 2026-12-11: Case 6 (unmapped SKU) skipped: no unsynced DealHub product available. Covered by designer run 16 (2026-12-09: SKU added to "DealHub SKU", `PRODUCT_NOT_MAPPED`, no memo).
- 2026-12-11: Case 10 passes on DealHub's side: its apply screen doesn't offer a fully paid invoice (DH-UK0000000002).
- 2026-12-11: **Case 11 finds a gap.** CM-000005 (1.00) applied to DH-UK0000000005 (run 12:00:44, application `01a2659e-…`, due 3,275 → 3,274). Then unapplied in DealHub: a button and a confirm modal ("This will update the outstanding Invoice Balance from $3,274.00 to $3,275.00"), then "Credit unapplied successfully". **DealHub sent nothing**: no run of any flow on the instance in the 5 minutes after. Rillet still has the application (memo `APPLIED`, invoice due 3,274), DealHub shows 3,275. Our design's "unapply refused (`VALIDATION_ERROR`)" never fires because no event comes. DealHub lets users undo, locally, a credit that has reached the ERP, unlike apply (gated on the ERP sync). Raise with DealHub: hide Unapply once an application has synced, or send an event for it (then we build unapply). Until then the fix is a manual unapply in Rillet. Rillet left as is for now (decision with the maintainer).
- 2026-12-11: Unapply in the sources (read-only):
  - PRD (`stuff/integration.pdf`, Out of Scope): "Credit memos … Covered by the Credit Memo PRD when Rillet is added to it." We don't have that PRD.
  - Campfire (`stuff/campfire-export-2.yml` #10) and NetSuite Subskribe (`ns-billy-export.yml` #11): neither reads `applicationType`; both take `Math.abs` of the amount, so an unapply event would be applied as a credit. Neither has an unapply path.
  - DealHub's API (`stuff/dealhub/swagger.json`): `SettlementApplication.applicationType` enum `PAYMENT, VOID_PAYMENT, CREDIT, UNAPPLY_CREDIT`, and `POST /settlements/unapplyCreditMemo` ("Unapplies a credit memo", `settlementToUnapplyId`). So DealHub models unapply as a settlement of its own, but doesn't send it to the ERP today (case 11). The Subskribe router export names no unapply or void event.
