# Account Sync (DealHub → Rillet), NetSuite's way: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** one account flow, "Account Sync", called by DealHub's router and by Invoice Posted, that finds, creates or
updates the Rillet customer and reports the result as NetSuite's Account Sync does.

**Architecture:** the placeholder "Account Sync" becomes a synchronous flow of 4 code steps around the existing rillet
actions (Get / Find / Create Customer, Update Customer Fields) and the existing `build-customer.cjs` (single source of
the Rillet body). Invoice Posted replaces its customer block with one Invoke Flow and a stop on failure.

**Tech Stack:** CommonJS code steps + node:test (`steps/_harness.mjs`); `build-yaml.mjs` → `rillet.yml`; rillet v20.

**Spec:** `docs/superpowers/specs/2026-12-03-rillet-account-sync-design.md`

## Global Constraints
- Exact messages: `Success. Rillet created the customer.` · `Success. Rillet updated these fields: <list>.` (list from
  `name`, `billing address`, `email`, joined `, `) · `Success. Rillet customer up to date.` · `Success. Rillet customer
  found.` (reused after a create conflict) · `CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer <id>. Resync the
  account first.` · `CUSTOMER_CREATE_FAILED: Rillet is creating this customer in another run. Resync.` · v20's typed
  rules (`AUTH_FAILED: …`, `VALIDATION_ERROR: Rillet rejected the customer (HTTP <n>).`, `… Rillet did not answer.
  Resync.`), with prefix `CUSTOMER_UPDATE_FAILED` instead of `CUSTOMER_CREATE_FAILED` for an update.
- Idempotency key `dealhub:account:<accountId>`; reference type = config var `External Reference Type`.
- Every answer 200 (Invoke Flow throws on non-2xx). Router caller: success `{ id, tranId, syncSourceId,
  objectUpdatedOn, flowSyncMessage }`, failure `{ error, status: "FAILURE", syncSourceId }`. Invoice Posted caller:
  `{ id, tranId, accountSynced, error, ignoreCallback: true }` after its own ACCOUNT callback `{ customerExternalId,
  status, internalId, externalId, message, syncSourceId }` (no `internalId` on FAILURE). `tranId` = DealHub account id.
- No payload, address or email in logs or messages. Style as the existing steps (headers ≤ 3 lines, helpers below the
  export, lines ≤ 120, file-local helpers: no shared modules). Node from `.nvmrc`. Branch `feat/rillet-account-sync`.
- `renameAttributes` (v22's import-only rename) must not ship again: it would rename the new "Account Sync".
- Import/publish/instance changes: the maintainer's calls.

## Review Focus
- Router envelope vs Invoice Posted request: one reader accepts both (top-level `account`/`entityId` absent in ours):
  test in Task 1.
- Rillet's stored address carries an `id` and may be the same data in another case/whitespace → not a change: test in
  Task 2.
- A create error other than 409 still re-finds (one GET) but must report the create error when nothing is found:
  test in Task 3.
- Build Customer's `MAPPING_INCOMPLETE` (no name) arrives as an ignored step's `error` → FAILURE answer, no create:
  test in Task 2.
- Invoice Posted's last-ended step on a failed account sync is "Return Customer Error" with `error` in its body:
  yaml test in Task 4.

---

### Task 1: Get Account Input (Account Sync)

**Files:** create `integrations/rillet/steps/account-sync-input.cjs`; tests in `steps/account-sync.test.mjs` (extend);
sanitized fixture `integrations/rillet/fixtures/order-executed.json` from `.tmp/order-executed.json` (keep the shape;
invented ids/names, `example.com`, no `companyContact` values).

**Interfaces:** step name "Get Account Input" (so `build-customer.cjs` reads it unchanged). Returns `{ accountId,
customerExternalId, erpId, name, billingContact: { email, address } | null, syncSourceId, objectUpdatedOn,
calledFromInvoicePosted, idempotencyKey }`. Reads `body.data`: `dataPayload.account` (or top-level `account`),
`entityId` fallback for the id, `dataPayload.accountSyncData` (`erpId` only when `objectType` is `ACCOUNT`),
`dataPayload.billingAddress`, `dataPayload.billingEmail` (Invoice Posted only), `customerExternalId`, `syncSourceId`,
`calledFromInvoicePosted === true`, `account.updatedOn` → `objectUpdatedOn` (number or null).

- [ ] Failing tests: the fixture → `{ accountId: <id>, erpId: null, billingContact: { email: null, address: { streetAddressLine1 } },
  calledFromInvoicePosted: false, syncSourceId, objectUpdatedOn: <number>, idempotencyKey: 'dealhub:account:<id>' }`;
  an Invoice Posted request (shape in Task 4) → `calledFromInvoicePosted: true`, email kept, `erpId` from
  `accountSyncData`; `accountSyncData` with another `objectType` → `erpId: null`; no account id → throws
  `MAPPING_INCOMPLETE: the event has no account id.`; no address and no email → `billingContact: null`.
- [ ] Implement; run the file's tests → pass. Commit `feat(rillet): Account Sync reads the router's and Invoice Posted's
  account events`.

### Task 2: Decide Account Sync

**Files:** create `steps/decide-account-sync.cjs`; tests in `account-sync.test.mjs`.

**Interfaces:** reads `getAccountInput`, `buildCustomer` (results, or `{ error }`: Build Customer ignores errors),
`getCustomer` / `findCustomer` (`{ found, customer }` or `{ error }`). Returns `{ action: "create" | "update" | "none"
| "fail", customerId, fields, changed: string[], error }`.

- [ ] Failing tests:
  - Build Customer error `MAPPING_INCOMPLETE: account A has no name. Rillet requires one.` → `fail` with that text.
  - lookup `{ error: 'Rillet GET /customers failed: HTTP 401' }` → `fail`, the v20 AUTH_FAILED text.
  - ERP id, `getCustomer` not found → `fail`, the CUSTOMER_NOT_FOUND_IN_ERP text with the id.
  - no ERP id, not found → `create`.
  - found, same name and an equal address (stored with `id`, other case/spaces) → `none`, `changed: []`.
  - found, other name → `update`, `fields` = `{ name, name_on_invoice }` (both the new name), `changed: ['name']`.
  - found, other complete address → `fields.billing_addresses` = `[built]`, `fields.address` = built, `changed` has
    `billing address`; incomplete DealHub address (Build Customer left it out) → no address change.
  - found without emails, caller gave one → `fields.emails` = built emails, `changed` has `email`; customer with an
    email → never touched.
- [ ] Implement (compare the six address fields trimmed, country upper-case; copy v20's `failureMessage`/`errorText`
  as file-local helpers). Run → pass. Commit `feat(rillet): Decide Account Sync: create, update changed fields, or fail`.

### Task 3: Account Sync response

**Files:** create `steps/account-sync-response.cjs` (step "Build Account Response"); tests in `account-sync.test.mjs`.

**Interfaces:** reads `getAccountInput`, `decideAccountSync`, `createCustomer?`, `findCustomerAgain?`,
`updateCustomerFields?` (each may be `{ error }`). Returns `{ accountSynced, customerId, response, callback }` (shapes
in Global Constraints).

- [ ] Failing tests: create ok → created id, the created message; create `{ error: '… HTTP 409' }` + re-find found →
  success with the found id and `Success. Rillet customer found.`; 409 + nothing found → the "another run" text; create
  400 + nothing found → `VALIDATION_ERROR …`; update ok → the "updated these fields: name, billing address" message;
  update error 503 → `CUSTOMER_UPDATE_FAILED: Rillet did not answer. Resync.`; `none` → up to date; `fail` → its error;
  router caller success/failure answers deep-equal the Global Constraints shapes (with `syncSourceId`,
  `objectUpdatedOn`); Invoice Posted caller → `ignoreCallback: true`, `accountSynced`, callback without `internalId` on
  FAILURE.
- [ ] Implement; run → pass. Commit `feat(rillet): Account Sync answers the router and Invoice Posted as NetSuite's`.

### Task 4: Invoice Posted calls Account Sync

**Files:** `steps/get-invoice-payload.cjs` (`accountFlowInput` and `customerErpId` → `accountSyncRequest`),
`steps/build-invoice.cjs` (customer id from `syncAccount.results.id`), delete `steps/get-customer-id.cjs` and its
tests in `invoice.test.mjs`; tests in `invoice.test.mjs`.

**Interfaces:** `accountSyncRequest` = `{ calledFromInvoicePosted: true, eventType: 'Invoice Posted', entityId:
accountId, customerExternalId, syncSourceId: invoiceNumber, dataPayload: { account: { id, name, updatedOn },
accountSyncData, billingAddress: billingContact.address ?? null, billingEmail: billingContact.email ?? null } }`.

- [ ] Failing tests: the fixture's `accountSyncRequest` deep-equals that shape (no phone, title, shipping contact,
  invoice contacts' names); Build Invoice takes `syncAccount.results.id`; no id → its CUSTOMER_NOT_FOUND_IN_ERP throw.
- [ ] Implement; remove the dead tests and file; run `npm test` (yaml fails until Task 5). Commit `feat(rillet):
  Invoice Posted builds an Account Sync request; Build Invoice reads its customer id`.

### Task 5: YAML, docs

**Files:** `build-yaml.mjs`, `yaml.test.mjs`, regenerated `rillet.yml`, delete `steps/account-sync-placeholder.*`,
`README.md`, `TARGET.md`, arc 0008 and 0005, `TODO.md`.

- [ ] Failing yaml tests:
  - "Account Sync" synchronous: `['Account Sync Trigger', 'Get Account Input', 'Build Customer', 'Has ERP Id', 'Decide
    Account Sync', 'Sync Action', 'Build Account Response', 'Called From Invoice Posted', 'Return Account Response']`;
    Has ERP Id: Yes `['Get Customer']`, Else `['Find Customer']` (`exists(getAccountInput.results.erpId)`); Sync
    Action (`branchOn` on `decideAccountSync.results.action`): Create `['Create Customer', 'Create Failed']` with Create
    Failed = `exists(createCustomer.results.error)` → Yes `['Find Customer Again']`; Update `['Update Customer
    Fields']` (`fields` = ref `decideAccountSync.results.fields`, `customerId` = ref `decideAccountSync.results.customerId`);
    Called From Invoice Posted Yes `['Send Account Callback', 'Check Account Callback']`; Return Account Response 200,
    `buildAccountResponse.results.response`. Ignore on Build Customer, Get/Find Customer, Create Customer, Find Customer
    Again, Update Customer Fields, Send Account Callback. Create Customer: `customer` = `buildCustomer.results`,
    `idempotencyKey` = `getAccountInput.results.idempotencyKey`.
  - Invoice Posted: `… 'Get Subsidiary', 'Sync Account', 'Account Synced', 'Find Invoice', …` (Has ERP Id, Get Customer
    Id, Has Customer, Has Account Callback gone); Sync Account = Invoke Flow "Account Sync", `data` = ref
    `getInvoicePayload.results.accountSyncRequest`; Account Synced = `isTrue(syncAccount.results.accountSynced)`, Else
    `['Return Customer Error']` (404, `syncAccount.results`).
  - No `renameAttributes` in the integration; flow order unchanged; code-step list updated (placeholder out, three new
    files in); the YAML-1.1 branch-name count and allowed names updated (`Create`, `Update`).
- [ ] Implement; `build-yaml.mjs --write`; `npm test`; `iview check` (0 errors; new unverified-action warnings for
  Update Customer Fields expected); `validate-yaml` (valid).
- [ ] Docs: README build sheet (Account Sync table; Invoice Posted rows; Create Account Rillet marked "not called since
  v23"), TARGET change log + Q29, arc 0008 Phase 2 task and log, arc 0005 log, TODO (v23 checks). Commit
  `feat(rillet): Account Sync flow (DealHub → Rillet); Invoice Posted calls it`.

### Task 6: Review, release, checks (⏸ = maintainer)
- [ ] Fresh review of the branch; fix; merge `main` (fast-forward).
- [ ] ⏸ Backup (DEV draft == v22 source `7771d65`), replace-import (re-export == rillet.yml; 7 test URLs unchanged:
  "Account Sync" keeps its URL), ⏸ publish v23.
- [ ] Instance checks (maintainer): an invoice for an existing account (customer found, "up to date", invoice created);
  an executed order for a new account (customer created, DealHub account SUCCESS with the Rillet id) then its invoice
  (found by ERP id); a renamed DealHub account → next invoice updates the Rillet name (Rillet Account Sync logs the echo).
- [ ] Log, TODO.
