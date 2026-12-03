# Account Sync (DealHub → Rillet), NetSuite's way (design)

Arc 0008 (Phase 2) and arc 0005. Approach chosen by the maintainer 2026-12-03: copy DealHub's NetSuite "Account Sync"
structure ("even if that means extra work"), keep it small ("large and wide, a lot of code blocks"); Rillet stays
Rillet-only. Replaces the placeholder "Account Sync" (v22). TARGET Q29, outbox C4.

## Intent
A DealHub account reaches Rillet through one flow, "Account Sync", the way DealHub's NetSuite integration does it:
on `Order Executed` (DealHub's router, by name) and on every posted invoice (Invoice Posted calls it first). The account
shows SUCCESS with the Rillet ids, or FAILURE with the reason, on DealHub's account.

**Goals**
- `Order Executed` → the Rillet customer exists and matches DealHub (name, billing address); DealHub gets the ids.
- Invoice Posted finds its customer through Account Sync (one place that finds, creates and updates accounts).
- Re-sent or concurrent events never create a second customer.

**Non-goals:** related/bill-to accounts and end-user accounts (NetSuite loops them; TARGET Q17 open); reseller rules;
configurable field mapping; Rillet → DealHub (that's "Rillet Account Sync", unchanged); removing "Create Account Rillet"
(kept, no longer called by Invoice Posted; NetSuite keeps "Create Customer Account NS" too).

**Anti-goals:** NetSuite's size (38 steps, 19 code, 725-line decision step); logging payloads or addresses; a second
customer for one account; an invoice blocked by a DealHub callback hiccup.

## Facts (with sources)
- **The `Order Executed` → "Account Sync" remap is temporary** (DealHub's developer, Slack, 2026-12-03): a hack for
  every integration; sales order execution gets its own flow later and the remap goes. So the stable callers are
  Invoice Posted and DealHub's future account event; `Order Executed` is today's. The flow must not depend on
  `Order Executed` specifics (it reads the envelope NetSuite's Account Sync reads). When the remap goes, `Order
  Executed` (or its successor name) lands in our instance's first flow by API order unless a flow carries its name:
  a skip flow then, as the placeholder does today (TODO).
- Router → flow body (real, `Order Executed`, 2026-12-03 15:24, `.tmp/order-executed.json`, not in git):
  `{ dataPayload: { account, billingAddress, shippingAddress, entity }, account, entityId (account id),
  entity: "ACCOUNT", customerExternalId, syncSourceId }`. No contacts (no email); addresses may be incomplete (that one:
  only `streetAddressLine1`); no `accountSyncData` on a first order; `account.updatedOn` (epoch ms); `entity.erpId`.
- NetSuite "Account Sync" (`docs/apps/dealhub-billy.md`, DealHub branch `DEV-52862`, not merged): synchronous; finds by
  `accountSyncData.erpInternalId`, else the validation field; create / update changed fields / frozen / fail; a
  duplicate on create re-finds and reuses. Answer to the router: success `{ id, tranId, syncSourceId, objectUpdatedOn,
  flowSyncMessage }` ("Success. NetSuite created the customer." / "Success. NetSuite updated these fields: <list>."),
  failure `{ error, status: "FAILURE", syncSourceId }`. Called from Invoice Posted (`calledFromInvoicePosted: true`,
  `EventType: "Invoice Posted"`, `SyncSourceId` = invoice number, addresses from the invoice contacts), it sends the
  ACCOUNT callback itself (`{ customerExternalId, status, internalId, externalId, message, syncSourceId }`) and answers
  `{ …, accountSynced, ignoreCallback: true, error }`; Invoice Posted stops (500, that body) when `accountSynced` is false.
- Rillet customers have no subsidiary or currency (`CustomerRequest`: name, name_on_invoice, addresses, emails,
  external_references, payment settings, fields, tax_ids): NetSuite's "frozen" checks don't apply.
- rillet v20 actions: Get Customer (`{ found, customer }`), Find Customer by External Reference (`{ found, customer }`,
  throws on several), Create Customer (idempotency key; 409 on a concurrent create with another body), Update Customer
  Fields (GET, merge, PUT; no PUT when unchanged; address fields only when given; returns `{ found, updated, customer }`,
  not which fields changed). Rillet fills `name_on_invoice` (= name) and `address` (= the billing address) on create, and
  stored addresses come back with their own `id` (`docs/apps/rillet.md`, 2026-11-17).
- Invoke Flow throws on a non-2xx answer (Spectral `invokeFlow` = `axios.post`): a synchronous callee answers 200 with
  `{ error }` (v20 lesson). Rillet errors under step error handling Ignore arrive as `{ error: { message, … } }`.
- A Rillet customer update fires `CUSTOMER`/`UPDATED` → "Rillet Account Sync" (stub: logs only) ~10 s later; no-op
  writes fire nothing (2026-12-02).

## Design

### Flow "Account Sync" (synchronous; replaces the placeholder, same name and URL)
```
Account Sync Trigger
Get Account Input        code   envelope → accountId, customerExternalId, erpId (accountSyncData.erpInternalId when
                                objectType ACCOUNT), name, billingAddress (complete or null), email (Invoice Posted
                                only), syncSourceId, objectUpdatedOn, calledFromInvoicePosted, idempotencyKey
Has ERP Id ─ Yes: Get Customer                           (Ignore errors)
           └ Else: Find Customer (by reference)          (Ignore errors)
Decide Account Sync      code   action: create | update | fail; the Rillet fields to set (name, billing address,
                                email only on create)
Branch ─ Create: Create Customer (Ignore) → Create Conflict? (409) → Find Customer Again (Ignore)
       ├ Update: Update Customer Fields (Ignore)
       └ (fail: nothing)
Build Account Response   code   outcome + answer + callback (one place, NetSuite's shapes)
Called From Invoice Posted? ─ Yes: Send Account Callback (Ignore) → Check Account Callback (existing step)
Return Account Response  stop   200, Build Account Response's answer
```
- **Find:** ERP id given → Get Customer; gone → **fail** `CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer <id>.
  Resync the account first.` (no new customer, PRD Story 2). No ERP id → Find Customer by `External Reference Type` /
  account id; not found → **create**.
- **Create:** name, `external_references` [{ type, id: accountId }], billing address when complete (the Build Customer
  rules: line1, city, zip, 2-letter country, US state), the billing email when the caller gave one,
  `send_invoices_automatically` / `send_payment_reminders` false. Idempotency key `dealhub:account:<accountId>` (as
  Create Account Rillet). **409** (another run created it with another body) → Find Customer again → reuse it
  (NetSuite's "Duplicate"). Rillet finds a new customer at once (2026-11-17); if the re-find still finds nothing
  (the other create still in flight), FAILURE `CUSTOMER_CREATE_FAILED: Rillet is creating this customer in another run.
  Resync.` Message `Success. Rillet created the customer.`
- **Update:** Decide Account Sync compares DealHub's values with the found customer itself (the action doesn't report
  changes) and calls Update Customer Fields only with the fields that differ:
  - `name`, and `name_on_invoice` with it (Rillet set it from the name; a rename must reach the invoices);
  - the complete billing address as `billing_addresses: [it]` and `address: it` (the list is ours: DealHub wins and
    replaces it; `address` mirrors it as Rillet does on create). Compared normalised: the six address fields, trimmed,
    country upper-case; Rillet's `id` ignored. An incomplete DealHub address never replaces a stored one;
  - `emails`: only when the customer has none and the caller gave one (fills, never overwrites: `Order Executed`
    carries no email).
  Nothing differs → no call. Message `Success. Rillet updated these fields: <list>.` (DealHub's names: name, billing
  address, email) or `Success. Rillet customer up to date.`
- **Errors:** Rillet errors → typed (the v20 `failureMessage` rules: AUTH_FAILED, VALIDATION_ERROR, CUSTOMER_CREATE_FAILED
  "Rillet did not answer. Resync.", or the text; `CUSTOMER_UPDATE_FAILED` for update). Name missing →
  `MAPPING_INCOMPLETE` as a FAILURE answer, not a throw.
- **Answer** (always 200):
  - router caller: success `{ id: <customer id>, tranId: <account id>, syncSourceId, objectUpdatedOn,
    flowSyncMessage }`; failure `{ error, status: "FAILURE", syncSourceId }`.
  - Invoice Posted caller: `{ id, tranId, accountSynced: true|false, error, ignoreCallback: true }`, after sending the
    ACCOUNT callback itself `{ customerExternalId, status, internalId: id, externalId: accountId, message,
    syncSourceId }` (FAILURE: no `internalId`).
- **Personal data:** steps keep only name, billing address, email; nothing logged beyond ids and the message.

### Invoice Posted
- Replace the customer block (Has ERP Id, Get Customer, Find Customer, Customer Exists, Sync Account, Get Customer Id,
  Has Account Callback with its callback) with: **Build Account Sync Request** (code: NetSuite's shape —
  `calledFromInvoicePosted: true`, `EventType: "Invoice Posted"`, `customerExternalId`, `syncSourceId` = invoice number,
  `dataPayload: { account: { id, name, updatedOn }, accountSyncData, entity: { entityId, displayId, erpId },
  billingAddress: invoice.billingContact.address, billingEmail: invoice.billingContact.email }`) → **Sync Account**
  (Invoke Flow "Account Sync") → **Account Synced?** (Else: **Return Customer Error**, 200 `{ error }`, still the step
  that ends last, still no "account" in the name).
- Get Invoice Payload drops `accountFlowInput`; Build Invoice reads the customer id from `syncAccount.results.id`.
- Order of steps unchanged otherwise (Check Total, Get Subsidiary before any Rillet write).

### What stays
"Create Account Rillet" (unused, documented as legacy); "Rillet Account Sync" and its routing; every rillet action as
is (v20) — unless Update Customer Fields can't report which fields changed (then: compute the list in Decide Account
Sync from the read customer, no component change).

### Decided by "copy their way" (builder check, 2026-12-03)
- **Address source:** each caller passes its own, as NetSuite: `Order Executed` the account's `billingAddress`, Invoice
  Posted the invoice's `billingContact.address`. If they differ for an account, the latest event wins in Rillet (both
  are DealHub's data; Rillet only mirrors).
- **A failed account sync stops the invoice,** update failures included, as NetSuite (`accountSynced: false` → stop).
  The anti-goal only covers DealHub callback hiccups (the callback step ignores errors).

## Approaches considered
- **(a) Account Sync for `Order Executed` only, Invoice Posted unchanged, recover the create race by a re-find.**
  Smaller, but two places create customers with different bodies.
- **(b) NetSuite's way: one account flow, Invoice Posted calls it (chosen).** One place; every invoice also refreshes
  the customer; more work (Invoice Posted changes, Create Account Rillet retired from the path).

## Risks and open points
- The router's use of `syncSourceId`, `objectUpdatedOn`, `flowSyncMessage` is inferred from NetSuite's flow (our router
  export is stale): sending them is harmless if ignored.
- Every invoice now writes the customer when DealHub's name or billing address differs from Rillet's (DealHub wins,
  maintainer 2026-12-01); a Rillet-side edit is overwritten at the next invoice.
- Each such write echoes into "Rillet Account Sync" (logs only today); when that direction is built, compare before
  writing on both sides (arc 0008).
- Customers created from `Order Executed` start without email; the first invoice fills it (update fills, never
  overwrites).
- Two DealHub addresses (account vs invoice contact) can alternate in Rillet if they differ (each write echoes to
  "Rillet Account Sync", logs only).
- Invoice Posted gains ~1–2 s (an extra synchronous flow and, when changed, a PUT).

## Left to the builder
Step and file names beyond those above; which existing step files are reused or replaced (Build Customer's address rules
must stay single-sourced); tests per step (fixtures: a sanitized `Order Executed` body); the YAML shape for the
three-way branch (QuickBooks' `branchOn` exists); release order (one integration version).
