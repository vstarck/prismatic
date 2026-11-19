# Rillet Invoice Posted line loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Invoice Posted validates and maps each invoice line inside a Prismatic loop, with an early return on a bad line, and sends Rillet the same body as today.

**Architecture:** Two new code steps (`validate-line.cjs`, `build-line.cjs`) run per line inside `loop/loopOverItems`. `build-invoice.cjs` keeps the header and takes its items from the loop's results. `build-yaml.mjs` generates the loop. Tests simulate the loop in the harness.

**Tech Stack:** Node 26 (`.nvmrc`), `node:test`, CommonJS code steps, `yaml` (generator), prism 11.4.0 (validate-yaml).

**Spec:** `docs/superpowers/specs/2026-11-19-rillet-line-loop-design.md`

## Global Constraints

- Same Rillet body as today for every valid invoice: every existing assertion in `steps/invoice.test.mjs` keeps its expected values.
- Loop component `{ isPublic: true, key: 'loop', version: 6 }` (latest public in DEV, `prism components list --search loop`, 2026-11-19). Loop YAML shape: `action.key: loopOverItems`, `inputs.items` as a reference, body in `steps:` (Xero export, `examples/dealhub-dev/xero-export.yml` L1618–1631).
- Step names: `Loop Over Items` (id `loopOverItems`), `Validate Line`, `Line Valid`, `Build Line`, `Return Line Error`. "Line Valid" without the spec's "?" (step ids derive from names; no existing name has punctuation). Planner's call.
- Loop body reads `stepResults.loopOverItems.currentItem` and `stepResults.loopOverItems.index` (0-based); Build Invoice reads `stepResults.loopOverItems.results`.
- Bad-line message: `MAPPING_INCOMPLETE: line <n> of invoice <number> has no <field>.`, `<n>` = `invoiceLineNumber`, else `String(index + 1)`.
- "Present" means `!= null` (the fixtures carry `periodStartDate: null`). A number field is valid only when `typeof v === 'number' && Number.isFinite(v)` (every fixture field is a number; a string fails loudly). Planner's call.
- No persist-data steps. No step-id constants in step files. Step files keep their comment headers (stripped in the YAML).
- Test command (repo root): `bash -c 'source ~/.nvm/nvm.sh >/dev/null && nvm use 26 >/dev/null && npm test'`.

## Review Focus

1. Loop results not shaped as the docs say (null, wrapped, wrong count): Build Invoice must throw a typed error, not send a short body. Test in Task 2.
2. Empty `invoiceItems`: the loop runs zero times; Build Invoice still fails with "has no lines". Test in Task 2.
3. A free line (`amount: 0`, `taxAmount: 0`) is valid: 0 is not "missing". Test in Task 1.
4. A line without a period (`null` dates) is valid and maps without `revenue`. Covered by the fixture test through the loop helper (Task 2).
5. A line without `invoiceLineNumber`: the error names it by `index + 1`. Test in Task 1.

---

### Task 1: Validate Line step

**Files:**
- Create: `integrations/rillet/steps/validate-line.cjs`
- Create: `integrations/rillet/steps/line.test.mjs`
(`npm test` picks up `line.test.mjs` by itself: `tools/run-tests.mjs` walks `integrations/`.)

**Interfaces:**
- Consumes: `stepResults.loopOverItems.{currentItem, index}`, `stepResults.getInvoicePayload.results.invoice.invoiceNumber`.
- Produces: `{ data: { valid: true } }` or `{ data: { valid: false, response: { error } } }`. Task 3 branches on `validateLine.results.valid` and stops with `validateLine.results.response`.

- [ ] **Step 1: Write the failing tests** in `line.test.mjs`. A helper `check(change, index = 0)` runs `validate-line.cjs` on line `index` of `fixture('invoice-posted')` after `change(line)`, with `getInvoicePayload.results.invoice.invoiceNumber = 'INV-1001'`.

```js
test('validateLine accepts the fixture lines, including one without a period', ...) // both lines → { valid: true }
test('validateLine accepts a free line', ...)            // amount 0, taxAmount 0 → { valid: true }
test('validateLine accepts a line without taxAmount', ...) // delete taxAmount → valid
for (const field of ['id', 'amount', 'quantity'])
  test(`validateLine stops a line without ${field}`, ...) // delete → { valid: false, response: { error:
                                                         //   `MAPPING_INCOMPLETE: line 1 of invoice INV-1001 has no ${field}.` } }
test('validateLine stops a non-numeric amount', ...)      // amount '100.00' → error "… line 1 … has no amount."
for (const field of ['taxAmount', 'periodStartDate', 'periodEndDate'])
  test(`validateLine stops a present but non-numeric ${field}`, ...) // 'x' → "… has no <field>."
test('validateLine names a line by its position when it has no number', ...)
  // index 1, delete invoiceLineNumber and id → "MAPPING_INCOMPLETE: line 2 of invoice INV-1001 has no id."
```

- [ ] **Step 2: Run** `node --test integrations/rillet/steps/line.test.mjs` (Node 26). Expected: FAIL, cannot find `validate-line.cjs`.

- [ ] **Step 3: Implement** `validate-line.cjs`: header comment in the style of `get-customer-id.cjs` (step name, flow, what it returns, that the router reads `error` as FAILURE). Checks in this order, first failure wins: `id` (non-empty), `amount`, `quantity` (required numbers), `taxAmount`, `periodStartDate`, `periodEndDate` (numbers when present).

- [ ] **Step 4: Run** the same command. Expected: PASS. Then the full suite. Expected: PASS, nothing else changed.

- [ ] **Step 5: Commit** `feat(rillet): Validate Line step for the Invoice Posted line loop`.

### Task 2: Build Line step; Build Invoice takes the loop's results

**Files:**
- Create: `integrations/rillet/steps/build-line.cjs`
- Modify: `integrations/rillet/steps/build-invoice.cjs` (the `lines.map` body moves out; header comment updated)
- Modify: `integrations/rillet/steps/_harness.mjs` (add `runLoop`)
- Modify: `integrations/rillet/steps/invoice.test.mjs` (the `build()` helper and the three real-payload tests go through the loop)
- Modify: `integrations/rillet/steps/line.test.mjs` (Build Line tests)

**Interfaces:**
- Consumes: Task 1's `validate-line.cjs`.
- Produces:
  - `build-line.cjs` → `{ data: item }`, the item exactly as today's `lines.map` produced it (`product_id`, `description`, `quantity`, `total_amount`, `tax_amount`, optional `revenue.period`, `external_references`). Reads `loopOverItems.{currentItem, index}`, `getInvoicePayload.results.{invoice.currency, invoice.invoiceNumber, charges}`, config var `Rillet Product Id`. Throws `MAPPING_INCOMPLETE` for a missing currency or an empty `Rillet Product Id`.
  - `build-invoice.cjs` → unchanged body shape; `items` = `stepResults.loopOverItems.results`.
  - `_harness.mjs`: `runLoop(items, iterate)` → `Promise<Array>`; calls `iterate({ currentItem, index })` per item in order, collects the return values.

- [ ] **Step 1: Write the failing tests.**
  - `invoice.test.mjs`: replace `build()` with `buildViaLoop({ p, change, customerId, configVars })`. It takes `p` = a `getInvoicePayload` result (default: the `invoice-posted` fixture after `change`). For each line it runs Validate Line and asserts `valid` (a valid fixture line must never stop), then Build Line, through `runLoop`. Then it runs Build Invoice with `loopOverItems: { results }`. Every existing `build(...)` call and the three real-payload tests use it. Their assertions don't change.
  - New in `invoice.test.mjs`:
    ```js
    test('buildInvoice fails when the loop returned a different number of items', ...)
      // loopOverItems.results = [first item only], fixture has 2 lines → rejects /^Error: INVOICE_CREATE_FAILED:.*1 item\(s\) for 2 line\(s\)/
    test('buildInvoice fails when the loop returned no results', ...) // results undefined → same error with 0 item(s)
    test('buildInvoice fails on an invoice without lines', ...)       // invoiceItems [] , results [] → /^Error: MAPPING_INCOMPLETE:.*has no lines/
    ```
  - New in `line.test.mjs`:
    ```js
    test('buildLine fails on an empty product config var', ...) // 'Rillet Product Id': ' ' → /^Error: MAPPING_INCOMPLETE:.*Rillet Product Id/
    test('buildLine fails without a currency', ...)            // invoice.currency deleted → /^Error: MAPPING_INCOMPLETE:.*currency/
    ```

- [ ] **Step 2: Run** the full suite. Expected: FAIL (no `build-line.cjs`, no `runLoop`).

- [ ] **Step 3: Implement.** Move `money`, `toMinor`, `currencyDecimals` and the period logic into `build-line.cjs`. `toDate`, `configVar` and `assert` are copied into both files (code steps can't share modules; spec). In `build-invoice.cjs`, after the existing checks and the "no lines" check: if `!Array.isArray(items) || items.length !== lines.length`, throw `INVOICE_CREATE_FAILED: invoice <number>: the line loop returned <k> item(s) for <m> line(s).` (k = 0 when not an array). Planner's call on the reason code. Keep the `logger.info` line.

- [ ] **Step 4: Run** the full suite. Expected: PASS. Every pre-existing assertion is unchanged (check `git diff` on the test file: only helper calls change).

- [ ] **Step 5: Commit** `refactor(rillet): map invoice lines per line (Build Line) for the line loop`.

### Task 3: Generate the loop in rillet.yml

**Files:**
- Modify: `integrations/rillet/build-yaml.mjs` (component `loop`, a `loopOver(name, itemsRef, steps)` helper, Invoice Exists → Else)
- Modify: `integrations/rillet/yaml.test.mjs`
- Modify: `integrations/rillet/rillet.yml` (regenerated, never hand-edited)
- Modify: `integrations/rillet/README.md` (build sheet rows 8.Else.*, mocked runs section)
- Modify: `integrations/rillet/TARGET.md` (change log line)

**Interfaces:**
- Consumes: the step files from Tasks 1–2.
- Produces: Invoice Exists → Else = `[Loop Over Items, Build Invoice, Create Invoice]`. Loop `items` = ref `getInvoicePayload.results.invoice.invoiceItems`. Loop body = `[Validate Line, Line Valid, Build Line]`. Line Valid: Yes = `[]`, Else = `[Return Line Error]`, a stop with status `400` and `jsonBody` ref `validateLine.results.response`.

- [ ] **Step 1: Write the failing tests** in `yaml.test.mjs`:
  - `allSteps` also descends into `s.steps` (loop bodies). Add a `loopBody(flowName, stepName)` helper returning body step names.
  - `CODES` gains `['Invoice Posted', 'Validate Line', 'validate-line.cjs']` and `['Invoice Posted', 'Build Line', 'build-line.cjs']`.
  - Component versions: add `loop: 6`.
  - Branch names under YAML 1.1: `names.length` 18 → 21.
  - Invoice Posted structure: `branch('Invoice Posted', 'Invoice Exists', 'Else')` = `['Loop Over Items', 'Build Invoice', 'Create Invoice']`. `loopBody(...)` = `['Validate Line', 'Line Valid', 'Build Line']`. Loop `items` input = `{ type: 'reference', value: 'getInvoicePayload.results.invoice.invoiceItems' }`.
  - Early returns: `branch('Invoice Posted', 'Line Valid', 'Else')` = `['Return Line Error']`. `stop('Invoice Posted', 'Return Line Error')` = `['400', 'validateLine.results.response']`.
  - "no stop step has 'account'": stop count 4 → 5.
  - New: `test('no Invoice Posted step saves state', ...)`, no step with component key `persist-data` (anti-goal).

- [ ] **Step 2: Run** the full suite. Expected: FAIL on the new structure assertions (and the drift test once the generator changes).

- [ ] **Step 3: Implement** the generator change, then `node integrations/rillet/build-yaml.mjs --write`.

- [ ] **Step 4: Verify.**
  - Full suite: PASS.
  - `node tools/iview/iview.mjs check integrations/rillet/rillet.yml`: 0 errors. New warnings: only `unverified-*` on the loop, if the card lacks v6 keys; record them in the commit message.
  - `node tools/iview/iview.mjs tree integrations/rillet/rillet.yml --flow 1`: the loop sits under 8.Else.
  - `npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` (Node 26): valid. Read-only, no import.

- [ ] **Step 5: Update docs.**
  - README build sheet: rows `8.Else.1 Loop Over Items`, `8.Else.1.1 Validate Line`, `8.Else.1.2 Line Valid`, `8.Else.1.2.Else.1 Return Line Error`, `8.Else.1.3 Build Line`, `8.Else.2 Build Invoice`, `8.Else.3 Create Invoice`. Note that loop results come from the last body step (to verify in the mocked run).
  - Mocked runs section: run 6, the Invoice Posted body with line 1's `amount` removed → expected `400`, `{ error: "MAPPING_INCOMPLETE: line 1 of invoice … has no amount." }`, no invoice in Rillet.
  - TARGET.md change log: 2026-11-19 entry.

- [ ] **Step 6: Commit** `feat(rillet): loop over invoice lines in Invoice Posted (Validate Line, Build Line)`.

### Task 4: Deploy to DEV and verify (maintainer actions)

**Files:**
- Modify: `integrations/rillet/rillet-export.yml` (backup before the import, export after)
- Modify: `integrations/rillet/README.md` (status row), `arc/0005-rillet-integration.md` (log), `TODO.md`, `memory/log/2026-11-19.md`

- [ ] **Step 1:** Maintainer exports the live "Rillet" (`SW5…NjA0MDQ5`) and the agent commits it as `rillet-export.yml` (backup rule). If it differs from `rillet.yml`, stop and show the diff: DealHub may have edited it in the designer.
- [ ] **Step 2:** Maintainer imports `rillet.yml` into that integration (replace: explicit approval).
- [ ] **Step 3:** Mocked runs in the designer, all must pass:
  - run 3 (new invoice): same body in Rillet as before
  - run 4 (re-sent): found, no second invoice
  - run 6 (bad line): `400` with the message, no invoice in Rillet; and "Return Line Error" is the step that ended last, with the `error` in its result (the router reads that, not the status). Review 2026-11-19
  - In run 3's step results: `loopOverItems.results` is the array of Build Line items in line order. If not, stop: the spec's fallback (B) needs the maintainer.
- [ ] **Step 4:** Export again, commit; publish as integration v5; TODO item for DealHub's instance update to v5 (replacing the v4 item). Arc 0005 log, session log.
- [ ] **Step 5: Commit** `chore(rillet): line loop imported, mocked runs pass, export after import`.
