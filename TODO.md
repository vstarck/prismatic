# TODO

One list across all arcs: what's open, who it waits on, and where the details live. Details stay in the arcs
(`arc/`), this file only points. Tick an item when it's done and move it to **Done** with the date; prune Done now and then.

Tags: arc number · **@us** (we do it) · **@maintainer** (needs your decision or a UI action) · **@DealHub** (client).

## Now
- [ ] Merge `feat/rillet-mvp` into main (local), delete the plan workspace `.superpowers/sdd/2026-11-17-rillet-mvp/` · 0005 · @maintainer
- [x] ~~Re-import `rillet.yml` (rillet v7)~~ published as integration v4 · 0005
- [ ] Export "Rillet" after the line-loop import (to commit), then publish it as integration v5 · 0005 · @maintainer
- [ ] Update the customer instance to integration v5 (line loop; supersedes v4; instance-level version update, no marketplace, same config vars), then post one invoice end to end · 0005 · @DealHub
- [ ] Find a real "Payment Sync" body: a non-invoice run in the deployed instance's Invoice Posted executions (unmatched events go to the first flow), or a DealHub sandbox payment (DealHub write: approval). Blocked in the UI (2026-11-27): the sandbox tenant has "Payments are managed in the ERP for this tenant" (payment button disabled) · 0007 · @maintainer
- [ ] Message DealHub's devs (sent in part 2026-11-26 by the maintainer: suggested promoting the code-step calls to `dealhub-billy` actions; awaiting their answer) (brief from the 2026-11-23 session: what we do, endpoints, payloads): R1, unknown-invoice answer, `syncPayment` success response, payment update, bank account (TARGET Q22: do they want it; `syncPayment` didn't match External ID `21110`); an endpoint for the invoice's current balance incl. credits (`invoice_balance` is checked: 409 "refresh first"); does `getPaymentsByInvoiceInternalId` return voided/failed payments, and under which status field (we count every one in the balance); Xero's `invoice_balance` bug (`docs/apps/dealhub-billy.md`); the payment direction (PRD Part D; the sandbox is on Inbound: "Payments are managed in the ERP"): can the sandbox go to Outbound or Bidirectional to test DealHub → Rillet, and how does Prismatic read the direction (PRD: "before each sync"; no endpoint known)?; does `PATCH /prismatic/callback/PAYMENT/{id}` work (Xero/NetSuite have it switched off; it signs `timestamp.body`), so our Payment Sync can store the Rillet id before the webhook run reads DealHub (echo); R1–R8 (arc 0007) and PRD open item 1's answer · 0007 · @maintainer
- [ ] Report to DealHub (security): a Prismatic connection API key committed in `xero-webhooks-export.yml` (rotate), and the Xero verifier token logged by `verifySignature`; the Stripe "ACH Webhook" acting on unsigned events (fake payments possible), the Subskribe router's HMAC secret committed; plus the Xero delete-on-failure behavior (`docs/apps/dealhub-billy.md`, ERP payments) · @maintainer
- [ ] Ask DealHub: how a large billing run emits Invoice Posted events (all at once or spaced); the Subskribe router reads each flow's execution once after a fixed 100 s sleep, so a run not finished by then gets no status (router step crashes on `decoded.data`) or a mid-run step's result; could it poll for the run's end? Its `callFlow` also ignores errors (a Prismatic 429 drops the event silently). Applies to every ERP integration · 0005 · @maintainer
- [ ] Account Sync (client, 2026-12-01; arc 0008): ask DealHub (1) how an account update in DealHub reaches Prismatic (router event? its `EventType` and payload; who calls NetSuite's directly callable "Create Customer Account NS"?) and (2) which endpoint updates a DealHub account from the ERP (none known: `dealhub-billy` has only the ACCOUNT callback and the old `GET /account`); could `PATCH /prismatic/callback/ACCOUNT/{id}` (today `{ customerExternalId, status, internalId, externalId, message }`) also accept account fields such as `name`, as the Rillet → DealHub path without a new endpoint?; Rillet side: `customer-updated` webhook (our Rillet Webhook ignores it today) · 0008 · @maintainer
- [ ] Ask DealHub: credit memo events for Rillet (TARGET Q23); (Q24 answered: DealHub shows `message`) and tell them their "prismatic invoice sync" job shows Successful on hand-off even when the ERP sync fails (seen 2026-12-01) · 0005 · @maintainer
- [ ] Delete the scratch integration "DEV – Rillet Webhook Capture" in DEV (FIFO confirmed on the deployed instance 2026-11-26; needs approval) · 0007 · @us
- [ ] Tell Vasyl the idempotency step's job moved into the `rillet` component (v7: UUID v8 of `dealhub:invoice:<number>`); ask to coordinate edits to "Rillet" · 0005 · @maintainer



## Waiting on DealHub
- [ ] Payments: `syncPayment` answers 400 `Payment bank account id cannot be blank.` (2026-11-24 12:03:24, INV-000001, Rillet payment `01a20daf-…`). Ask: PRD Story 12 says "with the fields the admin mapped" but lists none; is `payment_bank_account_id` a tenant default on DealHub's side (as for Xero, which doesn't send it) or a wizard mapping (constant, or by Rillet cash account), and what value does it expect? Trial with the Rillet bank account id (`01a10f22-b6cb-…`, Brex Credit Card US) → 409 "Payment bank account with id … was not found or unique": which field does DealHub match (its own id, or an ERP/external id on its bank accounts), and how does a tenant link a DealHub bank account to a Rillet one? 2026-11-25: it's a DealHub flag; DealHub decides whether payments need a bank account (then the client and we agree on the id mapping); flag reportedly off on the DealHub sandbox. A test with a DealHub-provided id (`BANK-9FYFPGN`) worked: the field takes DealHub's own id. 2026-11-30: the instance still sends a placeholder (config var `DealHub Bank Account Id`, one bank account for every payment); DealHub has a List Bank Accounts endpoint on its roadmap (the maintainer asked for it as a `dealhub-billy` action), which would let us map the Rillet `account_code` to the DealHub bank account (External ID) per payment. TARGET Q22 · 0007 · @DealHub
- [ ] An invoice with tax, a discount and quantity > 1 (or the field meanings: is line `amount` after discount?) · 0005 · @DealHub
- [ ] Line quantities: `quantity` vs `precisionQuantity` (INV-000003 line 2: 1 vs 10), and how 10000 unit price gives 1,200,000; which quantity should Rillet get? INV-000001 too: payload `quantity` 1, `precisionQuantity` 10, unit price 100; DealHub's UI shows 10 × $100, Rillet has quantity 1 at $1,000 (totals match; 2026-11-25). · 0005 · @DealHub
- [ ] Payments: a real "Payment Sync" payload sample (R5) · 0007 · @DealHub

- [ ] Payments, wished DealHub API (2026-11-30): an invoice balance endpoint (or the new balance in `syncPayment`'s answer), typed `syncPayment` errors (`AMOUNT_MISMATCH` instead of 400 `amount exceeds remaining balance`), `status` and balance in `getPaymentsByInvoiceInternalId`, the payment direction, a way to raise `PAYMENT_REMOVED_IN_ERP` in DealHub, a "Payment Void" event (Story 11), and List Bank Accounts (on DealHub's roadmap, 2026-11-30; asked as a `dealhub-billy` action) · 0007 · @DealHub

## Not yet verified (Rillet MVP)
- [ ] A bad invoice line through the real router: DealHub shows FAILURE (designer run 6 ends at "Return Line Error"; the router reads the last-ended step) · 0005
- [ ] A failure end to end (e.g. wrong Product Id): what DealHub shows · 0005
- [ ] Dealhub Callback: real trigger payload (SUCCESS and FAILURE) to replace the invented test body · 0005
- [ ] Invoke Flow when the account flow fails: throws, or returns `{error}`? (mocked run R6) · 0005
- [ ] Held for approval (202) path: needs a Rillet org with approvals on · 0005
- [ ] Same idempotency key after a rejected proposal; two copies of one event at once with approvals off · 0005

## Later
- [ ] `Payment Sync` lever left off: make it visible beyond the logs (Rillet → DealHub has no DealHub-side trace) · 0007 · @us
- [ ] Use `accountSyncData.erpInternalId` to skip Find Customer · 0005
- [ ] Delete the old "DEV Rillet" integration (`SW5…YTNhMjc5`) in DEV · 0005 · @maintainer
- [ ] Report Error steps (rillet-dev) still use step-id constants · 0005

## Done
- [x] 2026-12-01: Create Customer Idempotency Key: rillet v17 and integration v14 published (sandbox: honoured sequentially and concurrently; another body → 409; failed creates not stored) · 0005
- [x] 2026-12-01: Readability cleanup released: integration v13 (verified end to end on INV-000005), `rillet` v16 · 0005/0007
- [x] 2026-12-01: `rillet` v15 (Create Invoice Payment Idempotency Key) published to DEV, live write test passed, test payments deleted · 0007
- 2026-11-30: Two $5 overpayment-test payments deleted in Rillet (INV-000001: 8 payments, $992.50 due; DealHub $0.50, the $992 gap expected) · 0007
- 2026-11-30: v12 (per-payment DealHub balance) imported, published, on the DEV instance; INV-000001 re-test passed · 0007
- 2026-11-27: Instance on v11; dropdown shows the labels with directions (maintainer screenshot) · 0007
- 2026-11-27: Payment Sync labels with directions: backup `df5f956` (the DEV draft had rillet component v14 from a designer upgrade, kept: build pinned to v14, `852655a`), replace-import, v11 published · 0007
- 2026-11-27: Instance updated to v10; `Outbound only` trial: Update Invoice Payments stopped at Return Switched Off (Get Input → Inbound On Else), no Rillet or DealHub call · 0007
- 2026-11-27: Payment Sync lever imported into DEV "Rillet" (backup `896ef65`) and published as v10 from `ff37884` · 0007
- 2026-11-27: Rillet webhook re-enabled after the test; no held delivery seen (no new execution) · 0007
- 2026-11-27: `rillet` v14 published to DEV with Create Invoice Payment, live-tested (sandbox payment `01a21e36-…` on INV-TEST-1) · 0007
- 2026-11-26: Phase 1 merged to main locally (fast-forward to `b7229f5`, suite 321 pass / 1 skipped); DealHub `DEV-51920` push left to the maintainer · 0007
- 2026-11-26: Phase 1 end to end in DEV (deployed instance v9): Rillet payment → signed webhook → Update Invoice Payments → DealHub, FIFO confirmed by a parallel replay, no duplicates; old sandbox webhook deleted · 0007
- 2026-11-26: DEV "Rillet" designer edit superseded by the v7–v9 imports (backups `fc434ac`, `f9d7ad5`, `f58886c`) · 0007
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
