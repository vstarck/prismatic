# Rillet: entity → subsidiary mapping (design, short)

Arc 0005. Approved by the maintainer 2026-12-02. PRD: Story 1 ("Mapping tables the admin fills. DealHub entity → Rillet
subsidiary"; "No default values"), Story 8 (subsidiary "from the subsidiary mapping of the invoice entity", always sent;
`SUBSIDIARY_NOT_MAPPED`: "Entity {name} has no Rillet subsidiary. Map it in the Prismatic wizard, then resync.").

## Facts
- The invoice event carries the entity: `dataPayload.entity` `{ entityId: "ENT-WNKGYB2", displayId: "ENT-1", name }`.
- `GET /subsidiaries` → `{ subsidiaries: [{ id, legal_name, trade_name, currency, type, … }] }`; `type` is
  `LEGAL_ENTITY` or `ELIMINATION` (consolidation, never invoiced).
- Rillet accepts the same external invoice number in two subsidiaries and converts another currency with its own rate
  (probes, 2026-12-02). DealHub numbers per entity, "no duplicates" (client developer).
- Wizard tables: `jsonForm` config var with a `code` → `runCodeJsonForm` data source (77 uses in DealHub's exports;
  QuickBooks calls its ERP at configuration time). Steps read the saved rows as an array.

## Design
- Config var "Entity Subsidiary Mapping" (`jsonForm`, connection input = Rillet Connection), on a new page
  "Subsidiaries" after "Configuration". Its code (`steps/subsidiary-form.cjs`) calls `GET /subsidiaries` and returns a
  table: rows `{ "DealHub Entity": typed text, "Rillet Subsidiary": oneOf LEGAL_ENTITY subsidiaries (title "name
  (currency)", const id) }`. Rillet unreachable (or no key yet) → the subsidiary column becomes free text, its description giving the reason.
- "Rillet Subsidiary Id" removed (no default).
- Invoice Posted: new step "Get Subsidiary" after Get Invoice Payload: the row whose DealHub Entity equals the entity's
  `entityId` or `displayId` (trimmed, ignoring case). None → throws `SUBSIDIARY_NOT_MAPPED: Entity {name} has no Rillet
  subsidiary. Map it in the Prismatic wizard, then resync.`; rows for that entity naming two subsidiaries → throws
  `MAPPING_INCOMPLETE`. Build Invoice sends that subsidiary.
- Guard: Build Existing Invoice Response fails when the invoice found by number is in another subsidiary
  (`INVOICE_CREATE_FAILED: invoice {n} already exists in Rillet under subsidiary X; this invoice's entity maps to Y.`). Find Invoice searches by the number (the router's `entityId`), so this catches another entity's invoice with the same number, or a mapping changed since the sync, instead of linking it.

## Left to the builder
Exact JSON Schema/uiSchema, test layout. Release: DEV instance remapped (`ENT-WNKGYB2` → US subsidiary); a designer
round-trip to see the form render.

## Review (2026-12-02)
Fresh review: no Critical. Its Important #1 assumed Find Invoice searches a unique DealHub id; it searches the number (the router's `entityId` is the invoice number, 2026-11-18), so the guard stands; its message now names both subsidiaries. Fixed: bad JSON → `MAPPING_INCOMPLETE`, subsidiary values trimmed, no `limit` on `/subsidiaries`, a 15 s timeout. Left for the designer round-trip: `meta.validationMode` (QuickBooks sets `NoValidation`, NetSuite's subsidiary map doesn't).
