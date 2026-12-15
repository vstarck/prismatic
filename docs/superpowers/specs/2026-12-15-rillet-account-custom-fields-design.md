# Rillet account custom fields: design (2026-12-15)

Arc 0010. Extends `2026-12-11-rillet-custom-fields-design.md` (the invoice side, amended 2026-12-14). That design
listed "Account custom fields → Rillet customer metadata" as a non-goal "until DealHub's accounts carry them"; this
document lifts it.

## Intent

A DealHub account's custom fields reach the matching **Rillet customer's metadata**, mapped by the admin on the
Custom Fields page, the same way invoice custom fields reach Rillet invoice metadata.

**Assumption (maintainer, 2026-12-15): build it the way DealHub's NetSuite and Campfire integrations expect.**
- Billing lists account custom fields in `GET /prismatic/schema?object=ACCOUNT`, under `Account.properties.customFields.properties`.
- The account event carries their values in `account.customFields`, in the invoice shape: an object keyed by
  definition id, each `{ type, name, label, value, selections, … }`.

Unverified on DEV: tenant 1526 lists no account custom field. DealHub's one account field, "Account Custom1", is a CPQ
field mapped from Salesforce. We asked their developer whether billing carries it, and adjust when they reply.

**DealHub is the source of truth for accounts** (DealHub's developer, asked by the maintainer, 2026-12-15). A value
cleared in DealHub is cleared in Rillet, "with caution" (§4).

## Goals

- An "Account" section on the Custom Fields page: one row per DealHub account custom field, each with a dropdown of
  Rillet **customer** metadata fields, or left empty.
- Every flow that creates or matches a Rillet customer from a DealHub account writes the mapped values: Account Sync,
  Create Account Rillet, and Invoice Posted through Account Sync.
- A value DealHub shows cleared is cleared in Rillet. Nothing else is ever cleared.

## Non-goals

- CPQ or Salesforce as a source: we read only what billing sends.
- Rillet customer custom fields (pick-list dimensions, `/fields`); this design uses metadata only.
- Account standard fields as sources.
- Rillet → DealHub: Rillet Account Sync stays as it is.

## Anti-goals

- **A custom field problem never fails, holds or changes the account sync's answer to DealHub.** The customer is
  created or updated as today, and problems are warnings in the run's logs.
- **Never wipe Rillet data on missing input.** An event without `customFields`, a mapped field missing from the event,
  a DealHub outage while the page loads, or a row the admin unmapped: none of these clear anything.

## Approaches

1. **Mirror the invoice side** (chosen; one sensible way). Add a second config var for the same component data source
   with ACCOUNT/CUSTOMER inputs, a new component action Update Customer Metadata, and a "Map Account Custom Fields"
   code step shared by both account flows. It reuses everything built and tested for invoices.
2. Write metadata in the create/update customer calls. Rejected: Rillet's create and update customer bodies take no
   metadata (checked in the OpenAPI spec: the `Customer` schema has no `metadata` property), so it would be a separate
   call anyway.
3. Rillet customer custom fields instead of metadata. Rejected: these are pick lists, which DealHub's free-text
   fields don't fit, and they're out of scope.

## Design

### 1. Page

- The Custom Fields page gets a second part after Invoice:
  - an `htmlElement` with `<h3>Account</h3><p>DealHub account custom fields → the Rillet customer. Leave Rillet Field
    empty to skip a field. A value cleared in DealHub is cleared in Rillet.</p>`;
  - config var **"Account Custom Field Map"**.
- The config var uses the rillet component's Metadata Field Mapping data source, as the invoice one does, with
  `rilletEntityType: CUSTOMER`, `dealhubObject: ACCOUNT` and `savedRowsConfigVar: "Account Custom Field Map"`. No page
  code changes.
- Stored value: `{ "<DealHub name>": "<Rillet customer metadata key>" }`.
- Today the section will say DealHub has no account custom field and, until a CUSTOMER metadata definition exists,
  that Rillet has none.
- **Component minor in the same release:** when DealHub answers but lists no field, including a schema with no
  `customFields.properties` (what billing returns when none is defined, seen 2026-12-14), the page shows only "DealHub
  has no custom field on this record yet." The "config vars seen" diagnostic stays for a connection that's missing or
  broken.

### 2. Component: Update Customer Metadata (rillet v33)

- `PATCH /customers/{customer_id}/metadata` with body `{ metadata: { <key>: <text | null> } }`.
- Inputs: connection, customer id, metadata (an object), following Update Invoice Metadata's inputs.
- Returns Rillet's `{ metadata }`.
- Rillet's API: partial, atomic (one bad key → 400, nothing written), `null` clears a key, archived keys may only be
  cleared, never held for approval (only `200`).
- Errors use the component's usual typed errors. The flow ignores them (`onError: ignore`) and reports them as warnings.

### 3. Mapping step: "Map Account Custom Fields"

A code step in Account Sync and in Create Account Rillet, built from one source in `steps/`. Inputs: the config var,
the account's `customFields` from the flow's input step, and whether this run may clear (§4).

Output: `{ hasMetadata, metadata, cleared, warnings }`, where `metadata` holds both values to set and keys to clear
(`null`).

### 4. The rules, including clearing with caution

For each saved row (DealHub name → Rillet key), in DealHub name order:

| Event | Result |
|---|---|
| `customFields` absent or not an object | Nothing is written for any row, plus one info log: "the account event carried no custom fields". |
| The field isn't in `customFields` | Nothing for that key; info log (the stale-mapping rule of option C, 2026-12-15). |
| The field is present with a value (`value`, else `selections` joined `"; "`) | Set it: single line, at most 256 characters, else a warning and nothing for that key (the invoice rules). |
| The field is present with no value (no `value` and no `selections`, or empty or whitespace) | **Clear:** `<key>: null`, logged by key name, but only from an account event (below). From a carried copy: nothing, no log. |
| Two DealHub fields → one Rillet key | The first with a value wins and the other is warned (as invoices). Clear only if every field mapped to that key is present and empty. |

- **Only account events clear** (maintainer, 2026-12-15, option B). An account event is Create Account Rillet, or Account
  Sync triggered by DealHub's own account event. Invoice Posted and Credit Memo Sync send a copy of the account as it was
  when the document was made (`calledFromInvoicePosted: true`, which both already send). That copy may be older than a
  later edit, so it may set values but never clear them. Why not more: no event order is checked (the last run wins), so
  a stale account event could still clear. Comparing DealHub's `updatedOn` would need per-account storage in Prismatic,
  which was rejected as too costly for the risk.
- Only mapped keys are ever sent. Unmapping a row never clears Rillet.
- Values never appear in logs, only field and key names.

### 5. Flows

- **Account Sync:** after the create/update/match branch, when a customer id exists and `hasMetadata`, run Update
  Customer Metadata (errors ignored). A "Note Account Custom Fields" step logs warnings. It runs on the found or
  no-change path too: DealHub is the source of truth, and the account's fields may have changed without any customer
  field changing.
- **Create Account Rillet:** the same after create or found.
- **Inputs:**
  - both flows' Get Account Input take `customFields` from `dataPayload.account` first (the fuller copy, the order our
    flows already use), else from `data.account`, whichever carries `customFields`;
  - Invoice Posted's `accountSyncRequest.dataPayload.account` and Credit Memo Sync's request (`credit-memo-payload.cjs`)
    gain `customFields`. If an event lacks them, §4 touches nothing.
- The answer to DealHub (`buildAccountResponse`) is unchanged.

### 6. Tests and release

- **Step tests** (`steps/*.test.mjs`): every row of §4's table, duplicates, the 256 limit, multi-select, no
  `customFields`, unmapped rows.
- **YAML tests:** the page, the config var's inputs, the wiring in both flows, `onError: ignore`, and the
  Invoice Posted payload.
- **Component vitest:** the new action (nock) and the empty-tenant message.
- **Release:** rillet v33 published by the maintainer; integration v39 through the usual approved backup, import and
  publish routine.
- **Live check:** blocked until DealHub has an account custom field in billing. Until then, run a designer test with
  a crafted account event carrying `customFields` (approved Rillet sandbox write), after creating one CUSTOMER
  metadata definition in Rillet Settings (maintainer).

## Left to the builder

- Step and file names beyond those above, and whether §4's rules share code with `map-custom-fields.cjs`: shared code
  in a step file must still build into standalone code steps.
- Where exactly the metadata write sits in each flow's branches, as long as it runs whenever a customer id is known and
  never changes the flow's answer.
