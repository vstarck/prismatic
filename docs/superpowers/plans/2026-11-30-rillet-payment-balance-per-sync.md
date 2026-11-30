# DealHub balance read per payment: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** each missing Rillet payment is sent to DealHub's `syncPayment` with DealHub's balance as it is just before
that payment, so one refused payment no longer makes the later ones in the run fail.

**Architecture:** Sync Payment (loop body of "Update Invoice Payments") re-reads DealHub's payments for the invoice
before each `syncPayment` and computes the balance itself; Get Missing Payments stops computing balances. Two code
steps change; the flow structure doesn't.

**Tech Stack:** CommonJS code steps (`integrations/rillet/steps/*.cjs`, inlined by `build-yaml.mjs`), `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-30-rillet-payment-balance-per-sync-design.md`

## Global Constraints
- Sync Payment never throws: every failure goes through `fail(reason, detail)` → `{ shouldContinue: false, reason, paymentId }`.
- Never log the secret, a signature, or any DealHub body other than an error `message` (capped at 200 chars).
- Both DealHub calls signed as today: hex HMAC-SHA256 of `${timestamp}.${tenantId}.${body}`, headers as `buildHmacHeaders`.
- Balance = Rillet `total` (`stepResults.checkInvoice.results.total`) − sum of DealHub payment amounts, exact decimal sum (`addDecimals`).
- Code steps are self-contained: copy helpers, don't `require` local files.
- Run tests with Node from `.nvmrc`: `source ~/.nvm/nvm.sh; nvm use >/dev/null;` in the same command.

## Review Focus
- An earlier payment in the run synced: the next one must see it in DealHub's re-read (balance lower by its amount).
- DealHub's re-read already holds this Rillet id (a retried or concurrent run): no second `syncPayment`.
- A DealHub amount that is a number with float noise (e.g. `0.1`): summed exactly, not `0.30000000000000004`.
- The re-read fails (network, 5xx, non-array, malformed amount): payment fails with a reason, the loop continues.
- `invoiceBalance` lingering on loop items from an old run's results: ignored.

---

### Task 1: Sync Payment re-reads DealHub before each payment

**Files:**
- Modify: `integrations/rillet/steps/sync-payment.cjs`
- Test: `integrations/rillet/steps/dealhub.test.mjs`

**Interfaces:**
- Consumes: `stepResults.getInput.results.invoiceId`, `stepResults.checkInvoice.results.total` (string or number),
  `stepResults.loopOverItems.currentItem` = `{ id, date, amount, currency }` (any `invoiceBalance` on it is ignored).
- Produces: unchanged result shape `{ shouldContinue, reason, paymentId }`; new reasons `dealhub_bad_payments`, and the
  re-read's `dealhub_unreachable` / `dealhub_http_<status>`.

- [ ] **Step 1: Update the fixtures and write the failing tests**

`loopItem` gains `checkInvoice: { results: { total: '1304.25' } }` and drops `invoiceBalance` from `MISSING`.
`stubFetch` responders route on the URL: `getPaymentsByInvoiceInternalId` → `{ status: 200, body: [] }` unless a test
says otherwise. Existing syncPayment tests keep their assertions on the **`syncPayment` call** (find it by URL, not
`calls[0]`). New tests:

```js
test('syncPayment re-reads DealHub first and sends total minus its payments', async () => {
  const calls = stubFetch(dealhub([{ id: 'dh-1', paymentInternalId: null, amount: 100 }, { id: 'dh-2', paymentInternalId: 'x', amount: 0.25 }]));
  const { data } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  assert.deepEqual(calls.map((c) => c.url.split('?')[0].split('/').pop()), ['getPaymentsByInvoiceInternalId', 'syncPayment']);
  expectSigned(calls[0]);
  assert.deepEqual(JSON.parse(calls[0].body), { invoiceInternalId: 'inv-1' });
  assert.equal(JSON.parse(calls[1].body).invoice_balance, 1204);
});

test('syncPayment ignores an invoiceBalance left on the loop item', async () => {
  const calls = stubFetch(dealhub([]));
  const item = { ...loopItem, loopOverItems: { currentItem: { ...MISSING, invoiceBalance: 1 }, index: 0 } };
  await runLogged(syncPayment, item);
  assert.equal(JSON.parse(calls[1].body).invoice_balance, 1304.25);
});

test('syncPayment skips a payment DealHub already has', async () => {
  const calls = stubFetch(dealhub([{ id: 'dh-1', paymentInternalId: 'p1', amount: 100 }]));
  const { data, logs } = await runLogged(syncPayment, loopItem);
  assert.deepEqual(data, { shouldContinue: true, reason: null, paymentId: 'p1' });
  assert.equal(calls.length, 1);
  assert.deepEqual(logs, ['info Rillet payment p1 is already in DealHub (dh-1): not sent again']);
});

test('syncPayment fails the payment, without throwing, when the re-read fails', async () => {
  // network error → dealhub_unreachable; 503 → dealhub_http_503; body {} → dealhub_bad_payments;
  // [{ id: 'dh-1', amount: NaN-ish 'abc' }] → dealhub_bad_payments. In each: no syncPayment call.
});

test('syncPayment sums DealHub amounts exactly', async () => {
  // total '0.30', DealHub amounts 0.1 and 0.1 → invoice_balance 0.1
});

// 2026-11-30, INV-000001: DealHub $1.00 due; a $5 refused must not poison the next payment.
test('a refused payment does not change the balance sent for the next one (loop)', async () => {
  // A fake DealHub holding payments [{amount: 999}] on total '1000': syncPayment answers 409 when invoice_balance !=
  // 1000 − sum, 400 'amount exceeds remaining balance' when amount > balance, else 200 and stores the payment.
  // runLoop over [{id:'a', amount:'5'}, {id:'b', amount:'0.50'}, {id:'c', amount:'5'}].
  // Expect results: a → dealhub_http_400, b → synced (sent balance 1), c → dealhub_http_400 (sent balance 0.5, not −4.5).
});
```

`dealhub(payments)` is a test helper: a responder answering the re-read with `payments` and `syncPayment` with 200.

- [ ] **Step 2: Run, watch them fail**

Run: `cd integrations/rillet && source ~/.nvm/nvm.sh; nvm use >/dev/null; node --test steps/dealhub.test.mjs`
Expected: FAIL, the new tests (one call made, `invoice_balance` undefined or from the item).

- [ ] **Step 3: Implement in `sync-payment.cjs`**

After the connection check and before the POST: `readDealhubPayments()` → `{ payments } | { failure }`, signed with
`buildHmacHeaders`; then the skip (log as in the test), then `invoice_balance = addDecimals([total, ...amounts.map(negate)])`
with `addDecimals`, `negate` and `DECIMAL` copied from `get-missing-payments.cjs`. A DealHub amount is valid when
`Number.isFinite(Number(a)) && DECIMAL.test(String(a))`. Failures via `fail`, details: `getPaymentsByInvoiceInternalId:
network error` / `getPaymentsByInvoiceInternalId: HTTP <status>` / `getPaymentsByInvoiceInternalId: unexpected response`
/ `DealHub payment <id> has a malformed amount`. Update the header comment.

- [ ] **Step 4: Run, watch them pass, then the whole suite**

Run: `cd integrations/rillet && source ~/.nvm/nvm.sh; nvm use >/dev/null; node --test steps/dealhub.test.mjs && cd ../.. && npm test`
Expected: PASS (the Get Missing Payments balance tests still pass: Task 2 removes them).

- [ ] **Step 5: Commit**

```bash
git add integrations/rillet/steps/sync-payment.cjs integrations/rillet/steps/dealhub.test.mjs
git commit -m "fix(rillet): Sync Payment reads DealHub's balance before each payment"
```

### Task 2: Get Missing Payments stops computing balances; YAML and docs

**Files:**
- Modify: `integrations/rillet/steps/get-missing-payments.cjs`, `integrations/rillet/steps/payments.test.mjs`
- Regenerate: `integrations/rillet/rillet.yml`
- Docs: `integrations/rillet/README.md` (Update Invoice Payments description), `integrations/rillet/TARGET.md` (change log)

**Interfaces:**
- Consumes: Task 1's Sync Payment (computes its own balance).
- Produces: `missingPayments` items `{ id, date, amount, currency }`.

- [ ] **Step 1: Change the tests**

Replace the balance tests with: `each missing payment carries its Rillet facts` → items without `invoiceBalance`;
`a malformed invoice total throws` kept (only when something is missing); the DealHub-amount throw test removed
(Task 1 owns it). Remove the `addDecimals`-based tests (moved to Task 1). Keep ordering, status, warning tests.

- [ ] **Step 2: Run, watch the facts test fail**

Run: `cd integrations/rillet && source ~/.nvm/nvm.sh; nvm use >/dev/null; node --test steps/payments.test.mjs`
Expected: FAIL (`invoiceBalance` still present).

- [ ] **Step 3: Implement**

Drop `invoiceBalance`, `dealhubAmounts`, `addDecimals`, `negate` from `get-missing-payments.cjs`; keep the
malformed-total check; fix the comment that described the balance.

- [ ] **Step 4: Regenerate and verify**

Run: `source ~/.nvm/nvm.sh; nvm use >/dev/null; node integrations/rillet/build-yaml.mjs --write && npm test && node tools/iview/iview.mjs check integrations/rillet/rillet.yml && npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev`
Expected: suite passes, `check` clean, YAML valid. `git diff --stat integrations/rillet/rillet.yml` touches only the two code steps.

- [ ] **Step 5: Docs and commit**

README: Update Invoice Payments, Sync Payment re-reads DealHub before each payment. TARGET change log: 2026-11-30
entry (bug, fix). Then:

```bash
git add integrations/rillet/steps/get-missing-payments.cjs integrations/rillet/steps/payments.test.mjs integrations/rillet/rillet.yml integrations/rillet/README.md integrations/rillet/TARGET.md
git commit -m "fix(rillet): Get Missing Payments no longer pre-computes balances"
```

Import (backup first), publish and the INV-000001 re-run are the maintainer's calls after the branch review.
