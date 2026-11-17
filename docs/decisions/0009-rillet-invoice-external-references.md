# 0009. Rillet invoices and lines carry `CUSTOMER_CUSTOM`, customers carry `dealhub`

- Status: accepted
- Date: 2026-11-17
- Arc: 0005-rillet-integration
- Amends: the "one org-wide `dealhub` type for accounts, invoices and lines" decision (maintainer, 2026-11-16/17;
  spec `docs/superpowers/specs/2026-11-17-rillet-mvp-design.md` §3, §5.2)

## Context
- DealHub ids live in Rillet as external references (type + id). The plan was one org-wide type, slug `dealhub`, for
  every entity. Rillet external reference types are org-wide, created by hand, and can't be edited or deleted.
- DealHub records its invoices in Rillet as "issued by another system": `scope: REVENUE_RECOGNITION_ONLY` (PRD Story 8).
- Rillet answers (sandbox, live `POST /invoices`, 2026-11-17; not in the OpenAPI spec or the guides):
  1. With only `dealhub` references: **400 `ExternalReferenceRequired`**: "For contracts or invoices with scope
     REVENUE_RECOGNITION_ONLY, at least one external reference for an accepted integration is required for the
     contract, the invoices and the invoice items. […] one of these types: TABS, SPHERE, TRABA, SEQUENCE, MAXIO,
     HYPERLINE, SOLVIMON, NEXTCLERK, ORB, CIN7, HOTGLUE, CUSTOMER_HISTORICAL, CUSTOMER_CUSTOM".
  2. With `CUSTOMER_CUSTOM` **and** `dealhub` on the invoice and the line: **400
     `MultipleExternalReferencesOfRestrictedTypeNotAllowed`**: "You provided multiple references of a restricted
     type, this is not allowed."
  3. With `CUSTOMER_CUSTOM` only: **200**, invoice `05863824-…` created. Rillet stores the type as `Customer_Custom`;
     `GET /invoices?external_reference_type=` matches `CUSTOMER_CUSTOM` and `Customer_Custom` alike.
- `CUSTOMER_CUSTOM` is Rillet's generic slot for in-house integrations (the rest of the list are named vendors).
  The Nov 9 prototype and an older sandbox invoice already used it.

## Decision
- **Invoices and invoice lines:** exactly one external reference, type **`CUSTOMER_CUSTOM`** (a fixed constant in the
  flow, not a config var), id = the DealHub invoice id / line id.
- **Customers:** keep **`dealhub`** (config var `External Reference Type`, default `dealhub`). The restriction applies to
  revenue-recognition-only invoices and contracts, not to customers (Create Customer with `dealhub` works, 2026-11-17).
- Find Invoice by External Reference searches with `CUSTOMER_CUSTOM`.

## Alternatives considered
- **`dealhub` everywhere (the original plan).** Rejected by Rillet (answer 1).
- **Both `CUSTOMER_CUSTOM` and `dealhub` on invoices and lines** (chosen first by the maintainer). Rejected by Rillet (answer 2).
- **`CUSTOMER_CUSTOM` on customers too.** One type throughout, but it gives up the dedicated, self-describing `dealhub`
  type where Rillet allows it, and widens the clash risk below to customers.
- **Another scope** (`FULL` or `AR_ONLY`) to avoid the rule. `FULL` makes Rillet the issuer (it numbers and sends
  invoices), which the PRD excludes; `AR_ONLY` is undocumented (`docs/apps/rillet.md`).

## Consequences
- Two reference types to know: `dealhub` for customers, `CUSTOMER_CUSTOM` for invoices and lines. Anyone searching Rillet
  by hand must use the right one.
- **Clash risk:** `CUSTOMER_CUSTOM` is shared. If another in-house integration in the same Rillet org also writes
  `CUSTOMER_CUSTOM` references, an id collision would make Find Invoice return the wrong invoice or "several". DealHub
  invoice ids are DealHub-generated, so a collision is unlikely; if it happens, prefix the ids (e.g. `dealhub:<id>`).
  That is a data migration once invoices exist, so decide before production.
- `CUSTOMER_CUSTOM` needs no setup in the customer's Rillet org; only `dealhub` must be created there.
- Sandbox now holds test invoice `05863824-47d1-388f-842d-335fe99eab80` (`TEST-INV-1794928602697`).
