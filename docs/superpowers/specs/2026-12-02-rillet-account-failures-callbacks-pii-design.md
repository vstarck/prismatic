# Account failures, visible callbacks, less personal data (design, short)

Arc 0005, the last PRD review fixes (2026-12-01). Approaches chosen by the maintainer 2026-12-02: A (the account flow
reports its own failures) and A (fail where safe, log where not). One integration release, no component change.
Sources: PRD Story 2 ("Account errors show on the account, not on the invoice"; failures CUSTOMER_CREATE_FAILED,
VALIDATION_ERROR), Story 14 (typed reasons; CUSTOMER_NOT_FOUND_IN_ERP for "account, invoice": "The customer is not in
Rillet. Resync the account first."), the PRD review findings.

## Intent
- An account that can't be synced shows FAILURE on the DealHub account, with the reason, not only on the invoice.
- A DealHub callback that fails is never silent.
- Personal data is used only where strictly needed (maintainer, 2026-12-02). The PRD marks no field confidential, so
  Prismatic's step-result retention stays as is and nothing goes to DealHub about it.

Non-goals: Rillet's `detail` in messages (TARGET Q27, open); trimming the rillet component's outputs (Find / Create
Customer return the whole customer: TODO "Later"); setting up alert monitors (instance config, not YAML).

## Facts
- Neither NetSuite Subskribe nor Xero sends a FAILURE ACCOUNT callback: their account flows call back on success only
  (`ns-billy-export.yml` flow #3 `buildCallbackPayload`).
- The Subskribe router calls "Dealhub Callback" with `errorHandlerType: ignore`
  (`subskribe-generic-router-export.yml`), so that flow failing changes nothing for the router.
- Step error handling Ignore: the step's result carries an `error` property (`docs/prismatic/low-code/steps-and-data.md`
  §7). Its exact shape (string or `{ message }`) is UNVERIFIED: read both.
- Rillet errors reach the flow as `Rillet <METHOD> <path> failed: HTTP <status>` (or the network error), with no Rillet
  body (`components/rillet/src/client.ts`). The reason comes from the status.
- Build Customer reads only the account's `id` and `name` and the billing contact's `email` and `address`; Invoice
  Posted's steps read only the invoice's number, dates, currency, total and items.
- Monitor triggers "Execution Failed" and "Log Level Matched or Exceeded" exist (`runtime-and-operations.md`, Alerting).

## Design
1. **FAILURE ACCOUNT from "Create Account Rillet".** Find Customer and Create Customer: error handling Ignore. Build
   Account Response checks `findCustomer.results.error`, then `createCustomer.results.error`; on an error it returns
   `found: false`, `response: { error }` and a FAILURE `callback` (`{ customerExternalId, status: "FAILURE", externalId:
   accountId, message }`, no `internalId`). Typed message from the status in the error text: 401/403 → `AUTH_FAILED:
   Rillet rejected the API key. Check the key and the environment in the integration settings.`; 429, 5xx, no answer →
   `CUSTOMER_CREATE_FAILED: Rillet did not answer. Resync.`; other 4xx → `VALIDATION_ERROR: Rillet rejected the
   customer (HTTP <status>).`; anything else (incl. Find Customer's "several customers") → `CUSTOMER_CREATE_FAILED:
   <error text>`. The no-id case (today's only `found: false`) gets the same callback. The flow sends the callback
   (Send Account Callback moves before Has Customer, or a second callback step on the Else path: builder's call), then
   returns 404 `{ error }` as today. Invoice Posted is unchanged: Get Customer Id already turns `{ error }` into
   CUSTOMER_NOT_FOUND_IN_ERP with the account's reason appended.
2. **FAILURE ACCOUNT from "Invoice Posted" when the linked customer is gone.** Get Customer Id, ERP-id path, not found:
   besides the invoice error, `sendAccountCallback: true` with a FAILURE callback (`CUSTOMER_NOT_FOUND_IN_ERP: The
   customer is not in Rillet. Resync the account first.`, no `internalId`). Today's "Account Ids Missing" branch sends it
   before Has Customer stops the run: the branch moves above Has Customer (or the stop path gets its own callback:
   builder's call). Risk accepted: whether DealHub keeps the earlier ids on FAILURE is unverified (the PRD says it does).
3. **Visible callback failures.** "Dealhub Callback" flow: its callback step no longer ignores errors (the run fails;
   "Execution Failed" can alert). The account callback steps in "Create Account Rillet" and "Invoice Posted" keep
   Ignore; a step after each logs at error level when `results.error` is set (`DealHub ACCOUNT callback failed for
   account <id>: <message>`, no payload) and the run goes on.
4. **Less personal data.** Get Invoice Payload: `invoice` keeps `invoiceNumber`, `invoiceDate`, `dueDate`, `currency`,
   `total`, `invoiceItems`; `accountFlowInput` = `{ id, encodedId, account: { id, name }, billingContact: { email,
   address }, customerExternalId }` (no shipping contact). Get Account Input returns `billingContact: { email, address }`
   only. Any other reference to `getInvoicePayload.results.invoice.*` in the YAML must use a kept field (check).

## Tasks
Test-first per step file; YAML (error handling, step order, new log steps), README build sheet, TARGET change log;
review; release (backup, import, publish) and DEV checks:
- one invoice for a new account: success path unchanged, step results trimmed;
- one account failure showing FAILURE on the DealHub account, and the Ignore `error` shape seen in a real run. The way
  to cause it is proposed in the plan and approved by the maintainer (it touches the DEV instance or Rillet sandbox).

## Decisions after review (2026-12-02)
- Create Account Rillet's "Return Customer Error" answers **200** with `{ error }`, not 404: Invoke Flow is Spectral's
  `invokeFlow`, a plain `axios.post` (`@prismatic-io/spectral` `dist/serverTypes/context.js`), which throws on a
  non-2xx answer. With 404 Invoice Posted would end at "Sync Account" with axios' generic message instead of the typed
  reason. The router reads `error` from a 200 body (TARGET §6), so nothing else changes. To confirm in DEV check 3.
