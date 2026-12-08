# Rillet: product mapping by a "DealHub SKU" custom field — design

Date: 2026-12-08 · Arc 0005 · Status: draft for approval

## Why

Every invoice line goes to one fixed Rillet product (config var "Rillet Product Id"). DealHub asked for a catalog
mapping like their other ERPs (daily, 2026-12-07). Xero, NetSuite and Sage match the line's DealHub product `sku` to an
ERP item field. Rillet has no SKU field and no product search by field, so the maintainer proposed, and the client
accepted ("Yes custom field is ok", 2026-12-08), a product-only Rillet custom field "DealHub SKU": the admin picks the
SKU on each Rillet product from a dropdown.

## Goals

- Each line's Rillet product comes from its DealHub SKU: line `planId` → `plans[planId].productId` →
  `products[productId].sku` → the one active Rillet product whose "DealHub SKU" field holds that value.
- SKU values reach the field through the integration, never typed in Rillet: an invoice with a SKU the field lacks adds
  it, then fails that invoice with `PRODUCT_NOT_MAPPED` until an admin picks it on a product and resyncs.
- Never guess: no product, several products, an inactive product or a deactivated value fail the invoice.
- The rillet component stays a Rillet client: it reports facts and never decides what is an error.

## Non-goals (this round)

- PRD "Not synced" charges, and charge-level mapping (PRD order: product id on the charge → by charge → by SKU). Both
  out by the maintainer's decision (2026-12-08); to ask DealHub.
- A setup flow importing DealHub's catalog: needs DealHub catalog API access we don't count on.
- Caching the SKU → product map (agreed design for later: persisted map refreshed with `updated.gt`, full reload on a
  miss). Build it when a catalog grows past a few hundred products.
- Creating the field (the API can't set "Visible on: Product"; the admin creates it), creating products (PRD open
  item 7, V2), a configurable DealHub-side field (`sku` is hardcoded, as Xero; NetSuite's config var not copied).
- Credit memos (TARGET Q23); the actions are shaped for reuse there.

## Anti-goals

- A junk or lookalike value silently mapping a line to the wrong product.
- The integration writing into a field that isn't the SKU field (it never creates the field: missing field → fail).

## Constraints

- Every Rillet call goes through a `rillet` component action (rule, 2026-12-07).
- Rillet (docs/apps/rillet.md, Products): products page (max 100, `cursor`), fields don't; a product's field choice is
  `fields: [{ field_id, field_value_id }]` and is copied onto every invoice line (a dimension, accepted);
  `POST /fields/{id}/values` adds a value, a duplicate name → 400 `DuplicatedFieldValue`; no filter by field.
- Rate limits 100 req/min sandbox, 600 production. Cost per invoice: 1 (fields) + ⌈products/100⌉, +1 fields +1 per new
  SKU when adding.
- The invoice URL is unauthenticated (TARGET Q14, open): anyone with it can post invoices. Auto-adding SKUs must limit
  what a forged event can do.

## Approaches

- **A.** One action "Resolve Products by Field Value" with an "add missing" switch: fewest steps, but a find that
  writes, and every rule change is a component release.
- **B.** Generic List Products / List Fields / Add Field Value, matching in integration code: most reusable, but the
  whole product list flows through step results, adding needs a loop, and a later cache can't live in the component.
- **C. (picked by the maintainer)** Two Rillet-only actions, search split from write; decisions in integration code
  steps (harness-tested).

## Design

### Component `rillet` (released first, as v22)

**Find Products by Field Values** (`findProductsByFieldValues`, read-only)
- Inputs: connection; Field Name (string, required, trimmed); Values (array of strings, or a JSON array string, as
  Create Invoice's body; 1–100 distinct non-empty strings, else `VALIDATION_ERROR` before any call).
- `GET /fields`: the field whose `name` equals Field Name exactly. None → `{ fieldFound: false, field: null, results:
  [] }`. Several → throw (as Find Customer does on several).
- `GET /products` (all statuses), every page (cursor, limit 100, page cap 50 like List Payments Updated Since). Skipped
  when none of the values exists in the field.
- Returns `{ fieldFound, field: { id, name }, results: [{ value, valueId, deactivated, products: [{ id, name, status
  }] }] }`, one result per distinct value in input order; `valueId: null` when the field lacks it. Products carrying a
  value are those with a `fields` entry `{ field_id: field.id, field_value_id: valueId }`. Exact, case-sensitive
  matching throughout.

**Add Field Values** (`addFieldValues`, write)
- Inputs: connection; Field Name; Values (same rules).
- `GET /fields`, same field rule, but a missing field throws (nothing to add to).
- `POST /fields/{id}/values { name }` for each value the field lacks (a deactivated value counts as present: never
  re-added). 400 `DuplicatedFieldValue` → re-read the field once: the exact value is there → present (a concurrent add
  won); it isn't → **clash** (Rillet's duplicate check is looser than our exact match, e.g. by case: untested). Other
  errors throw.
- Returns `{ field: { id, name }, added: [{ value, valueId }], present: [value], clashes: [{ value, detail }] }`
  (`detail` = Rillet's message, which names the value).
- No idempotency key (Rillet has none here); duplicates are handled by the rule above.

Both: no `debug` input; README rows; builder surface + probe per action (fact: an action missing from
`builder.json` ships silently without it); nock tests; a live read test for Find; one opt-in live write test for Add
(sandbox write, approval needed).

### Integration "Rillet", flow Invoice Posted (released after the component)

In the Else branch of "Invoice Exists", before the line loop:
1. **Get Line SKUs** (code): per line, `planId` → plan → `productId` → product → `sku`, with own-property lookups only
   (`Object.hasOwn`). A missing plan, product or SKU, or a SKU that fails the check (trimmed, 1–100 characters, no
   control characters) → `MAPPING_INCOMPLETE` naming the line. Distinct SKUs, plus each line's SKU and charge name.
2. **Find Products** (rillet, Find Products by Field Values) with the config var's field name and the SKUs.
3. Branch on the field: not found → `MAPPING_INCOMPLETE: Rillet has no field "<name>"`.
4. Branch "New SKUs": any result with `valueId: null` → **Add Field Values** (rillet) with those SKUs only.
5. **Resolve Products** (code): per line, the one product with status ACTIVE; otherwise `PRODUCT_NOT_MAPPED` with the
   line, charge and SKU in quotes, and the reason: newly added to the field ("choose it on a Rillet product, then
   resync"), no product, several products, product inactive, value deactivated, or clashes with an existing Rillet
   value (Rillet's message quoted; can't be fixed by mapping: the SKU must change in DealHub or the Rillet value be
   renamed). Every failing SKU is listed in one message, so the admin maps them all before one resync.

**No Rillet write before every line passed its checks:** the checks Validate Line does today run for all lines before
Find Products (in Get Line SKUs or a step before it), so an event that would fail validation adds nothing. No extra cap
on new SKUs per invoice: at most one per distinct line SKU (≤ 100). A forged event can still add values (Q14 is the
real fix), but a value alone never maps a line: an admin must pick it on a product.
6. Failure → a stop step returning `{ error }` (as "Return Line Error"). Success → `{ productByLine }` for Build Line.

`build-line.cjs` takes `product_id` from Resolve Products instead of "Rillet Product Id". Config var "Rillet Product Id"
is replaced by **"Rillet SKU Field"** (string, default `DealHub SKU`, description: the Rillet product custom field
holding the DealHub SKU; must exist, visible on Product). Existing invoices are unaffected (Find Invoice runs first).

### Docs and release

- docs/apps/rillet.md (anything new), component README rows and card, integration README build sheet, TARGET (Q10
  answered, config var table, change log), arc 0005 log, TODO.
- Component: commit both repos, maintainer pushes `DEV-51920` and publishes rillet v22 (builder), record.
- Integration: backup, replace-import, designer tests (a mapped SKU; an unknown SKU → value added + failure; a second run
  after mapping), publish; the instance update loses "Rillet Product Id" and gets "Rillet SKU Field". Each step with
  the maintainer's approval. Before the instance update, the sandbox products used by real DealHub SKUs must carry their
  value (maintainer, UI).

## To verify during build

- Is Rillet's duplicate-value check case-insensitive (or space/Unicode folding)? Sandbox probe: add a value differing
  only by case from an existing one, then delete the test values. Writes and deletes: maintainer's approval. The design
  handles either answer (clash outcome); the probe decides whether clashes are realistic and what the message says.

## Left to the builder

Step ids and file names; input types within Spectral's options; exact message wording within the rules above; test
layout; whether Get Line SKUs and Resolve Products share a file.
