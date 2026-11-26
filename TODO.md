# TODO

One list across all arcs: what's open, who it waits on, and where the details live. Details stay in the arcs
(`arc/`), this file only points. Tick an item when it's done and move it to **Done** with the date; prune Done now and then.

Tags: arc number · **@us** (we do it) · **@maintainer** (needs your decision or a UI action) · **@DealHub** (client).

## Now
- [ ] Merge `feat/rillet-mvp` into main (local), delete the plan workspace `.superpowers/sdd/2026-11-17-rillet-mvp/` · 0005 · @maintainer
- [x] ~~Re-import `rillet.yml` (rillet v7)~~ published as integration v4 · 0005
- [ ] Export "Rillet" after the line-loop import (to commit), then publish it as integration v5 · 0005 · @maintainer
- [ ] Update the customer instance to integration v5 (line loop; supersedes v4; instance-level version update, no marketplace, same config vars), then post one invoice end to end · 0005 · @DealHub
- [ ] Message DealHub's devs (brief from the 2026-11-23 session: what we do, endpoints, payloads; the 501 is solved, drop it): R1, unknown-invoice answer, `syncPayment` response, `invoice_balance` checked?, payment update, inbound bank account (TARGET Q22); R1–R8 (arc 0007) and PRD open item 1's answer · 0007 · @maintainer
- [ ] Report to DealHub (security): a Prismatic connection API key committed in `xero-webhooks-export.yml` (rotate), and the Xero verifier token logged by `verifySignature`; the Stripe "ACH Webhook" acting on unsigned events (fake payments possible), the Subskribe router's HMAC secret committed; plus the Xero delete-on-failure behavior (`docs/apps/dealhub-billy.md`, ERP payments) · @maintainer
- [ ] Delete the sandbox Rillet webhook (Organization Settings → Webhooks; kills its token) · 0007 · @maintainer
- [ ] Delete the scratch integration "DEV – Rillet Webhook Capture" in DEV (FIFO confirmed on the deployed instance 2026-11-26; needs approval) · 0007 · @us
- [ ] E2E in DEV (2026-11-26, v9 published; instance on v8 until updated): maintainer updates instance "Rillet" (rilletdemo_q2r) to v8 and sets DealHub Bank Account Id `BANK-9FYFPGN`, the Webhook Token, checks the customer's Billy connection; points the sandbox webhook at the instance's Rillet Webhook URL; records a $1 payment on INV-000001; then our parallel replay · 0007 · @maintainer
- [ ] Phase 1 (unblocked 2026-11-24): Webhook Token in the "Rillet" test config, full run with payments, publish + DEV instance update (approval), end to end incl. FIFO on the deployed instance (plan Tasks 11–12), then the whole-branch review · 0007 · @us
- [ ] Tell Vasyl the idempotency step's job moved into the `rillet` component (v7: UUID v8 of `dealhub:invoice:<number>`); ask to coordinate edits to "Rillet" · 0005 · @maintainer

## Waiting on DealHub
- [ ] Payments: `syncPayment` answers 400 `Payment bank account id cannot be blank.` (2026-11-24 12:03:24, INV-000001, Rillet payment `01a20daf-…`). Ask: PRD Story 12 says "with the fields the admin mapped" but lists none; is `payment_bank_account_id` a tenant default on DealHub's side (as for Xero, which doesn't send it) or a wizard mapping (constant, or by Rillet cash account), and what value does it expect? Trial with the Rillet bank account id (`01a10f22-b6cb-…`, Brex Credit Card US) → 409 "Payment bank account with id … was not found or unique": which field does DealHub match (its own id, or an ERP/external id on its bank accounts), and how does a tenant link a DealHub bank account to a Rillet one? 2026-11-25: it's a DealHub flag; DealHub decides whether payments need a bank account (then the client and we agree on the id mapping); flag reportedly off on the DealHub sandbox. A test with a DealHub-provided id (`BANK-9FYFPGN`) worked: the field takes DealHub's own id. TARGET Q22 · 0007 · @DealHub
- [ ] DEV "Rillet" differs from `rillet.yml` (designer edit by the maintainer, 2026-11-25; export checked): Sync Payment's body has `payment_bank_account_id` commented out, both the Rillet id line and a `//payment_bank_account_id: 'BANK-9FYFPGN'` line, so DEV sends no bank account. The rest still requires a matching Rillet bank account (`bank_account_not_found`). The next replace-import overwrites it: export and back up first. 2026-11-25: Q22 interim built (config var `DealHub Bank Account Id`) and imported (approved; re-export identical, test URLs unchanged); the designer edit is gone, backed up in `fc434ac`. · 0007 · @agent
- [ ] An invoice with tax, a discount and quantity > 1 (or the field meanings: is line `amount` after discount?) · 0005 · @DealHub
- [ ] Line quantities: `quantity` vs `precisionQuantity` (INV-000003 line 2: 1 vs 10), and how 10000 unit price gives 1,200,000; which quantity should Rillet get? INV-000001 too: payload `quantity` 1, `precisionQuantity` 10, unit price 100; DealHub's UI shows 10 × $100, Rillet has quantity 1 at $1,000 (totals match; 2026-11-25). · 0005 · @DealHub
- [ ] Payments: a real "Payment Sync" payload sample (R5) · 0007 · @DealHub

## Not yet verified (Rillet MVP)
- [ ] A bad invoice line through the real router: DealHub shows FAILURE (designer run 6 ends at "Return Line Error"; the router reads the last-ended step) · 0005
- [ ] A failure end to end (e.g. wrong Product Id): what DealHub shows · 0005
- [ ] Dealhub Callback: real trigger payload (SUCCESS and FAILURE) to replace the invented test body · 0005
- [ ] Invoke Flow when the account flow fails: throws, or returns `{error}`? (mocked run R6) · 0005
- [ ] Held for approval (202) path: needs a Rillet org with approvals on · 0005
- [ ] Same idempotency key after a rejected proposal; two copies of one event at once with approvals off · 0005

## Later
- [ ] Use `accountSyncData.erpInternalId` to skip Find Customer · 0005
- [ ] Delete the old "DEV Rillet" integration (`SW5…YTNhMjc5`) in DEV · 0005 · @maintainer
- [ ] Report Error steps (rillet-dev) still use step-id constants · 0005

## Done
- 2026-11-24: Rillet component Biome format drift fixed (16 files, line width 100; DealHub commit `ffecbbf`) · 0005
- 2026-11-24: `getPaymentsByInvoiceInternalId` 501 solved: the Billy connection's Test Runner credentials had the wrong `baseUrl`/`tenantId` (corrected) and the feature was off for the tenant (enabled by the client); signed call answers 200 `[]` for INV-000001 · 0007
- 2026-11-23: Spike: real Rillet webhook deliveries captured (signature recipe, headers, payment add and delete) · 0007
- 2026-11-23: `rillet` v10 (List Invoice Payments without `found`) pushed and published to DEV · 0007
- 2026-11-20: `rillet` v9 (List Invoice Payments) pushed and published to DEV · 0007
- 2026-11-20: `rillet` v8 (Get Invoice) pushed and published to DEV · 0007
- 2026-11-19: Client decided: webhooks (not polling) for Rillet → DealHub payments · 0007
- 2026-11-19: Invoice Posted loops over the lines (Validate Line, Build Line); imported into DEV, mocked runs 3, 4, 6 pass · 0005
- 2026-11-19: Spike: payments work on `REVENUE_RECOGNITION_ONLY` invoices (status and `amount_due` move) · 0007
- 2026-11-19: Arc 0007 goal, scope and exit criteria approved · 0007
- 2026-11-18: Idempotency key without a magic namespace: UUID v8 of `dealhub:invoice:<number>`, `rillet` v7 published · 0005
- 2026-11-18: Rillet MVP end-to-end test passed in DEV (invoice + customer in Rillet, both synced in DealHub) · 0005
- 2026-11-18: Supervisor review applied; `rillet` v6 published; real payloads sanitized into test fixtures · 0005
