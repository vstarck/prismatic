# Rillet account custom fields, component part (rillet v33) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the rillet component what the account side needs: an Update Customer Metadata action, and a plain
message on the mapping page when DealHub answers with no custom field.

**Architecture:** A new action, the customer twin of Update Invoice Metadata (`PATCH /customers/{id}/metadata`). The
DealHub module's result gains an `answered` flag, so the page tells "DealHub has none" apart from "couldn't ask
DealHub". The integration part (page section, flows) is a separate plan.

**Tech Stack:** TypeScript, `@prismatic-io/spectral` (actions, testing harness), vitest + nock, biome (line width 100).
Work in `external/prismatic/components/rillet` (DealHub repo, branch `DEV-51920`), with Node 22 (`nvm use`).

**Spec:** `docs/superpowers/specs/2026-12-15-rillet-account-custom-fields-design.md` (§1 component minor, §2).

## Global Constraints

- DealHub repo commits: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, with no
  body and no trailers. Never push: the maintainer pushes and publishes.
- Never commit or delete the untracked `README.md` and `components/README.md` in the DealHub repo.
- Rillet's customer metadata PATCH: partial, atomic (one bad key → 400, nothing written), `null` or empty clears one
  key, archived keys may only be cleared, only `200` (never held for approval).
- No Rillet response body text in error messages (its `detail` can echo customer data), as the client already does.
- Values never logged.
- `npm run builder -- check rillet` must PASS. `surface` must show exactly `+updateCustomerMetadata`.

## Review Focus

1. Metadata given as JSON text, not an object → parsed like the invoice action (`toJsonObject`). Pinned in Task 1.
2. `{}` or a non-text value (number, object) → refused before any request. Pinned in Task 1.
3. A schema whose `Account` root exists but has no `customFields.properties` (what billing returns with no field
   defined, 2026-12-14) → `answered: true`, the plain message, no "config vars seen". Pinned in Task 2.
4. A schema with no `Account` root at all, an HTTP error or a network error → `answered: false`, so the diagnostic
   stays. Pinned in Task 2.
5. The page's outage rule: with `answered: true` and no names, saved rows still show. DealHub "has none" might be a
   deleted field or a bad answer, and v32 keeps saved rows whenever no name is listed. Pinned in Task 2.

---

### Task 1: Update Customer Metadata action

**Files:**
- Create: `src/actions/customer/updateCustomerMetadata.ts`
- Create: `src/inputs/customer/updateCustomerMetadata.ts` (a `metadata` input with the invoice input's shape; the
  example uses a customer key, e.g. `metadata.segment`)
- Modify: `src/endpoints/customer.ts`: add `METADATA: (id: string) => \`/customers/${encodeURIComponent(id)}/metadata\``
- Modify: `src/actions/customer/index.ts`: register `updateCustomerMetadata`
- Modify: `src/actions/customer/examplePayloads.ts`: add `UPDATE_CUSTOMER_METADATA = { metadata: { "metadata.segment": "Enterprise" } }`
- Modify: `README.md`: the Update Customer Metadata row (⬜ → ✅, the same wording style as Update Invoice Metadata,
  "never held for approval (200 only)")
- Test: `src/tests/actions/customer/updateCustomerMetadata.test.ts`

**Interfaces:**
- Produces action key `updateCustomerMetadata`. Inputs `connection`, `customerId` (reuse
  `inputs/customer/customerId`), `metadata`. Returns `{ data: <Rillet's body> }`, i.e. `{ metadata: { <key>: <text> } }`.
  The integration plan reads `results.metadata`.

- [ ] **Step 1: Write the failing tests** (copy `updateInvoiceMetadata.test.ts`'s setup; `ID` is a UUID)
  - `"patches the customer's metadata and returns Rillet's answer"`: nock `PATCH /customers/${ID}/metadata` with body
    `{ metadata: METADATA }` → 200 `{ metadata: METADATA }`; expect `data` toEqual `{ metadata: METADATA }`.
  - `"accepts the metadata as JSON text"`: the same, with `JSON.stringify(METADATA)`.
  - `"allows null to clear one key"`: `{ "metadata.segment": null }` is sent as is.
  - `"throws VALIDATION_ERROR on 400, without Rillet's detail"`: 400 with a `detail` containing a marker string →
    rejects with `reason` `VALIDATION_ERROR`, and the message doesn't contain the marker (copy the invoice test's
    assertions).
  - `"refuses empty metadata and non-text values before any request"`: `{}` and `{ k: 5 }` both reject, and
    `nock.pendingMocks()` stays empty (no request made).
  - `"refuses a bad customer id before any request"`: `"not-a-uuid"` rejects (as `getCustomer`'s id test).

- [ ] **Step 2: Run, and confirm they fail because the action doesn't exist**
  Run: `npx vitest run src/tests/actions/customer/updateCustomerMetadata.test.ts`
  Expected: FAIL (`updateCustomerMetadata` not found in the component).

- [ ] **Step 3: Implement `updateCustomerMetadata` in `src/actions/customer/updateCustomerMetadata.ts`**
  - Follow Update Invoice Metadata: `assertId(customerId, "Customer ID")`, then `toJsonObject(metadata, "Metadata")`,
    then the same two `invalidInput` checks, then `client.patch(customerEndpoints.METADATA(customerId), { metadata })`.
    Return `{ data: response.data }`; there is no 202 branch.
  - Display label `"Update Customer Metadata"`. Description: `"Sets metadata values on a customer (a partial update:
    other keys are unchanged; null clears one key). Every key must be a customer metadata key in Rillet, or nothing is
    written."`

- [ ] **Step 4: Run the file, then the whole suite and biome**
  Run: `npx vitest run src/tests/actions/customer/updateCustomerMetadata.test.ts && npm test && npx biome check src/actions/customer src/inputs/customer src/endpoints/customer.ts src/tests/actions/customer`
  Expected: all pass; biome clean on these paths. Biome's import-order errors in four other files predate this work:
  leave them.

- [ ] **Step 5: Commit** (DealHub repo)
  `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Update Customer Metadata action.`

### Task 2: "DealHub has none" vs "couldn't ask DealHub"

**Files:**
- Modify: `src/dealhub/customFields.ts` (`listDealhubCustomFields`, `customFieldProperties`, the file's contract comment)
- Modify: `src/dataSources/metadataMapping.ts` (the `problems` list)
- Modify: `README.md` (the Metadata Field Mapping row: the diagnostic shows only when DealHub couldn't be asked)
- Test: `src/tests/dealhub/customFields.test.ts`, `src/tests/dataSources/metadataMapping.test.ts`

**Interfaces:**
- `listDealhubCustomFields(billy, object): Promise<{ names: string[]; problem: string; answered: boolean }>`.
  `answered` is true when DealHub's schema came back with the record's root (`Invoice`/`Account`, any case) as an
  object, whether or not it has custom fields. The root without `properties.customFields.properties` means no field:
  `names: []`, `answered: true`, problem `"(DealHub has no custom field on this record yet.)"`.

- [ ] **Step 1: Write the failing tests**
  - In `customFields.test.ts`:
    - update the first test's `toEqual` to include `answered: true`;
    - `"a root without customFields properties means no field yet"`: body
      `{ Account: { properties: { customFields: { type: "object", additionalProperties: {} } } } }` for ACCOUNT →
      `{ names: [], problem: "(DealHub has no custom field on this record yet.)", answered: true }`;
    - `"says so when DealHub has no custom field on the record"`: add `expect(result.answered).toBe(true)`;
    - in `"turns HTTP errors, network errors and bad bodies into a problem"` and `"makes no call without…"`: assert
      `answered` is false for every case (HTTP 500, network error, not JSON, `{ Other: {} }`, no base URL).
  - In `metadataMapping.test.ts`:
    - `"DealHub answered with no field → a plain Label, no diagnostics, saved rows kept"`: a nock schema with
      `customFields` but no `properties`, plus a saved `{ custom_field_1: "metadata.po_ref" }` → `labels(form)` toEqual
      `["(DealHub has no custom field on this record yet.)"]` (no `config vars seen`), and `rows(form)` toEqual
      `[["custom_field_1", "#/properties/custom_field_1"]]`;
    - the existing `"DealHub can't be listed → …what the page saw"` test stays as is: it must still match
      `/config vars seen/`.

- [ ] **Step 2: Run both files and confirm the new assertions fail**
  Run: `npx vitest run src/tests/dealhub/customFields.test.ts src/tests/dataSources/metadataMapping.test.ts`
  Expected: FAIL on `answered` (undefined) and on the label (the old "schema has no custom fields" text plus
  diagnostics).

- [ ] **Step 3: Implement**
  - `customFields.ts`:
    - let `customFieldProperties` tell "no root" (→ `answered: false`, keep `"(DealHub's schema has no custom fields
      on this record.)"`) apart from "root without properties" (→ `answered: true`, the "no custom field yet" text);
    - every early return sets `answered: false`, and a successful read sets `answered: true`;
    - update the contract comment at the top.
  - `metadataMapping.ts`: the DealHub problem gets `seen(...)` appended only when `!dealhub.answered`. Leave the
    names/rows logic alone: no names still keeps every saved row.

- [ ] **Step 4: Run the files, the whole suite and biome**
  Run: `npx vitest run src/tests/dealhub/customFields.test.ts src/tests/dataSources/metadataMapping.test.ts && npm test && npx biome check src/dealhub src/dataSources/metadataMapping.ts src/tests/dealhub src/tests/dataSources`
  Expected: all pass, biome clean on these paths.

- [ ] **Step 5: Commit** (DealHub repo)
  `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - Metadata Field Mapping says plainly when DealHub has no custom field.`

### Task 3: Release checks

- [ ] **Step 1:** From `/home/valentin/code/dacodes/prismatic`: `npm run builder -- check rillet` → `PASS`.
- [ ] **Step 2:** `npm run builder -- surface rillet --org dev` → exactly one change, `+ action updateCustomerMetadata`.
- [ ] **Step 3:** Hand over to the maintainer to push and publish v33. After publishing: `npm run builder -- status
  rillet --org dev` shows `live v33`, then commit `components/rillet/published/dev.json` in our repo
  (`chore(rillet-component): record v33 published to DEV (...)`). Log it in the arc 0010 log.
