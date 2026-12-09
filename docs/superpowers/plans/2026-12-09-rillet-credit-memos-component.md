# Rillet credit memos, part 1: sandbox probes and component (rillet v26) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove on the sandbox that Rillet credit memos work for our invoices, then release four Rillet-only actions as
rillet v26: Get Credit Memo, Find Credit Memo by External Reference, Create Credit Memo, Reconcile Credit Memo
Applications.

**Architecture:** Task 1 is a gate: three probes with a throwaway script. If Rillet refuses to apply a memo to a
`REVENUE_RECOGNITION_ONLY` invoice, or credits show up as payments, stop and report; nothing else in this plan runs. The
actions copy their invoice twins (Get Invoice, Find Invoice by External Reference, Create Invoice, Create Invoice
Payment): the component reports facts and the integration (part 2) decides.

**Tech Stack:** TypeScript, Spectral, vitest + nock, biome (DealHub repo `external/prismatic`, branch `DEV-51920`); our
repo's component builder (`components/rillet/builder.json`, probes).

**Spec:** `docs/superpowers/specs/2026-12-09-rillet-credit-memos-design.md` (Before building; Component `rillet` v26).

## Global Constraints

- Action keys and labels: `getCreditMemo` "Get Credit Memo"; `findCreditMemoByExternalReference` "Find Credit Memo by
  External Reference"; `createCreditMemo` "Create Credit Memo"; `reconcileCreditMemoApplications` "Reconcile Credit Memo
  Applications".
- Endpoints (`src/endpoints/creditMemo.ts`): `LIST`/`CREATE` `/credit-memos`; `GET(id)` `/credit-memos/{id}`;
  `APPLICATIONS(id)` `/credit-memos/{id}/applications`; ids through `encodeURIComponent`, as `invoiceEndpoints`.
- Every Rillet write needs the maintainer's approval at that moment: the probes, and the opt-in live write test.
- Error messages name the input, never its value (`invalidInput`'s rule). Rillet's `detail` never goes into a message.
- Page size 100, page cap 50 (as List Payments Updated Since). No `debug` input.
- Component code: biome line width 100, `npx biome format .` reports no fixes.
- DealHub commits: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no
  trailers; never pushed by us. Run `node tools/secrets/secrets.mjs --repo external/prismatic` before committing there.
- An action ships only if it is listed in `components/rillet/builder.json` `surface.actions` and has
  `components/rillet/probes/action.<key>.json`.
- Probe objects stay in the sandbox (as earlier probes). Never commit the API key or response bodies with customer data.

## Review Focus

- The reference type comes back as `Customer_Custom` while we search for `CUSTOMER_CUSTOM` → still found (Task 2 test).
- A memo on page 2 of the customer's memos → found; the same reference on two memos → throws (Task 2 test).
- Reconcile with an empty array → refused before any request: Rillet needs at least one, and "remove all" is a
  different endpoint (Task 3 test).
- An Idempotency Key on Create Credit Memo → sent as the `Idempotency-Key` header in UUID form (`toIdempotencyKey`), so
  a 409 is retried (Task 3 test).
- Create Credit Memo with `items: []` or a body that isn't a JSON object → refused before any request (Task 3 test).

---

### Task 1: Sandbox probes (gate)

**Files:**
- Create: `.tmp/probe-credit-memos.mjs` (git-ignored; reads `RILLET_API_KEY` from `.env`, sandbox base URL as
  `components/rillet` uses, prints status and the fields below, never the key)
- Modify: `docs/apps/rillet.md` (new section "Credit memos", with the date and "curl/script, sandbox, approved write")

- [ ] **Step 1: Read-only preparation.** Pick a sandbox customer and one of its `REVENUE_RECOGNITION_ONLY` invoices
  with `amount_due` ≥ 2 (an `INV-TEST-*` invoice from an earlier mocked run), a product carrying a "DealHub SKU" value,
  and its subsidiary. Run `GET /credit-memos?customer_id=<id>&limit=100`: record the list's top-level keys and its
  pagination key.
- [ ] **Step 2: Ask the maintainer to approve probe 1** (customer, subsidiary, product and amount named). Run
  `POST /credit-memos` with `credit_memo_number` `PROBE-CM-<epoch>`, `external_references [{ type: "CUSTOMER_CUSTOM",
  id: "PROBE-CM-<epoch>" }]`, one item `{ description, price { product_id, quantity: 1, amount_per_unit { amount: "1.00",
  currency: "USD" } } }`. Record:
  - the status code;
  - `credit_memo_number` and the reference as stored (type casing);
  - the currency on `total`, and on the UK subsidiary if the customer is UK;
  - `status`, `remaining_amount`.
- [ ] **Step 3: Ask approval for probe 2.** The same body with a new number `PROBE-CM-<epoch>-K`, posted twice with
  header `Idempotency-Key: <uuid>`. Record: the same id twice, and how many memos have that number. Then post the first
  probe's number again without a key: refused (status, `title`) or a second memo?
- [ ] **Step 4: Ask approval for probe 3.** `POST /credit-memos/{probe 1 id}/applications` with
  `{ applications: [{ invoice_id, amount { amount: "1.00", currency: "USD" }, application_date: <today> }] }`. Record:
  - the status code; the memo's `status`, `remaining_amount` and `applications[0].id`;
  - the invoice's `amount_due` and `status` (re-read).

  Then, read-only:
  - Does `GET /invoices/{id}/payments` list the credit?
  - Does `GET /invoice-payments?updated.gt=<1 hour ago>`?
  - Did the DEV instance's "Rillet Webhook" flow run within 5 minutes (`prism executions list --instance …`), and which
    event was it?
- [ ] **Step 5: Gate.** Write the results to `docs/apps/rillet.md` and stop. Report to the maintainer before Task 2 if:
  - probe 3 was refused, or
  - the credit appears as a payment (the payments list, or `invoice-payment-updated`), or
  - the memo's currency isn't the line's currency.

  Otherwise note in the arc log whether the Idempotency Key works (the integration plan reads it).
- [ ] **Step 6: Commit** `docs(rillet): credit memo probes (create, idempotency, apply to a revenue-recognition invoice)`.

### Task 2: Read actions: Get Credit Memo, Find Credit Memo by External Reference

**Files (DealHub repo `external/prismatic/components/rillet`):**
- Create:
  - `src/endpoints/creditMemo.ts`
  - `src/util/creditMemoId.ts` (`assertCreditMemoId`, as `util/invoiceId.ts`)
  - `src/inputs/creditMemo/creditMemoId.ts`
  - `src/inputs/creditMemo/findCreditMemoByExternalReference.ts`
  - `src/actions/creditMemo/{getCreditMemo,findCreditMemoByExternalReference,index,examplePayloads}.ts`
- Modify: `src/actions/index.ts` (`...creditMemoActions`)
- Test:
  - `src/tests/actions/creditMemo/getCreditMemo.test.ts`
  - `src/tests/actions/creditMemo/findCreditMemoByExternalReference.test.ts`
  - `src/tests/live/creditMemo.live.test.ts`
- Docs: `README.md` action table, rows after List Invoice Payments.
- Our repo:
  - `components/rillet/builder.json` (`surface.actions` += both keys)
  - `components/rillet/probes/action.getCreditMemo.json` (cases found / not found / api error, as
    `action.getInvoice.json`)
  - `components/rillet/probes/action.findCreditMemoByExternalReference.json` (found on page 2 / not found / api error)

**Interfaces:**
- Produces:
  - `creditMemoEndpoints` as in Global Constraints.
  - `getCreditMemo({ connection, creditMemoId })` → `{ data: { found: boolean, creditMemo: object | null } }`. A 404
    (`RilletApiError` reason `NOT_FOUND`) → `found: false`.
  - `findCreditMemoByExternalReference({ connection, customerId, externalReferenceType, externalReferenceId })` →
    `{ data: { found: boolean, creditMemo: object | null } }`.
    - Pages `GET /credit-memos?customer_id=&limit=100&cursor=` with the list and pagination keys Task 1 recorded.
    - A memo matches when one of its `external_references` has `type` equal ignoring case and `id` exactly equal.
    - Several matches → `invalidInput("Several Rillet credit memos hold external reference <type> <id>.")`.

- [ ] **Step 1: Write the failing tests.**
  - get: `found` (200 → `{ found: true, creditMemo }`); `not found` (404 → `{ found: false, creditMemo: null }`); 500 →
    rejects; empty id → rejects `VALIDATION_ERROR` before any request.
  - find:
    - `matches the reference across pages`: page 1 = two other memos + `next_cursor`; page 2 = the memo with
      `[{ type: "Customer_Custom", id: "CM-0001" }]`. Search `CUSTOMER_CUSTOM` / `CM-0001` → found.
    - `id matches exactly`: `cm-0001` → `found: false`.
    - `several holders throw`.
    - `stops after 50 pages`.
    - `customer, type and id are required`.
- [ ] **Step 2:** `npx vitest run src/tests/actions/creditMemo` → FAIL (modules missing).
- [ ] **Step 3: Implement.**
  - get's description: "Gets one credit memo by its Rillet id, with its applications and remaining amount. Returns found:
    false when Rillet has no such memo."
  - find's description: "Finds the one credit memo of a customer that holds an external reference (all the customer's
    memo pages). Returns found: false when none does, and fails when several do."
  - Example payloads: sandbox-shaped, from the Task 1 response, with no names or emails.
- [ ] **Step 4:** Same command → PASS; then `npm test`, `npm run typecheck`, `npx biome format .` (no fixes),
  `npm run lint`, `npm run build`.
- [ ] **Step 5:** Live read test (as `bankAccount.live.test.ts`): get the Task 1 probe memo → `found: true`; find it by
  its `CUSTOMER_CUSTOM` reference → its id. `npm run test:live -- creditMemo` → PASS.
- [ ] **Step 6:** README rows; `builder.json` + probes; `npm run builder -- surface rillet --org dev` shows both as `+`.
- [ ] **Step 7: Commit.**
  - DealHub repo: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Get Credit Memo and Find Credit Memo by External Reference.`
  - Our repo: `feat(rillet-component): builder surface and probes for the credit memo read actions`.

### Task 3: Write actions: Create Credit Memo, Reconcile Credit Memo Applications

**Files (DealHub repo, same component):**
- Create:
  - `src/inputs/creditMemo/createCreditMemo.ts` (`creditMemo`, a JSON code input; `idempotencyKey`, an optional
    string, as `inputs/invoice/createInvoice.ts`)
  - `src/inputs/creditMemo/applications.ts`
  - `src/actions/creditMemo/{createCreditMemo,reconcileCreditMemoApplications}.ts`
- Modify: `src/actions/creditMemo/index.ts`, `examplePayloads.ts`
- Test:
  - `src/tests/actions/creditMemo/createCreditMemo.test.ts`
  - `src/tests/actions/creditMemo/reconcileCreditMemoApplications.test.ts`
  - `src/tests/live/creditMemo.write.live.test.ts` (opt-in)
- Docs: README rows.
- Our repo: `builder.json` += both keys; probes `action.createCreditMemo.json` (created / api error) and
  `action.reconcileCreditMemoApplications.json` (reconciled / api error).

**Interfaces:**
- Consumes: Task 2's `creditMemoEndpoints`, `assertCreditMemoId`, `creditMemoId` input.
- Produces:
  - `createCreditMemo({ connection, creditMemo, idempotencyKey })` → `{ data: { creditMemo: object } }`.
    - The body goes through `toJsonObject(creditMemo, "Credit Memo")`, then is sent as given.
    - Empty or missing `items` → `invalidInput("Credit Memo needs items: Rillet requires at least one.")`.
    - A key goes as header `Idempotency-Key: toIdempotencyKey(key)`, as Create Invoice Payment (so `shouldRetry` retries
      a 409).
  - `reconcileCreditMemoApplications({ connection, creditMemoId, applications })` → `{ data: { creditMemo: object } }`.
    - `applications`: an array (or a JSON array string) of `{ invoice_id, amount: { amount, currency }, application_date }`.
    - 1+ items, each with those three keys, else `invalidInput` naming "Applications".
    - Sent as `{ applications }`. No key: the call states the whole set, so repeating it changes nothing.

- [ ] **Step 1: Write the failing tests.**
  - create:
    - `posts the body as given`: nock matches the exact body; returns `{ creditMemo }`.
    - `sends the Idempotency-Key header`: key `dealhub:credit-memo:CM-0001` → header = `toIdempotencyKey` of it.
    - `retries a keyed 409 once and returns the memo`.
    - `rejects items: [] before any request`.
    - `rejects a non-object body`.
  - reconcile:
    - `posts the whole set`: two applications → body `{ applications: [both] }`; returns `{ creditMemo }`.
    - `accepts a JSON string`.
    - `rejects []`.
    - `rejects an item without application_date` (message names "Applications").
    - `500 → rejects`.
- [ ] **Step 2:** `npx vitest run src/tests/actions/creditMemo` → FAIL.
- [ ] **Step 3: Implement.**
  - create's description: "Creates a credit memo from Rillet's request body (unapplied). Find it by external reference
    first; pass an Idempotency Key so a repeat can't create it twice."
  - reconcile's description: "Sets a credit memo's applications to exactly the given list: applications not in it are
    removed, new ones added, changed ones updated. Pass every application the memo should keep."
- [ ] **Step 4:** Same command → PASS; full checks as Task 2 Step 4.
- [ ] **Step 5:** Opt-in live write test (`RILLET_LIVE_WRITE=1`, sandbox only), with the customer, product and invoice
  from Task 1:
  1. create `LIVE-CM-<epoch>` with a key; create again with the same key → same id;
  2. reconcile with one 1.00 application → `remaining_amount` 0;
  3. read it back with get.

  **Ask the maintainer before running** `RILLET_LIVE_WRITE=1 npm run test:live -- creditMemo.write` → PASS.
- [ ] **Step 6:** README rows; `builder.json` + probes; `builder surface` shows both as `+`.
- [ ] **Step 7: Commit.**
  - DealHub repo: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Create Credit Memo and Reconcile Credit Memo Applications.`
  - Our repo: `feat(rillet-component): builder surface and probes for the credit memo write actions`.

### Task 4: Docs and release handoff

- [ ] **Step 1:** Our repo:
  - `docs/apps/rillet.md` (anything new from the live runs);
  - component card (`npm run cards`);
  - arc 0009 tasks and log, TODO (`@maintainer`: push and publish v26), session log.

  Commit `docs(rillet): credit memo component actions ready for v26`.
- [ ] **Release (maintainer):** push `DEV-51920`; `npm run builder -- publish rillet --org dev --confirm dev` (v26).
  We commit `components/rillet/published/dev.json` (`chore(rillet-component): record v26 published to DEV`).
