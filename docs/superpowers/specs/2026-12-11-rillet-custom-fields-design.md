# Rillet: DealHub invoice custom fields → Rillet invoice metadata — design

Date: 2026-12-11 · Arc 0010 · Status: approved (maintainer, 2026-12-11)

## Why

Next item after credit memos (maintainer, daily 2026-12-10): "custom fields mapping, a new config wizard page, same
format as the entities/subsidiaries. Account and Invoice. Their dev will be adding some custom fields on the DH side."
The PRD asks for it with no default mapping: "Custom fields (metadata) … The key must exist in Rillet Settings", written
on the invoice "right after the create. A failure there does not fail the invoice; the message reports it." Campfire,
the integration DealHub tells us to copy, has a "Custom Fields" page (Customer, Invoice, Invoice Line): one row per
DealHub custom field, the ERP field picked from a dropdown, an empty ERP side meaning "not synced".

## Goals

- A wizard page "Custom Fields" where the admin maps each DealHub **invoice** custom field to a Rillet **invoice
  metadata** field, both picked from dropdowns, in the Subsidiaries page's format (accordion of rows).
- A posted DealHub invoice reaches Rillet with those metadata values set.
- The DealHub part (listing DealHub's custom fields) sits behind one small module with a stated contract, so it can be
  replaced (a signed endpoint, a `dealhub-billy` data source, typed names) without touching the rest.

## Non-goals

- **Account custom fields → Rillet customer metadata.** DealHub's UI on our tenant only offers invoice custom fields
  (`GET /customFieldDefinition/ACCOUNT` → none; maintainer). The pieces are built generic (object type and Rillet entity
  type are inputs), so the Account section later is a second config var plus a customer metadata write in Account Sync.
  Asked of DealHub: will accounts carry custom fields, and from where?
- Invoice **line** custom fields, and Rillet **custom fields** (pick-list dimensions; they live on customers, products and
  lines, never on the invoice header). Later, if finance wants to report on DealHub picklists.
- DealHub's standard fields (`purchaseOrderNumber`, `note`, …) and constants as sources (the PRD allows them; Campfire
  doesn't). Custom fields only.
- Updating metadata after posting: DealHub sends no event when a custom field changes on a posted invoice.

## Anti-goals

- A custom field never fails or holds an invoice. The invoice is created; problems are warnings in the run's logs.
  (Correction while planning, 2026-12-11: on success the router sends DealHub its own text, "<flow> run SUCCESSFULLY."
  — TARGET Q24 — so a sentence of ours can't reach DealHub's message. The response still carries it, for the run.)
- No secret on the page or in logs: the DealHub schema call uses the Billy connection's base URL and tenant id only.

## Facts this rests on (2026-12-11)

- DealHub custom fields: types `STRING`, `PICKLIST`, `MULTISELECT_PICKLIST`, at most 20 per object. On a record they come
  keyed by definition id: `{ "CF-BC0HHBT0": { type, name: "custom_field_1", label: "CF1", value: "test", selections: [] } }`
  (`GET /invoices/DH-UK0000000005`; `docs/apps/dealhub-billy.md` "Custom fields").
- DealHub's schema `GET <baseUrl>/prismatic/schema?object=INVOICE&tenantId=<id>`, unsigned, lists the tenant's invoice
  custom field **names**: `Invoice.properties.customFields.properties = { custom_field_1: { type: string } }`.
- Spike (DEV designer, 2026-12-11; `docs/prismatic/low-code/config-and-connections.md` §4.1): a page's data source gets
  every config var in `context.configVars`, the page-less scoped "Dealhub Billy Connection" included (`fields.baseUrl`,
  `tenantId`); the schema call from there answered 200 with `custom_field_1` and the dropdown showed it. A JSON Forms
  `Label` element shows text on the page.
- Rillet metadata (OpenAPI): definitions `GET /metadata-definitions` (`key` permanent, e.g. `metadata.po_reference`;
  `name`; `value_type` TEXT; `max_length`; `entity_types` incl. INVOICE, CUSTOMER; `status`); at most 50 active.
  `PATCH /invoices/{id}/metadata` `{ metadata: { <key>: <text> } }`: partial, atomic (one bad key fails all, 400), TEXT
  ≤ 256 chars, no line breaks; 202 when held for approval. Revenue-recognition-only invoice creates take no metadata, so
  the write is a separate call. The sandbox has no definitions yet.
- **The Invoice Posted event carries them** (INV-000013, DEV, 2026-12-11): `dataPayload.invoice.customFields`, keyed by
  definition id, same shape as the API minus `selections`/`options` on STRING and `value` on unset fields. STRING
  `"wrtitten value"`; PICKLIST `value: ">Weird Value',;><"`, `selections: [same]`; MULTISELECT
  `value: "Value \"3\"; Value >2<; Value '4'"`, `selections` in pick order; `options` are plain strings. Labels can hold
  quotes, `<>`, `;`, `°`, `%`, `Ñ` (`>Lab3l°"""0;'`, `Pickfield Ñ@' " % Pickfield`).
- Values must be set in DealHub before Post: Invoice Posted is the only invoice event (DH-UK0000000005 got CF1 after
  posting; it never reached Rillet).

## Approaches (chosen: A, maintainer 2026-12-11)

- **A. Rillet component page, dropdowns on both sides.** The rillet component's new data source lists Rillet's invoice
  metadata definitions and, through an isolated DealHub module, DealHub's invoice custom fields; rows pre-filled.
  Campfire's experience in our format, tested code in one place. Costs: the component calls one DealHub endpoint.
- B. Same page, DealHub side typed. Simplest; no pre-fill; typos sync nothing. Kept as A's fallback.
- C. Campfire's code data source copied into the integration. No component release, but untested code in the YAML and
  not the Subsidiaries format.

The component's rule "it knows only Rillet" is a guideline (maintainer: "implementation matters"); A keeps the DealHub
knowledge in one module with a contract instead.

## Design

### 1. DealHub module (the boundary)

`components/rillet/src/dealhub/customFields.ts` (DealHub repo), imported only by the data source:

```ts
// Contract. Input: the Billy connection's fields and DealHub's object. Output: names, or why there are none.
listDealhubCustomFields(billy: { baseUrl?: string; tenantId?: string }, object: "INVOICE" | "ACCOUNT")
  : Promise<{ names: string[]; problem: string }>
```

- Implementation today: the unsigned schema call above; names = keys of `<Root>.properties.customFields.properties`,
  sorted case-insensitively; 15 s timeout; any failure → `{ names: [], problem: "<why, no secret>" }`, never throws.
- Where the Billy fields come from: the data source reads `context.configVars[<DealHub Connection>]` (input "DealHub
  Connection", default `Dealhub Billy Connection`), accepting the object or its JSON text. Only `baseUrl` and `tenantId`
  are read.
- Replacing it (signed call, another endpoint, a DealHub component) changes this file and its tests only.

### 2. Rillet data source "Metadata Field Mapping"

New `components/rillet/src/dataSources/metadataMapping.ts`, generic over the record:

- Inputs: `connection` (Rillet), `rilletEntityType` (`INVOICE` | `CUSTOMER`), `dealhubObject` (`INVOICE` | `ACCOUNT`),
  `dealhubConnection` (config var name, above), `keyColumn` (default `DealHub Custom Field`).
- Rillet side: active definitions whose `entity_types` include the entity type → dropdown, title = `name`, stored value =
  `key` (permanent across renames). None or unreadable → typed key, with the reason in the column description.
- DealHub side: the module's names → dropdown; empty → typed name, with `problem` in the description.
- Rows: `[{ "DealHub Custom Field": <name>, "Rillet Field": <key> }]`; the Rillet side may be empty (= not synced).
  Pre-filled with one row per DealHub name. Panels headed by the DealHub field, as Subsidiaries' accordion.
- A `Label` at the top: one line on what the page does and the before-Post rule.
- Saved rows: kept as they are (same mechanism as Subsidiaries). A saved row whose DealHub field no longer exists stays
  and is reported at sync time, not removed.

### 3. Rillet action "Update Invoice Metadata"

New action: `PATCH /invoices/{id}/metadata` with `{ metadata }`. Inputs: connection, invoice id, metadata (object or JSON
text). Returns Rillet's answer; 202 → `{ held: true }`. Errors as the component's other actions (typed, with Rillet's
reason). Sends `X-Rillet-API-Version: 4` as every call does.

### 4. Integration "Rillet"

- Config var **"Invoice Custom Fields"** (jsonForm, data source rillet `metadataMapping`, INVOICE/INVOICE), on a new page
  **"Custom Fields"** after Subsidiaries. Optional: empty = nothing written.
- Invoice Posted, after "Create Invoice" and on the "Invoice Exists" path (the PATCH is idempotent, so a re-sent event
  writes them too). *Builder's call (2026-12-11):* DealHub refuses to resync an invoice whose sync succeeded ("Invoice
  sync to ERP has already succeeded", 2026-12-02), and custom field problems keep the status SUCCESS, so values missed at
  Post are fixed by hand in Rillet; the message says which. The Exists-path write only covers DealHub's own re-sends.
  - Code step **"Map Custom Fields"**: rows × `invoice.customFields` → `{ metadata, warnings }`.
    - Match the row's DealHub field by `name` (then `label`), case-insensitively.
    - Value: DealHub's own `value`, for every type: it is the text DealHub shows (a multi-select's choices joined
      `"; "` in the order picked; options are plain strings, no ids). If `value` is empty but `selections` isn't, the
      selections joined `"; "`. Trimmed; line breaks → spaces. Empty or absent → not sent (no clearing). Over 256
      chars → not sent, warning. Quotes, `<>`, `;`, `°`, `Ñ` pass through unchanged (Rillet takes any single-line text).
    - Warnings name fields, never values. A mapped field DealHub didn't send → warning listing the names it sent.
  - If `metadata` has keys and there is an invoice id: **"Update Invoice Metadata"** with errors ignored
    (`IGNORE_ERRORS`), so a 400 (unknown/archived key) never fails the run.
  - The run logs a warning when something wasn't written ("Custom fields not written: <reason>."); the response's
    `message` carries the same sentence for whoever reads the run. DealHub shows the router's success text (Q24). The
    status stays SUCCESS. Held for approval (invoice or metadata): no write; logged.
- TARGET: Q-row answered (custom fields: invoice → metadata), flows table, change log. README build sheet.

### 5. Errors and messages

| Case | Run | Logged sentence (DealHub shows the router's success text) |
|---|---|---|
| No rows mapped | no write | unchanged |
| Value empty / field not on the invoice | skipped, info log | unchanged |
| Value too long | skipped, warning | "Custom fields not written: <DealHub field> is longer than 256 characters." |
| Rillet 400 (unknown or archived key) | write skipped, warning with Rillet's reason | "Custom fields not written: Rillet refused them (<reason>)." |
| Rillet 202 | held | "Custom fields are waiting for approval in Rillet." |

## Testing

- Component (vitest, mocked HTTP): the DealHub module (shapes, failures → `problem`, no secret in output), the data
  source (dropdowns/typed fallbacks, pre-fill, entity filter, inactive definitions), the action (200, 202, 400).
- Integration (node:test): Map Custom Fields over the three types, empties, long values, missing fields, name/label
  matching; response messages; YAML pins.
- Sandbox (writes approved per action): create one invoice metadata definition (maintainer, Rillet Settings), PATCH it on
  a revenue-recognition-only invoice; a mocked designer run.
- Fixture from INV-000013's values (below), unusual characters included.
- DEV end to end: a new DealHub invoice with CF1 filled **before Post** → Rillet invoice shows the value.
- At release, on the instance's own wizard (not only the designer): the DealHub dropdown appears. If it doesn't, the
  page falls back to typed names (nothing breaks).

## Left to the builder

Step names, file names, where exactly the write sits in the flow, test fixtures, README/card wording, the Label text.
