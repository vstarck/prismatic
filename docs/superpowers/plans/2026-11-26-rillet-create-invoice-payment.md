# Rillet Create Invoice Payment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `rillet` component action "Create Invoice Payment" that records one payment on one Rillet invoice, its inputs checked before the call.

**Architecture:** One action in the DealHub component repo, next to List Invoice Payments, using the existing client,
`invoiceEndpoints.PAYMENTS` and `RilletApiError`. Separate inputs (Invoice ID, Amount, Currency, Date, Account Code)
build Rillet's three-field body. Unit tests with nock; an opt-in live write test.

**Tech Stack:** TypeScript, `@prismatic-io/spectral` 10.39.3, vitest, nock, Biome.

**Spec:** `docs/superpowers/specs/2026-11-26-rillet-create-invoice-payment-design.md`

## Global Constraints
- Repo `external/prismatic`, branch `DEV-51920`, component dir `components/rillet`. Node from the root `.nvmrc`
  (`source ~/.nvm/nvm.sh; nvm use` in `/home/valentin/code/dacodes/prismatic`).
- Commit subject: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailers.
- Never stage `README.md` (repo root) or `components/README.md` (untracked). Stage files by path.
- Before each commit: `node tools/secrets/secrets.mjs --repo external/prismatic` (from our repo root) finds nothing.
- No push, no publish (the maintainer does both). No live write without the maintainer's approval for that run.
- Validation errors: `new RilletApiError("VALIDATION_ERROR", null, message)`; messages name the input, never its value.
- Body sent: exactly `{ amount: { amount, currency }, date, account_code }`.

## Review Focus
1. Amounts a person might pass: `"0"`, `"-5"`, `"1e3"`, `"1,000.00"`, `" 100.50 "`, number `100.5`, `NaN` — positives
   accepted and sent as plain decimal strings, everything else refused before any call.
2. Dates: `"2026-02-30"` (not a real day) and `"2026-11-26T00:00:00Z"` (datetime) refused, not shifted or truncated.
3. Currency `"usd"` sent as `"USD"`; `"US"`, `"USDX"`, `"U$D"` refused.
4. A 5xx or lost answer on the POST is not retried (a second payment would be created): exactly one request.
5. A Rillet 4xx (e.g. 422 overpayment) throws `RilletApiError` `VALIDATION_ERROR` with the status, and the message
   carries no amount, date or account code.

Each line has its test in Task 1.

---

### Task 1: Create Invoice Payment action

**Files:**
- Create: `external/prismatic/components/rillet/src/actions/invoice/createInvoicePayment.ts`
- Create: `external/prismatic/components/rillet/src/inputs/invoice/createInvoicePayment.ts`
- Create: `external/prismatic/components/rillet/src/tests/actions/invoice/createInvoicePayment.test.ts`
- Modify: `external/prismatic/components/rillet/src/actions/invoice/index.ts` (register `createInvoicePayment`)
- Modify: `external/prismatic/components/rillet/src/actions/invoice/examplePayloads.ts` (add `CREATE_INVOICE_PAYMENT`)
- Modify: `external/prismatic/components/rillet/README.md` (a ✅ row after List Invoice Payments)

**Interfaces:**
- Consumes: `invoiceIdInputs` (`inputs/invoice/invoiceId`), `assertInvoiceId`, `createRilletClient`,
  `invoiceEndpoints.PAYMENTS(id)`, `RilletApiError`, test helpers `fakeConnection`, `SANDBOX`.
- Produces: action key `createInvoicePayment`, inputs `connection`, `invoiceId`, `amount`, `currency`, `date`,
  `accountCode`; result `{ data: { payment } }` (Rillet's response body as is). Task 2 calls it by that key.

- [ ] **Step 1: Write the failing tests** in `createInvoicePayment.test.ts`, same harness/nock setup as
  `listInvoicePayments.test.ts`. A `run(overrides)` helper with defaults
  `{ connection: fakeConnection(), invoiceId: " <ID> ", amount: "100.50", currency: "usd", date: "2026-11-26", accountCode: " 11111 " }`.
  Tests:
  - `posts Rillet's body and returns the payment`: nock `.post(PATH, { amount: { amount: "100.50", currency: "USD" }, date: "2026-11-26", account_code: "11111" })`
    replies 200 with a payment (`status: "UNCLEARED"`, amount `"100.5"`); `result.data` equals `{ payment }`.
  - `accepts a number amount`: `amount: 100.5` → body amount `"100.5"`.
  - `trims a padded amount`: `" 100.50 "` → `"100.50"`.
  - `refuses amounts that are not positive decimals` (`test.each`): `"0"`, `"0.00"`, `"-5"`, `"1e3"`, `"1,000.00"`, `""`,
    `"abc"`, `NaN` → rejects `{ name: "RilletApiError", reason: "VALIDATION_ERROR" }`, message contains `"Amount"`,
    (no interceptor defined: with `disableNetConnect`, a request would fail with a network error, not this reason).
  - `refuses a currency that is not 3 letters` (`test.each`): `"US"`, `"USDX"`, `"U$D"`, `""` → `VALIDATION_ERROR`, message contains `"Currency"`.
  - `refuses a date that is not YYYY-MM-DD` (`test.each`): `"2026-11-26T00:00:00Z"`, `"26/11/2026"`, `"2026-2-3"`, `""` → message contains `"Date"`.
  - `refuses a date that is not a real day`: `"2026-02-30"`, `"2026-13-01"` → `VALIDATION_ERROR`.
  - `refuses a blank account code`: `"  "` → message contains `"Account Code"`.
  - `refuses a blank invoice id`: `"  "` → `VALIDATION_ERROR` (from `assertInvoiceId`).
  - `validation messages never quote the value`: for a bad amount `"1,000.00"` and bad date `"2026-02-30"`, the
    message does not contain the value.
  - `does not retry a 500` and `does not retry a lost answer`: two interceptors for the same POST, the first replies
    500 (resp. `.replyWithError("socket hang up")`), the second 200; the run rejects `reason: "UNAVAILABLE"` and
    `nock.pendingMocks()` still has length 1 (the second was never called).
  - `throws VALIDATION_ERROR on a Rillet 422`: reply 422 `{ title: "Unprocessable", detail: "Amount exceeds amount due" }`
    → `{ reason: "VALIDATION_ERROR", status: 422 }`; message contains neither `"100.50"` nor `"11111"`.
  - `throws NOT_FOUND on 404`.

- [ ] **Step 2: Run them and watch them fail**

  Run (in `external/prismatic/components/rillet`): `npx vitest run src/tests/actions/invoice/createInvoicePayment.test.ts`
  Expected: FAIL — action `createInvoicePayment` not found in the component.

- [ ] **Step 3: Implement the inputs** in `inputs/invoice/createInvoicePayment.ts`: `amount` (string, required,
  comments: positive decimal, e.g. `100.50`; numbers accepted), `currency` (string, required, ISO 4217, e.g. `USD`,
  the invoice's currency), `date` (string, required, `YYYY-MM-DD`, the payment date; a datetime is refused so a time zone
  can't move the day), `accountCode` (string, required, label "Account Code": the Rillet bank account's
  `account_code`, see List Bank Accounts). `clean` with `util.types.toString(value).trim()`, as `invoiceId` does
  (a number amount becomes its string). Default export `{ amount, currency, date, accountCode }`.

- [ ] **Step 4: Implement `createInvoicePayment`** in `actions/invoice/createInvoicePayment.ts`, modelled on
  `listInvoicePayments.ts`. Description: creates one payment on one invoice; Rillet answers `UNCLEARED`; **not
  idempotent** (Rillet has no key for payments): list the invoice's payments first. Checks in input order:
  `assertInvoiceId`; amount `/^\d+(\.\d+)?$/` and `Number(amount) > 0`; currency `/^[A-Za-z]{3}$/` then
  `toUpperCase()`; date `/^\d{4}-\d{2}-\d{2}$/` and round-trips through `new Date(\`${date}T00:00:00Z\`).toISOString().slice(0, 10) === date`;
  accountCode non-empty. Messages: `"Amount must be a positive decimal, e.g. 100.50."`, `"Currency must be a 3-letter
  ISO code."`, `"Date must be a calendar date, YYYY-MM-DD."`, `"Account Code is required."`. Then
  `client.post(invoiceEndpoints.PAYMENTS(invoiceId), body)`; return `{ data: { payment: data } }`.
  Register in `actions/invoice/index.ts`; add `CREATE_INVOICE_PAYMENT = { payment: LIST_INVOICE_PAYMENTS.payments[0] }`
  as `examplePayload`.

- [ ] **Step 5: Run the tests and the component checks**

  Run: `npx vitest run src/tests/actions/invoice/createInvoicePayment.test.ts` → all PASS.
  Run: `npm test && npm run typecheck && npm run lint && npx biome format .` → all green, no format diff.

- [ ] **Step 6: README row**, after List Invoice Payments: `| ✅ Create Invoice Payment | One payment on one invoice
  (amount, currency, date `YYYY-MM-DD`, account code), checked before the call; Rillet answers it `UNCLEARED`. Returns
  `{ payment }`. Not idempotent (no Rillet key): list the invoice's payments first; a POST is never retried on 5xx | `POST /invoices/{id}/payments` |`

- [ ] **Step 7: Commit** (from `external/prismatic`, after the secret scan)

```bash
git add components/rillet/src/actions/invoice/createInvoicePayment.ts components/rillet/src/inputs/invoice/createInvoicePayment.ts components/rillet/src/tests/actions/invoice/createInvoicePayment.test.ts components/rillet/src/actions/invoice/index.ts components/rillet/src/actions/invoice/examplePayloads.ts components/rillet/README.md
git commit -m "DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Create Invoice Payment: one payment on one invoice, inputs checked before the call."
```

### Task 2: Live write test (opt-in)

**Files:**
- Create: `external/prismatic/components/rillet/src/tests/live/invoicePayment.write.live.test.ts`

**Interfaces:**
- Consumes: action `createInvoicePayment` (Task 1), action `listInvoicePayments`.

- [ ] **Step 1: Write the test**, modelled on `invoice.write.live.test.ts`: header comment (writes one UNCLEARED
  payment per run to the SANDBOX, left there, deletable in Rillet's UI; opt-in `RILLET_LIVE_WRITE=1 npm run test:live`;
  never production). Enabled only when `RILLET_LIVE_WRITE === "1"`, `RILLET_API_KEY` set, environment `sandbox`, and
  `RILLET_TEST_INVOICE_ID` and `RILLET_TEST_ACCOUNT_CODE` set. Test `a created payment is listed on its invoice`:
  `createInvoicePayment` with `amount: "1.00"`, `currency: "USD"`, today's UTC date, the account code; expect
  `payment.id` a string and `payment.status` `"UNCLEARED"`; then `listInvoicePayments` contains a payment with that id.
  On failure log Rillet's error body as the existing test does.

- [ ] **Step 2: Check it is skipped by default**

  Run: `npm run test:live -- src/tests/live/invoicePayment.write.live.test.ts` without `RILLET_LIVE_WRITE`
  Expected: the suite is skipped (0 run). Running it for real is a sandbox write: ask the maintainer first.

- [ ] **Step 3: Commit** (secret scan first)

```bash
git add components/rillet/src/tests/live/invoicePayment.write.live.test.ts
git commit -m "DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Create Invoice Payment: opt-in live write test (sandbox)."
```
