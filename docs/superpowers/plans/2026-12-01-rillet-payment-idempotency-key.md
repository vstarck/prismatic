# Idempotency Key on Create Invoice Payment: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Create Invoice Payment" takes an optional Idempotency Key, sent as Rillet's `Idempotency-Key` header, and a
keyed POST becomes safe for the client to retry.

**Architecture:** One new input and a header in the action; the shared client's `shouldRetry` treats a POST that
carries `Idempotency-Key` like an idempotent request (plus 409). Everything lives in DealHub's repo,
`external/prismatic/components/rillet` (branch `DEV-51920`).

**Tech Stack:** TypeScript, Spectral, vitest + nock, Biome.

**Spec:** `docs/superpowers/specs/2026-12-01-rillet-payment-idempotency-key-design.md`

## Global Constraints
- Run from `external/prismatic/components/rillet` with Node from its `.nvmrc`: `source ~/.nvm/nvm.sh; nvm use >/dev/null;` in the same command.
- Header name exactly `Idempotency-Key`; value `toIdempotencyKey(key)` (`src/util/idempotencyKey.ts`).
- Empty or blank key → no header, request and retries exactly as today.
- Messages never quote input values; never log the key's source string or the API key.
- Commits in DealHub's repo: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no
  body, no trailers; never stage the untracked `README.md`, `components/README.md`.
- No push, no publish: the maintainer's calls after the review.

## Review Focus
- A keyed POST that times out (`ECONNABORTED`) is not retried, as for GET today (the request may still be running; a
  retry would hit 409 anyway).
- The header check is case-insensitive (Axios may hold it as `idempotency-key`).
- An unkeyed POST still isn't retried on 5xx, network error or 409 (the anti-goal).
- 429 still retried for any POST, keyed or not.
- A whitespace-only key sends no header.

---

### Task 1: Client retries a keyed POST

**Files:**
- Modify: `src/client.ts` (`shouldRetry`)
- Test: `src/tests/client.test.ts`

**Interfaces:**
- Produces: `shouldRetry(error: AxiosError): boolean`, same signature; a POST with an `Idempotency-Key` header is
  retried on a network error without response (not `ECONNABORTED`), on 5xx, and on 409.

- [ ] **Step 1: Failing tests** (next to "does not retry a 5xx on POST"):

```ts
const KEY = { headers: { "Idempotency-Key": "0199e21a-14c2-7abc-9d3e-223344556677" } };

test("retries a 5xx on a POST that carries an Idempotency-Key", async () => {
  const scope = nock(SANDBOX).post("/customers").reply(503).post("/customers").reply(200, { id: "c1" });
  const { data } = await client().post("/customers", {}, KEY);
  expect(data).toEqual({ id: "c1" });
  expect(scope.isDone()).toBe(true);
});

test("retries a lost answer on a keyed POST", async () => {
  // replyWithError("socket hang up") then 200 → resolves with the 200
});

test("retries a 409 on a keyed POST (the first is still processing)", async () => {
  // 409 then 200 → resolves with the 200
});

test("reads the key header case-insensitively", async () => {
  // headers { "idempotency-key": ... }, 503 then 200 → resolves
});

test("does not retry a 409 on an unkeyed POST", async () => {
  // one 409 → rejects, reason VALIDATION_ERROR, status 409; scope done (once)
});
```

- [ ] **Step 2: Run, watch them fail**

Run: `source ~/.nvm/nvm.sh; nvm use >/dev/null; npx vitest run src/tests/client.test.ts`
Expected: FAIL on the keyed tests (rejected with UNAVAILABLE / VALIDATION_ERROR); the unkeyed 409 test passes already.

- [ ] **Step 3: Implement** in `shouldRetry`: `keyed` = method is `post` and the request headers hold
`Idempotency-Key` (any case; `AxiosHeaders` or a plain object). `retriable = idempotent || keyed`; keep 429 first;
`keyed && status === 409` → true. Update the doc comment above it.

- [ ] **Step 4: Run, watch them pass, then the suite**

Run: `source ~/.nvm/nvm.sh; nvm use >/dev/null; npx vitest run src/tests/client.test.ts && npm test && npm run typecheck && npm run lint`
Expected: PASS, no type or lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/client.ts src/tests/client.test.ts
git commit -m "DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Rillet client: retry a POST that carries an Idempotency-Key."
```

### Task 2: Create Invoice Payment takes an Idempotency Key

**Files:**
- Modify: `src/inputs/invoice/createInvoicePayment.ts`, `src/actions/invoice/createInvoicePayment.ts`, the component `README.md` row (line 51)
- Test: `src/tests/actions/invoice/createInvoicePayment.test.ts`, `src/tests/live/invoicePayment.write.live.test.ts`

**Interfaces:**
- Consumes: Task 1's `shouldRetry` (keyed POST retried), `toIdempotencyKey(key: string): string`.
- Produces: action input `idempotencyKey` (string, optional, trimmed).

- [ ] **Step 1: Failing tests**

```ts
const UUID_KEY = "0199e21a-14c2-7abc-9d3e-aabbccddeeff";

test("sends a UUID key as the Idempotency-Key header", async () => {
  nock(SANDBOX, { reqheaders: { "idempotency-key": UUID_KEY } }).post(PATH, body()).reply(200, payment);
  const result = await run({ idempotencyKey: ` ${UUID_KEY} ` });
  expect(result?.data).toEqual({ payment });
});

test("sends any other key as its UUID v8", async () => {
  // reqheaders "idempotency-key": uuidV8Sha256("dealhub:payment:PAY-1"); run({ idempotencyKey: "dealhub:payment:PAY-1" })
});

test("sends no Idempotency-Key without a key", async () => {
  // badheaders: ["idempotency-key"]; run() and run({ idempotencyKey: "  " }) both succeed
});

test("retries a 500 when keyed, and returns the payment", async () => {
  // keyed: 500 then 200 → payment; nock.pendingMocks() empty
});
```

The existing "does not retry a 500" / "does not retry a lost answer" tests stay as they are (unkeyed).

- [ ] **Step 2: Run, watch them fail**

Run: `source ~/.nvm/nvm.sh; nvm use >/dev/null; npx vitest run src/tests/actions/invoice/createInvoicePayment.test.ts`
Expected: FAIL (no header sent; unknown input ignored).

- [ ] **Step 3: Implement**
- Input `idempotencyKey` in `inputs/invoice/createInvoicePayment.ts`, label "Idempotency Key", `required: false`, the
  same `clean` as the other inputs (trim), `example: "dealhub:payment:PAY-ZNBGZ1PQ"`, comments: a stable string (or a
  UUID) per payment, sent as Rillet's `Idempotency-Key` (a non-UUID becomes its UUID v8); Rillet returns the first
  payment for a repeat within 24 h, after that a repeat creates a second payment; with a key, a failed or lost call is
  retried safely; without one, list the invoice's payments first.
- Action: pass `{ headers: { "Idempotency-Key": toIdempotencyKey(key) } }` to `client.post` only when the key is
  non-empty. Description: "Records one payment on one invoice; Rillet answers it `UNCLEARED`. With an Idempotency Key a
  repeat within 24 h returns the first payment; without one, list the invoice's payments first." Replace the comment
  above the POST accordingly.
- README row 51: same facts (key, 24 h, retried only when keyed).
- Live write test: add a second opt-in test, "a repeated call with the same key returns the same payment" (key
  `rillet-live-test:${Date.now()}`, two calls, same `payment.id`, logs the id for manual cleanup).

- [ ] **Step 4: Run, watch them pass, then the suite**

Run: `source ~/.nvm/nvm.sh; nvm use >/dev/null; npm test && npm run typecheck && npm run lint && npm run build`
Expected: PASS; build succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/inputs/invoice/createInvoicePayment.ts src/actions/invoice/createInvoicePayment.ts src/tests/actions/invoice/createInvoicePayment.test.ts src/tests/live/invoicePayment.write.live.test.ts README.md
git commit -m "DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Create Invoice Payment: optional Idempotency Key (header), safe retries when set."
```

Then, in our repo: arc 0007 task ticked as "built, not published", log line; TODO item for the publish (maintainer).
The live write test (sandbox payment, deleted after) and the v15 publish are the maintainer's calls after review.
