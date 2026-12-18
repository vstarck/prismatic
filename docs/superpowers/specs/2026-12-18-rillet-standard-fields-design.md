# Rillet invoice standard fields: design (2026-12-18)

Arc 0010. Extends `2026-12-11-rillet-custom-fields-design.md` (invoice custom fields → Rillet invoice metadata,
amended 2026-12-14) and lifts its non-goal "DealHub standard fields".

## Intent

DealHub's own invoice fields (the PO number first) reach Rillet invoice metadata, picked by the admin on the Custom
Fields page. Rillet's invoice type for DealHub (`REVENUE_RECOGNITION_ONLY`) has no PO number or memo field, so
metadata is the only place for them (`integrations/rillet/field-mapping.md`). The PO number is confirmed in real
events: INV-000015 and INV-000016 carry `dataPayload.invoice.purchaseOrderNumber`, INV-000016 also `note` (2026-12-18).

The page shows the difference between the two kinds (maintainer, 2026-12-18): custom fields first, one fixed row each
as today ("custom fields are created to be used"); below them, a row adder for standard fields, empty until the admin
adds a row, with dropdowns on both sides.

## Goals

- Below the Invoice custom fields form, a second form: rows the admin adds, each a DealHub invoice standard field
  (dropdown) → a Rillet invoice metadata field (dropdown).
- Invoice Posted writes the mapped standard fields with the custom ones, in the same Update Invoice Metadata call.

## Non-goals

- The Account section (maintainer, 2026-12-18). If this format holds, an account version follows later, standard fields
  only.
- Line fields (Rillet invoice items have no metadata), credit memos (Rillet credit memos have no metadata).
- Date fields (timestamps would need formatting), nested fields (contacts), arrays, booleans.
- Rillet pick-list fields (dimensions).

## Anti-goals

- **A standard field problem never fails, holds or changes the invoice sync's answer** (as custom fields: warnings in
  the run's logs and the response's `message`).
- **The saved custom field mapping is never touched.** No change to "Invoice Custom Field Map"'s key or shape: a shape
  change on a saved jsonForm disables the wizard's Finish (2026-12-14, `docs/prismatic/low-code/config-and-connections.md` §4).
- No noise: a mapped standard field the invoice doesn't carry (no PO on this invoice) is normal, not a warning.

## Approaches

1. **One form, one config var:** the custom map gains an embedded list for added rows. Rejected: it changes the shape
   of a saved value, needs a reserved key that a custom field name could take, and an adder rendering problem would
   break the custom fields form too.
2. **Two forms, two config vars** (chosen, maintainer 2026-12-18). "Invoice Custom Field Map" stays as is; a new
   "Invoice Standard Field Map" below it holds a plain list. The same component data source serves both, with a mode
   input. Saved custom mapping untouched, no reserved key, failures isolated; the account version later is one more var.
3. Standard fields as fixed rows (all ~20, or a fixed short list). Rejected: clutter, or a list to maintain.

## Design

### 1. Page (Custom Fields, Invoice part)

```
Invoice
<p>DealHub invoice custom fields → the Rillet invoice. …</p>
  [Invoice Custom Field Map]      fixed rows, as today
<p>Other DealHub invoice fields (e.g. the PO number): add a row for each one to send.</p>
  [Invoice Standard Field Map]    DealHub Field ▾ | Rillet Field ▾   (+ add, delete per row)
```

Texts are the integration's (htmlElement, Campfire's format, rillet v30); wording is the builder's, short and in the
page's tone. Same before-Post rule as custom fields.

### 2. Component (`rillet`): Metadata Field Mapping, standard mode

- New input **Rows** (`custom` default | `standard`). `custom` behaves exactly as today (no output change).
- `standard`:
  - **DealHub column:** a dropdown of the object's standard fields, from the DealHub module (`dealhub/customFields.ts`,
    a new `listDealhubStandardFields`, same contract style: never throws, never reads the secret, `answered`).
    Source: the same `/prismatic/schema` call, `<Root>.properties`: properties of type `string` (enums included) or
    `number`; `customFields`, `customAttributes`, objects, arrays, booleans and integers (all dates on DEV's schema)
    left out, and so are fields holding personal data: an exclusion list, `generatedBy` today (a user's email in
    INV-000015/16), tested (builder check; our call). Option
    `{ title: <readable label>, const: <field name> }`, title from the camelCase name ("Purchase Order Number"),
    sorted by title. On DEV's INVOICE schema that's about 20 fields (`field-mapping.md` lists them).
  - **Rillet column:** the active metadata definitions of the record type, as today.
  - **Schema:** an array of `{ "DealHub Field", "Rillet Field" }`, both `oneOf` dropdowns, neither required (a
    required field can disable Finish silently). Saved values no longer listed stay as options marked
    "(not in DealHub now)" / "(not an active Rillet field now)" (the `gone` helper), so the page still saves.
  - **When a side can't be listed:** that column is typed (`type: string` with a description), and the problem shows as
    a Label above the form, as in custom mode.
  - **Layout:** a root array Control. Table or Accordion is decided in the playground first (task 1): the table if both
    dropdown columns read well, else an Accordion whose header is the DealHub field's title.
  - `data`: the saved list (from `savedRowsConfigVar`), else `[]`.
- Surface: one new input on an existing data source; the builder's surface check must show it before publishing.

### 3. Integration

- `build-yaml.mjs`: config var **"Invoice Standard Field Map"** (`metadataForm(…, rows: 'standard')`, key column
  title "DealHub Field"), on the Custom Fields page right after "Invoice Custom Field Map", with its text.
- **Map Custom Fields** (`steps/map-custom-fields.cjs`) also reads "Invoice Standard Field Map":
  - Rows: `[{ "DealHub Field", "Rillet Field" }]`, as array or JSON text; rows with a side empty are ignored.
  - Value: `invoice[<DealHub Field>]`, own property only, read from the **trigger body's** `dataPayload.invoice`: Get
    Invoice Payload keeps trimming the invoice to what later steps read (builder check). String as is; number
    as `String(n)`; anything else, absent, `null` or empty: skipped silently (info line at most).
  - Same rules as custom values: single line, trimmed, ≤ 256 characters (Rillet TEXT limit, `docs/apps/rillet.md`),
    longer → warning naming the field.
  - **Order:** custom rows first, then standard rows in saved order. A Rillet key already filled → warning
    "`<field>` not sent: `<key>` already takes `<other>`" (existing rule).
  - Output unchanged (`hasMetadata`, `metadata`, `warnings`); the log line names both kinds.
- **One write** (maintainer, 2026-12-18): custom and standard values go in the same Update Invoice Metadata call.
  Rillet's write is all or nothing, so a stale row (e.g. a deactivated Rillet field) costs the invoice all its
  metadata until fixed; accepted: the page marks the row "(not an active Rillet field now)" and every run logs
  Rillet's refusal. Rejected: a second write for standard fields (more steps, a second Rillet call per invoice).
- Note Custom Fields, Update Invoice Metadata, the response: unchanged.
- TARGET change log, `field-mapping.md` (PO and note: mappable), README build sheet.

### 4. Release and checks

Component release (rillet next version) → integration pinned, replace-import (backup first), designer checks, publish,
instance update, as the custom fields releases. Live check on DEV: map Purchase Order Number → a Rillet invoice
metadata field (the maintainer creates it, e.g. "PO Number"), post an invoice with a PO, read the metadata back; an
invoice without a PO writes nothing and warns nothing.

## Left to the builder

Page wording; the label function; table vs accordion (playground); test cases; the info line's wording; whether option
C (TODO, same step) lands in the same release.

## Amendment 2026-12-18 (playground)

- **Layout: Accordion** (maintainer, playground screenshots): one panel per row, headed by the DealHub field's title
  (`elementLabelProp: "DealHub Field"`), the two dropdowns side by side inside, as the Subsidiaries page. The table
  rendered fine too; the accordion was preferred for consistency and room.
- **Notes per row** (maintainer): an optional multi-line "Notes" field under the dropdowns (`options.multi: true`), the
  admin's own comment on the mapping. Stored with the row: `{ "DealHub Field", "Rillet Field", "Notes" }`. The sync
  never reads, sends or logs it. `options.multi` renders a multi-line box in Prismatic's playground (maintainer, 2026-12-18).
