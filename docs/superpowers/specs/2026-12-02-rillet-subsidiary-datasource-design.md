# Rillet component: Subsidiary Mapping data source (design and plan, short)

Approved by the maintainer 2026-12-02: move the wizard form of "Entity Subsidiary Mapping" (integration v17, a `code`
data source pasted into the YAML) into the rillet component.

## Why
Prismatic data sources can live in a custom component (Spectral `dataSource`, `dataSourceType: "jsonForm"`). There it
uses the component's Rillet client (host, key checks, retries, typed errors), is unit-tested with the actions, is
reusable by any integration on Rillet, and no code or key handling is pasted into the integration. Precedent in DealHub's
exports: "NetSuite old" uses its private component's data source (`dataSource: { component: { isPublic: false, key,
version }, key }`, inputs `connection`, `contextValue`).

## Design
- Component: data source `subsidiaryMapping` ("Subsidiary Mapping"), input `connection`. `GET /subsidiaries` through
  `createRilletClient`; `LEGAL_ENTITY` only; returns `{ result: { schema, uiSchema, data: [] } }` with the same table as
  v17 (rows `"DealHub Entity"` text, `"Rillet Subsidiary"` `oneOf { title: "name (currency)", const: id }`), plus
  `title: "DealHub Entity"` (v17 showed "Deal Hub Entity"). A failure (connection invalid, Rillet error) → the
  subsidiary column becomes free text, its description gives the reason (never the key).
- Builder: `surface.dataSources: ["subsidiaryMapping"]`, probe `probes/dataSource.subsidiaryMapping.json`.
- Integration: the config var's `dataSource` → `{ component: rillet (v20), key: subsidiaryMapping }`, inputs
  `connection` (+ `contextValue`, as the precedent); `steps/subsidiary-form.cjs` and its test removed. Same saved
  shape: the instance's mapping keeps working. All rillet steps pin v20.

## Tasks
1. Component, test-first (nock): rows and dropdown, LEGAL_ENTITY filter, failure fallbacks, no key in text. Builder
   surface + probe. Commit (DealHub repo). Push (maintainer), publish v20 (approval).
2. Integration: YAML + tests, remove the code file, README/TARGET. Release (backup, import, publish), wizard check.
