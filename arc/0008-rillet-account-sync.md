---
id: 0008
title: Rillet account sync ⇄ DealHub
status: active
started: 2026-12-01
finished:
depends_on: [0005]
---

# 0008. Rillet account sync ⇄ DealHub

Client request (2026-12-01, maintainer's notes), to work on "while we solve the backend things": a new flow "Account
Sync". Accounts are still created only from Invoice Posted (arc 0005); after that, changes to the account sync between
the systems. Bidirectional, Rillet → DealHub first. On conflict, DealHub is the source of truth.

## Goal
A change to a synced account in either system shows up in the other, once, without echoing back; when both changed,
DealHub's version wins.

## Out of scope
Creating accounts outside Invoice Posted; deleting or merging accounts; parent/child hierarchies (TARGET Q17);
contacts beyond the billing contact already mapped by Build Customer.

## Exit criteria
- [ ] Rillet → DealHub: a field changed on a synced Rillet customer appears on the DealHub account (end-to-end, DEV)
- [ ] DealHub → Rillet: a field changed on the DealHub account appears on the Rillet customer, other fields kept
- [ ] A change synced one way does not come back the other way (no echo)
- [ ] A conflicting change resolves to DealHub's value
- [ ] Field mapping and rules tested (`npm test`), build sheet and importable YAML committed

## Tasks

### Phase 0: what we can settle without DealHub
- [ ] Field list: which fields change on each side and map both ways (name, emails, billing address, tax ids?),
      from Build Customer's mapping and Rillet's customer schema (`docs/apps/rillet.md`). Rillet has two names: `name`
      and `name_on_invoice` (a UI rename changed only `name`, 2026-12-01): decide which maps to the DealHub account name
- [ ] Rillet `customer-updated` webhook: a real delivery (envelope, `id` = customer id?) and what fires it (UI edit,
      API `PUT`, metadata `PATCH`); whether our own `PUT` fires it (echo). Sandbox writes: approval per action.
      Partly done 2026-12-01: UI edit → `CUSTOMER` / `UPDATED`, `id` = customer id, no fields, ~0.4 s; needs
      `customer:update` on the webhook. 2026-12-02: an API `PUT` fires it too (echo confirmed); a no-op fires nothing.
      Open: metadata `PATCH`
- [x] Rillet customer update: `PUT /customers/{id}` is a full replace (omitted fields are wiped): component action
      "Update Customer Fields" (GET, shallow merge, PUT; address fields only when given, metadata never; no PUT when
      nothing changes). Built 2026-12-02 (DealHub repo, design `docs/superpowers/specs/2026-12-02-rillet-update-customer-fields-design.md`),
      published as `rillet` v19 to DEV (2026-12-02, from `31cf28c`)
- [ ] Echo and conflict rule: how a change we wrote is recognised when it comes back, and what "DealHub wins" means
      without timestamps on both sides (design)

- [x] Component: Get Customer (`GET /customers/{id}` → `{ found, customer }`, 404 → `found: false`), the Rillet → DealHub
      flow's first read. Published as `rillet` v18 to DEV (2026-12-01, from `e48737a`)

### Blocked on DealHub
- [ ] Rillet → DealHub needs a DealHub endpoint to update an account from the ERP: none known (`dealhub-billy` has only
      the ACCOUNT callback and an old `GET /account`)
- [ ] DealHub → Rillet needs the account update event: how it reaches Prismatic (router `EventType`, payload), TARGET Q15
      Partly answered 2026-12-03: an executed order sends `EventType: Order Executed`, `Object: ACCOUNT`, and the live
      router maps it to the flow named **"Account Sync"** (payload in `docs/apps/dealhub-billy.md`). Open: whether account
      edits send it too, and what the flow must return (outbox C4, TARGET Q29)

### Phase 1: Rillet → DealHub
- [ ] Flow, steps, tests, YAML; mocked runs; end-to-end with DealHub

### Phase 2: DealHub → Rillet
- [ ] Flow, steps, tests, YAML; mocked runs; end-to-end with DealHub. Built 2026-12-03 ("Account Sync", NetSuite's way,
      design `docs/superpowers/specs/2026-12-03-rillet-account-sync-design.md`); release and DEV checks pending

## Open questions
- Which DealHub account fields may the ERP change (DealHub is the source of truth: maybe none, only the ERP ids)?
- Does a Rillet `customer-updated` carry what changed, or only the id (then: re-read and compare with DealHub)?

## Log
- 2026-12-01: Arc opened (maintainer, after the client's notes). Findings so far: no DealHub integration has an
  account-update flow (NetSuite, Xero, Sage only create); NetSuite's account flow is a directly callable webhook, caller
  unknown (TARGET Q15). Rillet fires `customer-created/updated/deleted`; our Rillet Webhook ignores them today. The
  priority direction (Rillet → DealHub) also needs a DealHub endpoint, so "while the backend is solved" covers Phase 0.
- 2026-12-01: Scaffolding first, one field (the customer name), Rillet → DealHub: Rillet Webhook gains a CUSTOMER/UPDATED
  branch that invokes a new async FIFO flow "Account Sync" (Get Customer → ours? → DealHub read and write as stubs until
  DealHub has endpoints). Started with the component: Get Customer, test-first (10 tests), builder surface and probe.
- 2026-12-01: First customer event captured (maintainer renamed customer `01a1ef4f-…` in Rillet's UI): `CUSTOMER` /
  `UPDATED`, `id` = customer id, envelope only. Mapping question raised: the maintainer sees DealHub account "December"
  invoiced to Rillet customer "Valentin" (`dealhub` ref `jBFbifx9eom7jthu`, also INV-000003 and INV-000005). We key the
  customer on the invoice payload's `account.id` and name it after `account.name` at creation, so the payload's account may
  be the billing (liable) account, not the subscription's: TARGET Q17, to confirm in DealHub. It decides which DealHub
  account a Rillet customer edit belongs to.
- 2026-12-01: Mapping question answered (maintainer, DealHub): account `jBFbifx9eom7jthu` is named "Valentin" and
  `OfbrjNuhiLsUI6GB` "December", same as their Rillet customers. INV-000005 belongs to Valentin; the mapping (customer =
  the invoice payload's `account.id`, named after `account.name`) is right. No liable-account case here (Q17 stays open
  in general).
- 2026-12-01: Scaffolding released to DEV: backup `94f7d00` (== v14 source), replace-import (re-export == rillet.yml;
  test URLs of the 5 existing flows unchanged, Account Sync added), integration v15 published from `94f7d00`. Next: instance
  update, a customer rename in Rillet, check the Account Sync log.
- 2026-12-01: Scaffolding verified on the DEV instance (v15): the maintainer renamed customer `01a1ef4f-…` in Rillet;
  Rillet Webhook routed it (Route Event → Account → Invoke Account Sync), Account Sync resolved DealHub account
  `jBFbifx9eom7jthu` and the stub returned `no_dealhub_endpoint` for the new name. Edit → run end ≈ 9 s (delivery 1.4 s;
  ~4 s in Prismatic's FIFO queue with nothing ahead). Rillet's `name_on_invoice` kept the old name.
- 2026-12-01: NetSuite has no account-update precedent (no customer update anywhere; its `updateAccount` step is the
  ACCOUNT callback to DealHub with ids). Candidate Rillet → DealHub path to ask DealHub about: the same callback, if it
  accepted account fields.
- 2026-12-02: The client's developer is building a DealHub webhook on account update (DealHub → Rillet), and matching
  DealHub legal entities to Rillet subsidiaries (to test "later today"). Asked: the event name and payload; how the
  entity → subsidiary match is stored (on the DealHub entity, or an instance mapping). Built Update Customer Fields for
  the DealHub → Rillet update (16 unit tests, builder probe, opt-in live test).
- 2026-12-02: Update Customer Fields published (rillet v19) and live-tested on the sandbox customer
  `IDEM-TEST-1796134181`: rename, other fields kept, repeat → no `PUT`, rename back. **Echo confirmed:** each API `PUT`
  fired `CUSTOMER` / `UPDATED` (~7–11 s), and Account Sync ran for both; the no-op fired nothing. So every DealHub →
  Rillet write comes back as a Rillet → DealHub event: compare before writing on both sides (Update Customer Fields
  already skips unchanged values); the runs re-read the customer, so intermediate states collapse to the latest.
- 2026-12-03: DealHub's live router maps `Order Executed` (ACCOUNT) to a flow named "Account Sync", so our Rillet →
  DealHub flow of that name got DealHub's account payload and failed (`{ customerId }` expected), and DealHub recorded a
  FAILURE on the account. Renamed ours to **"Rillet Account Sync"** (steps "Rillet Account Sync Trigger", "Invoke Rillet
  Account Sync") with a `renameAttributes` block so the import keeps the flow and its webhook URL; "Account Sync" is
  left free for the DealHub → Rillet direction (Phase 2). Suite 386 pass, `validate-yaml` valid. Not imported yet.
- 2026-12-03: Placeholder flow **"Account Sync"** (maintainer): trigger → "Skip Account" (logs, returns
  `{ error, ignoreCallback: true }`, Xero's skip shape) → "Return Account Response". Same import as the rename. Suite 388
  pass, `validate-yaml` valid. Not imported yet.
- 2026-12-03: Released: backup `7771d65` (DEV draft == v21 source, 0 diffs), replace-import (re-export == rillet.yml
  except `renameAttributes`, import-only), integration **v22** published from `7771d65`. "Rillet Account Sync" kept
  stable id `c14056ef-…` and its test URL; "Account Sync" is new (`f467279e-…`); the other 5 test URLs unchanged (hash).
  Instance still on v21. Next: instance update, an executed order → placeholder, no DealHub callback; a Rillet customer
  edit → Rillet Account Sync.
- 2026-12-03: v22 on the instance, checked: an executed order's `Order Executed` reached the placeholder, which skipped it;
  the router honoured `ignoreCallback` (no account callback). The order's invoice synced as before (callback SUCCESS).
  Open: a Rillet customer edit → Rillet Account Sync.
- 2026-12-03: "Account Sync" (DealHub → Rillet) built as NetSuite's Account Sync, small (9 top-level steps, 4 code): one reader for the router and Invoice Posted, find by ERP id or reference, create (409 → re-find and reuse) or update changed fields, NetSuite's answers; Invoice Posted calls it. The router's `Order Executed` remap is temporary (DealHub's developer). Not released yet.
- 2026-12-03: Released: backup `e4181b2` (== v22 source, renameAttributes aside), replace-import (re-export == rillet.yml, 7 test URLs unchanged), designer runs 1/2/9 passed (create, none, update; rename confirmed in Rillet), integration v23 published from `e4181b2`. Instance still on v22.
