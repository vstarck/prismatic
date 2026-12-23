# DRAFT: "Add Invoice Lines custom fields like NetSuite": why we can't

Status: **draft, not sent.** The maintainer reviews it with Lucio (tech lead) first. Only after that: record the
findings in `docs/apps/dealhub-billy.md` and `integrations/rillet/field-mapping.md`, and write the reply to DealHub.
Gathered 2026-12-21. Sources: `external/prismatic/integrations/netsuite/net-suite-export.yml` (DEV-51920, read with
iview), DealHub's live schema for tenant 1526 (`.tmp/schema-invoice-1221.json`, not committed), the captured invoice
events, Rillet's OpenAPI and `docs/apps/rillet.md`.

## What NetSuite does with its line mapping

1. **"Invoice Lines Custom Mapping" is a field mapper.** Left column: a dropdown of DealHub fields (standard line
   fields such as `quantity` and `listAmount`, plus `customFields.*` and paths into related objects). Right column,
   "NetSuite Field": free text, so the admin types any NetSuite line field id, custom columns (`custcol_*`) included.
   `quantity` and `rate` must be mapped (defaults `quantity → quantity`, `listAmount → rate`); the run fails otherwise.
2. **The line builder reads one flat key:** `finalItem[nsField] = billingItem[billingField]`. `customFields.X` and
   dotted paths (`charge.customFields.tags`) are looked up as literal keys and never find a value. In practice only
   top-level line fields reach NetSuite; a DealHub custom field picked there writes nothing (a behavior bug of
   theirs, candidate for the "Other ERPs" report).
3. **"Invoice Lines Look Up Fields"** turns a mapped value into a NetSuite record id (Look Up Field, Table Name, Query
   Field): how NetSuite segments and dimensions (department, class, location) get filled by name.
4. **Hardcoded NetSuite custom fields:** `custcol_dh_line_key` and `custcol_dh_order_id` (marked `// MOCK` in their
   code; the link to the sales order line) and `custbodyenduseraccount` (a body field, set on each line).

Reading: NetSuite uses the line mapping to place DealHub's **standard** values into the customer's NetSuite line
layout, and to look up dimensions. It doesn't carry DealHub-defined custom fields.

## Why we can't copy it for Rillet

- **DealHub lines have no custom fields.** The live schema gives `InvoiceItem` no `customFields`, only
  `customAttributes`, which appears in none of the 14 captured line shapes (what it carries: open question to DealHub).
- **Rillet lines take no metadata.** Metadata exists only on INVOICE, CUSTOMER, ACCOUNT, BILL, CONTRACT and
  JOURNAL_ENTRY. A revenue-recognition-only line takes product, description, quantity, total, tax, external
  references, revenue and `fields`; `fields` are dimensions (pick lists with fixed values, not free text).
- **No free-text target like a NetSuite custom column exists.** The closest is a Rillet dimension, which only accepts
  one of its options.

## The exception: charge custom fields

- DealHub's schema has custom fields on `Charge` (`defaultTag`, `tags` on DEV). They arrive in Invoice Posted under
  `dataPayload.plans[].charges[].customFields` (DH-UK0000000005: `defaultTag = "all"`, `tags = ["all"]`; INV-000013,
  15, 16: empty), reachable from a line through `line.chargeId`.
- They're catalog attributes: every line on the same charge gets the same value.
- Buildable, as a different feature: charge custom field → Rillet line dimension, limited to values matching the
  dimension's options. Mention it as an option in the reply (DealHub's developer may find the charge fields).

## Side note

Invoice header custom fields on tenant 1526 changed on 2026-12-21: now `product_lines`, `project_code`,
`sales_channel` (synced as invoice metadata on DH-US0000000002/3).
