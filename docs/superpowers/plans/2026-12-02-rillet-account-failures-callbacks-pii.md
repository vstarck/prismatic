# Account failures, visible callbacks, less personal data: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** account failures reach the DealHub account as FAILURE callbacks, failed DealHub callbacks are never silent,
and code steps keep only the personal data they use.

**Architecture:** "Create Account Rillet" ignores Rillet errors on Find/Create Customer and turns them into a typed
FAILURE callback, sent before it returns; Invoice Posted sends FAILURE ACCOUNT when the linked customer is gone; a new
step logs a failed account callback at error level; "Dealhub Callback" stops ignoring errors; Get Invoice Payload and
Get Account Input pick fields.

**Tech Stack:** CommonJS code steps + node:test (`steps/_harness.mjs`); `build-yaml.mjs` generates `rillet.yml`.

**Spec:** `docs/superpowers/specs/2026-12-02-rillet-account-failures-callbacks-pii-design.md`

## Global Constraints
- Code reads like the existing steps (DealHub's developers review it): `module.exports = async ({ logger, configVars },
  stepResults) => ({ data })`, named locals, small file-local helpers below the export (`assert`, `pick`, `toText`
  style), no shared modules (each file is pasted into Prismatic alone). Headers ≤ 3 comment lines, lines ≤ 120 columns,
  messages whole, the existing message prefixes (`CUSTOMER_CREATE_FAILED:` …). Tests in the existing files, same helpers.
- No personal data in logs or messages: error texts only, never a payload or a Rillet body.
- Router rule (README "Flow Invoice Posted"): the router reads `error` from the step that ended last, and labels the
  event an account when that step's name contains "account". New steps never end a run and never return `error`.
- Branch `feat/rillet-account-failures` from `main`. Node from `.nvmrc` in the same command (`nvm use >/dev/null &&
  …`). Import, publish and instance changes: the maintainer's calls. Commits end with the `Co-Authored-By` trailer.
- Known and left as is (design scope): Get Account Input and Build Customer still throw `MAPPING_INCOMPLETE` (e.g. an
  account without a name), so those failures reach the invoice only, not the account.

## Review Focus
- The Ignore result's `error` may be a string or an object; an object must never be stringified whole (it may carry the
  request): tests in Tasks 1 and 3 pass both shapes.
- Find Customer failing must not lead to Create Customer (a failed search is not "not found"): yaml test in Task 4.
- A Rillet answer with no HTTP status (timeout, reset) reads "did not answer", not VALIDATION_ERROR: test in Task 1.
- Invoice Posted's last-ended step is still the stop step on every failure path (the callback branch sits before
  "Has Customer"): yaml test in Task 4.
- Get Invoice Payload's picked `invoice` still feeds every step: the existing invoice, line and real-payload tests run
  unchanged against it (Task 3).

---

### Task 1: Create Account Rillet reports its own failures

**Files:** `integrations/rillet/steps/build-account-response.cjs`, `integrations/rillet/steps/account.test.mjs`.

**Interfaces:**
- Consumes: `findCustomer.results` = `{ found, customer }` or `{ error }`; `createCustomer.results` = the customer, `{ error }`,
  or absent (step not run).
- Produces: always `callback` (for "Send Account Callback", now sent on both paths). Success unchanged. Failure:
  `{ found: false, response: { error }, callback: { customerExternalId, status: "FAILURE", externalId: accountId,
  message: error } }` (no `internalId`).

- [ ] **Step 1: Failing tests** (extend `responseFrom` to pass any `findCustomer` / `createCustomer` results):
  - find `{ error: 'Rillet GET /customers failed: HTTP 401' }` → `response.error` = `'AUTH_FAILED: Rillet rejected the API
    key. Check the key and the environment in the integration settings.'`, `callback` deep-equals `{ customerExternalId:
    'TENANT-0001', status: 'FAILURE', externalId: 'ACCT-0001', message: <same text> }`; 403 → the same text.
  - create `{ error: { message: 'Rillet POST /customers failed: HTTP 400' } }` (object shape) → `'VALIDATION_ERROR:
    Rillet rejected the customer (HTTP 400).'`
  - create `'… failed: HTTP 503'`, `'… failed: HTTP 429'` and `'Rillet POST /customers failed: timeout of 30000ms
    exceeded'` → `'CUSTOMER_CREATE_FAILED: Rillet did not answer. Resync.'`
  - find `{ error: 'Several Rillet customers hold external reference dealhub ACCT-0001.' }` →
    `'CUSTOMER_CREATE_FAILED: Several Rillet customers hold external reference dealhub ACCT-0001.'`
  - find error wins over a create result (find failed, create absent) and the create error is read when find succeeded.
  - the existing no-id test also expects the FAILURE `callback` with its message.
  - an error object with extra keys (`{ message: '… HTTP 400', config: { data: 'billing@example.com' } }`): no message
    contains `billing@example.com`.
- [ ] **Step 2:** `node --test integrations/rillet/steps/account.test.mjs` → the new tests fail.
- [ ] **Step 3: Implement** in `build-account-response.cjs`: read the error (`findCustomer.results.error`, then
  `createCustomer?.results?.error`); file-local helpers `errorText(error)` (a string as is, else `error.message`, else
  `"unknown error"`) and `failureMessage(text)` (the status from `/failed: HTTP (\d{3})/`: 401/403 → AUTH_FAILED, 429 or
  ≥ 500 → did not answer, other 4xx → VALIDATION_ERROR; a `Rillet <METHOD> <path> failed:` text without `HTTP` → did
  not answer; anything else → `CUSTOMER_CREATE_FAILED: <text>`). One `failure(error)` builder shared by the error and
  no-id paths; `logger.warn` the error with the account id, as the success path logs `info`. Update the 2-line header.
- [ ] **Step 4:** run the file's tests → pass; `npm test` → pass.
- [ ] **Step 5: Commit** `feat(rillet): Create Account Rillet reports Rillet failures to the DealHub account`.

### Task 2: FAILURE ACCOUNT when the linked customer is gone

**Files:** `integrations/rillet/steps/get-customer-id.cjs`, `integrations/rillet/steps/invoice.test.mjs`.

**Interfaces:** Produces, ERP-id path not found: `{ found: false, response: { error }, sendAccountCallback: true,
callback: { customerExternalId, status: "FAILURE", externalId: accountId, message } }`. Every other path unchanged
(the account flow's own error: `sendAccountCallback` stays absent, the account flow already called back).

- [ ] **Step 1: Failing test:** update `'getCustomerId fails when Rillet no longer has the linked customer, and creates
  none'` to deep-equal the shape above, invoice error unchanged, callback `message` = `'CUSTOMER_NOT_FOUND_IN_ERP: Rillet
  no longer has customer CUS-9. Resync the account first.'` (PRD Story 14's text, with the id). Add: with the account
  flow's `{ error }`, the result has no `sendAccountCallback` key.
- [ ] **Step 2:** run `invoice.test.mjs` → fails.
- [ ] **Step 3: Implement:** the ERP-id branch builds the FAILURE callback next to its invoice error; keep `notFound()`
  for the other paths. Header: say the ACCOUNT callback goes out for "found by reference" and "gone from Rillet".
- [ ] **Step 4:** run → pass. **Step 5: Commit** `feat(rillet): Invoice Posted reports a deleted Rillet customer on the account`.

### Task 3: Check Account Callback step; less personal data

**Files:** create `integrations/rillet/steps/check-account-callback.cjs`; modify `get-invoice-payload.cjs`,
`get-account-input.cjs`; tests in `account.test.mjs` (check step, account input) and `invoice.test.mjs` (payload).

**Interfaces:**
- Check Account Callback, two callers (both name their callback step "Send Account Callback"): reads
  `sendAccountCallback.results`, the account id from `getAccountInput.results.accountId` or
  `getInvoicePayload.results.accountId`; returns `{ sent: true }` or `{ sent: false }` (never `error`); on failure
  `logger.error("DealHub ACCOUNT callback failed for account <id>: <text>")`.
- Get Invoice Payload: `invoice` = `pick(invoice, ["invoiceNumber", "invoiceDate", "dueDate", "currency", "total",
  "invoiceItems"])`; `accountFlowInput` = `{ id, encodedId, account: { id, name }, billingContact: { email, address } |
  null, customerExternalId }`.
- Get Account Input: `billingContact: { email, address } | null`; `shippingContact` removed. Other keys unchanged.

- [ ] **Step 1: Failing tests.** Check step (the harness `run` takes a logger: add an optional capturing logger to
  `_harness.mjs`, e.g. `run(step, stepResults, configVars, logger)`): `{}` results → `{ sent: true }`, nothing logged;
  `{ error: 'Request failed with status code 500' }` and `{ error: { message: '…', config: { data: 'billing@example.com' } } }`
  with `getAccountInput` → `{ sent: false }`, one error line naming `ACCT-0001` and the message, never the email; the
  same with `getInvoicePayload` instead. Payload: `Object.keys(p.invoice)` equals the six keys; `p.accountFlowInput`
  deep-equals the shape above for the fixture (no `shippingContact`, contact without name/phone); a payload without
  `billingContact` → `billingContact: null`. Account input: `billingContact` deep-equals `{ email, address }`, no
  `shippingContact` key. Update `invokeBody()` in `account.test.mjs` to the new `accountFlowInput` shape.
- [ ] **Step 2:** run both files → the new tests fail.
- [ ] **Step 3: Implement.** Check step: ≤ 3-line header (why the callback is ignored and where the error goes);
  `toText` as in Task 1's `errorText`. Payload and input: a file-local `billingContactOf(contact)`; reuse `pick`.
- [ ] **Step 4:** `npm test` → pass (invoice, line and real-payload tests unchanged).
- [ ] **Step 5: Commit** `feat(rillet): log failed account callbacks; keep only the contact fields the customer needs`.

### Task 4: YAML, docs

**Files:** `integrations/rillet/build-yaml.mjs`, `yaml.test.mjs`, `mocked-runs.mjs`, `README.md`, `TARGET.md`,
regenerated `rillet.yml`; `arc/0005-rillet-integration.md`, `TODO.md`.

- [ ] **Step 1: Failing yaml tests:**
  - Create Account Rillet top level = `['Create Account Rillet Trigger', 'Get Account Input', 'Find Customer', 'Find
    Failed', 'Build Account Response', 'Send Account Callback', 'Check Account Callback', 'Has Customer', 'Return Account
    Response']`; "Find Failed" = `exists(findCustomer.results.error)`, Yes `[]`, Else `['Customer Exists']`; Customer
    Exists Else = `['Build Customer', 'Create Customer']`; Find Customer and Create Customer `errorHandlerType: ignore`.
  - Invoice Posted top level: `'Has Account Callback'` (renamed from "Account Ids Missing") right after `'Get Customer
    Id'` and before `'Has Customer'`; its Yes = `['Send Account Callback', 'Check Account Callback']`.
  - Both "Send Account Callback" steps ignore errors; "Dealhub Callback" (flow Dealhub Callback) has no `errorConfig`.
  - Check Account Callback steps carry `check-account-callback.cjs` (add it to `CODES`).
- [ ] **Step 2:** `npm test` → the yaml tests fail.
- [ ] **Step 3: Implement** in `build-yaml.mjs`: `callback()` no longer adds `IGNORE_ERRORS`; the two account callbacks
  pass it (a third `extra` argument, as `step()` has); Find/Create Customer in Create Account Rillet pass it; nest
  Customer Exists in `ifExists('Find Failed', 'findCustomer.results.error', [], [...])`; move and rename the Invoice
  Posted branch. One comment line per change where the reason isn't obvious (e.g. why "Find Failed" exists).
- [ ] **Step 4:** `node integrations/rillet/build-yaml.mjs --write`; `npm test`; `node tools/iview/iview.mjs check
  integrations/rillet/rillet.yml` (0 errors); `npx prism integrations validate-yaml integrations/rillet/rillet.yml
  --profile dealhub-dev` (valid).
- [ ] **Step 5: Docs.** README build sheet: Create Account Rillet table (rows renumbered, Ignore on 3 and 4.Else.2,
  "Find Failed", "Check Account Callback"), Invoice Posted rows 5–6 (order, rename, check step), Dealhub Callback row 3
  (errors no longer ignored: the run fails, the router ignores it), the setup line about the Billy connection; mocked run
  5's check text ("the Billy step fails and the run fails"). TARGET change log line. Arc 0005: tick the PRD review task's
  three items, log line. TODO "Later": `rillet` Find/Create Customer return the whole customer (only `id` is read).
- [ ] **Step 6: Commit** `feat(rillet): account failures and callback errors in the flows; docs`.

### Task 5: Review, release, DEV checks (maintainer's calls marked ⏸)

- [ ] Fresh review of the branch (code style against the existing steps included); fix; merge into `main` (fast-forward).
- [ ] ⏸ Backup: export DEV "Rillet", unwrap `definition:`, compare with v19's source (`cf943ea`), commit.
- [ ] ⏸ Replace-import `rillet.yml`; re-export == `rillet.yml` (0 diffs); the 6 flows' test URLs unchanged; publish v20.
- [ ] ⏸ Instance on v20 (maintainer). Checks:
  1. Designer mocked run 1 (new tag): success as before; Get Account Input / Get Invoice Payload results trimmed; the
     callback fails (no Billy connection in the test config) and Check Account Callback logs it at error level. This
     shows the Ignore `error` shape: record it in `docs/prismatic/low-code/steps-and-data.md` §7.
  2. Designer mocked run 5: the Dealhub Callback run fails at "Dealhub Callback".
  3. Account failure without writes (proposal, needs approval): on the instance, External Reference Type set to an
     unknown slug (Rillet's search then answers empty, its create 4xx: `docs/apps/rillet.md`), one invoice for a **new**
     DealHub account → the DealHub account shows FAILURE `VALIDATION_ERROR: …`, the invoice CUSTOMER_NOT_FOUND_IN_ERP;
     restore the slug, Resync the invoice → customer created, account SUCCESS.
- [ ] Log (memory, arc 0005, README "Published / instance"), TODO Done.
