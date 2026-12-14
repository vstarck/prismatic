# Rillet custom fields — page layout B (rillet v29) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Custom Fields page shows one fixed row per DealHub invoice custom field (name | Rillet dropdown or None), stored as `{ "<DealHub name>": "<metadata key>" }`, and Invoice Posted reads that shape as well as v36's rows.

**Architecture:** Only the data source's form changes in the component (`metadataMapping.ts`: object schema, label/control rows instead of the accordion); the DealHub module, the Rillet listing and the action stay. In the integration, `map-custom-fields.cjs`'s row reader gains the object shape; the rest of Invoice Posted is unchanged. The pin moves to rillet v29.

**Tech Stack:** TypeScript, spectral 10, vitest + nock, biome (component); CommonJS steps, node:test, `build-yaml.mjs` (integration); our `npm run builder`.

**Spec:** `docs/superpowers/specs/2026-12-11-rillet-custom-fields-design.md`, §2 "Amendment 2026-12-14" (this plan implements it; everything else in the spec stands).

**Repos:** component in `external/prismatic/components/rillet` (branch `DEV-51920`); everything else in ours, branch `feat/rillet-custom-fields-b`.

## Global Constraints

- DealHub repo commits: subject `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body, no trailers; never push. Don't commit or delete the untracked READMEs there.
- Component code: biome line width 100; `npx biome format .` reports no fixes before committing.
- Our commits: Conventional Commits with the Co-Authored-By trailer; `rillet.yml` only via `node integrations/rillet/build-yaml.mjs --write`.
- The data source never throws on a Rillet or DealHub problem; never shows the Billy secret.
- Stored shape (spec): `{ "<DealHub name>": "<Rillet metadata key>" }`; absent, `""` and `null` all mean "not synced".
- Push, publish, replace-import and instance changes: maintainer's approval each time; back up DEV before any replace.

## Review Focus

- The instance's saved v36 value is an array: Map Custom Fields keeps writing it (Task 2 test); the page opens with it converted (Task 1 test; designer check in Task 3).
- A DealHub name with `/` or `~` → scope `#/properties/a~1b`, `#/properties/x~0y` (Task 1 test).
- A saved DealHub name gone from DealHub → still a row, marked "(not in DealHub now)"; at sync, the existing "DealHub sent no …" warning (Task 1 test; Task 2 relies on the v36 test).
- None stored as absent, `""` or `null` → not mapped, no warning (Task 2 test).
- Two names to one Rillet key in the object → first in case-insensitive name order wins, the other warned, regardless of the object's key order (Task 2 test).

---

### Task 1: Data source form, layout B (rillet v29)

**Files:**
- Modify: `src/dataSources/metadataMapping.ts` (form only; `listMetadataFields`, `seen`, `shape`, `gone` stay)
- Modify: `src/inputs/metadataMapping.ts` (comments only: `keyColumn` = header text of the DealHub column; `savedRowsConfigVar` = saved mapping, object or v36 rows)
- Modify: `README.md` (data sources row; version note v29)
- Test: `src/tests/dataSources/metadataMapping.test.ts` (rewrite the form assertions; keep the listing, secret and diagnostics tests)
- Ours: `components/rillet/probes/dataSource.metadataMapping.json` (case name: "…; no DealHub rows without config vars")

**Interfaces:**
- Consumes: `billyFields`, `listDealhubCustomFields` (unchanged).
- Produces: data source `metadataMapping` returns `{ schema: { type: "object", properties: { [name]: <rillet column> } }, uiSchema: { type: "VerticalLayout", elements }, data: Record<string, string> }`. Inputs unchanged (the integration's YAML pins stay valid).
- Internal: `savedMapping(value: unknown, keyTitle: string): Record<string, string>` — an object (or its JSON text) → its string-valued entries; an array of v36 rows → `{ row[keyTitle]: row["Rillet Field"] }` for rows with both strings; anything else → `{}`. `pointer(name: string): string` → `~` → `~0`, then `/` → `~1`.

- [ ] **Step 1: Write the failing tests** (existing harness, nock both hosts; DealHub names `custom_field_1`, `pickfield_1`; Rillet ACTIVE INVOICE `metadata.po_reference` "PO Reference"):
  - `one row per DealHub field, the Rillet side a dropdown` — `schema.type` `"object"`; `Object.keys(schema.properties)` `["custom_field_1", "pickfield_1"]`; each property `{ type: "string", title: <name>, oneOf: [{ title: "PO Reference", const: "metadata.po_reference" }] }`; no `required`; `data` `{}`.
  - `the layout: intro Label, header row, then Label | Control per field` — `elements[0]` the intro Label (text contains "before Post"); `elements[1]` `{ type: "HorizontalLayout", elements: [{ type: "Label", text: "DealHub Custom Field" }, { type: "Label", text: "Rillet Field" }] }`; `elements[2]` `{ type: "HorizontalLayout", elements: [{ type: "Label", text: "custom_field_1" }, { type: "Control", scope: "#/properties/custom_field_1", label: false }] }`; no `Accordion`/`ListWithDetail` anywhere in `JSON.stringify(uiSchema)`.
  - `escapes / and ~ in scopes` — names `a/b`, `x~y` → scopes `#/properties/a~1b`, `#/properties/x~0y`; property keys stay `a/b`, `x~y`.
  - `a saved name gone from DealHub keeps its row, marked` — saved `{ custom_field_1: "metadata.po_reference", renamed_field: "metadata.po_reference" }` → property `renamed_field` present; its row Label text `renamed_field (not in DealHub now)`; `data` equals the saved object.
  - `v36 rows are converted` — saved `[{ "DealHub Custom Field": "custom_field_1", "Rillet Field": "metadata.po_reference" }, { "DealHub Custom Field": "pickfield_1" }]` → `data` `{ custom_field_1: "metadata.po_reference" }`; same as JSON text.
  - `a saved Rillet key gone from Rillet stays selectable, marked` (as the v28 test, on the object shape).
  - `DealHub can't be listed → saved rows only, a Label with the reason and what the page saw` — no configVars, saved `{ custom_field_1: "metadata.po_reference" }` → properties `["custom_field_1"]`; a Label after the intro whose text contains the module's problem and `config vars seen:`; with nothing saved, `properties` `{}`.
  - `Rillet can't be listed → typed keys, the reason in a Label` — properties have no `oneOf`; the reason text present once in the uiSchema.
  - Keep: `never shows the DealHub secret`, `reads the Billy connection from its own input first`, `Key Column renames the DealHub header` (header Label text), `CUSTOMER and ACCOUNT…`.
- [ ] **Step 2: Run** `npm test -- metadataMapping` → the new tests FAIL.
- [ ] **Step 3: Implement** in `metadataMapping.ts`: rows = DealHub names, then saved names not among them (marked), each sorted case-insensitively within its group; the Rillet column object built once and reused per property; the DealHub problem and the Rillet problem go into Labels (not descriptions); `accordionLayout` no longer imported here (subsidiaryMapping still uses it). Doc comment on `metadataMapping` states the stored shape and that v36 rows are read.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npx biome format .` → clean; ours: `npm run builder -- check rillet` → PASS, `npm run builder -- surface rillet --org dev` → no surface change.
- [ ] **Step 5: Commit** DealHub `… - Metadata Field Mapping: one row per DealHub field.`; ours (probe rename) `feat(rillet): Metadata Field Mapping layout B probe`. Hand over: maintainer pushes `DEV-51920` and runs `npm run builder -- publish rillet --org dev --confirm dev` (v29); commit `components/rillet/published/dev.json`.

### Task 2: Map Custom Fields reads the object; pin v29

**Files:**
- Modify: `integrations/rillet/steps/map-custom-fields.cjs` (`mappingRows` only)
- Modify: `integrations/rillet/build-yaml.mjs` (`C.rillet.version` 29), regenerate `rillet.yml`
- Modify: `integrations/rillet/yaml.test.mjs` (version 28 → 29 in the pins), `integrations/rillet/README.md` (page description, build sheet version), `integrations/rillet/TARGET.md` (change log 2026-12-14)
- Test: `integrations/rillet/steps/custom-fields.test.mjs`

**Interfaces:**
- Consumes: `configVars['Invoice Custom Fields']`: object `{ name: key }`, v36 rows array, or JSON text of either.
- Produces: unchanged — `{ hasMetadata, metadata, warnings }`.

- [ ] **Step 1: Write the failing tests:**
  - `mapCustomFields reads the page's object: STRING, PICKLIST, MULTISELECT` — config `{ custom_field_1: "metadata.cf1", pickfield_1: "metadata.pick", multifield_1: "metadata.multi" }` on the fixture → same `metadata` as the v36 test, `warnings: []`; also as JSON text.
  - `mapCustomFields: None stored as absent, "" or null maps nothing, silently` — `{ custom_field_1: "", pickfield_1: null }` → `hasMetadata: false`, `warnings: []`.
  - `mapCustomFields: two names to one Rillet key, the first by name wins whatever the key order` — `{ pickfield_1: "metadata.x", custom_field_1: "metadata.x" }` → `metadata` `{ "metadata.x": "wrtitten value" }`; one warning naming `pickfield_1` and `custom_field_1`.
  - `mapCustomFields: an object name DealHub didn't send is warned` (as the v36 test, object shape).
  - Keep every v36 test (rows array) green.
- [ ] **Step 2: Run** `node --test integrations/rillet/steps/custom-fields.test.mjs` → the new tests FAIL.
- [ ] **Step 3: Implement** in `mappingRows`: a non-array object → `Object.entries` as `{ dealhub, rillet }` (values via `String(v ?? "")`), sorted by `dealhub.toLowerCase()` with `localeCompare`; arrays as today; same trim/prefix/empty filter for both. Update the file's header comment (both shapes).
- [ ] **Step 4: Run** `npm test` → PASS (the stale-YAML check included); `node tools/iview/iview.mjs check integrations/rillet/rillet.yml` → no new findings; `npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` → valid.
- [ ] **Step 5: Commit** `feat(rillet): Custom Fields page layout B (rillet v29); Map Custom Fields reads both shapes`.

### Task 3: Release and checks

- [ ] **Step 1:** Whole-branch review; fix; merge `feat/rillet-custom-fields-b` into main (maintainer says when).
- [ ] **Step 2 (approval):** back up the DEV draft (export == `rillet.yml` at main before the merge, commit), replace-import, re-export == `rillet.yml` (0 diffs), flow test URLs unchanged.
- [ ] **Step 3 (approval):** designer, test configuration still holding v36's array: the page opens, `custom_field_1` shows PO Reference (converted), `multifield_1`/`pickfield_1` empty; set `pickfield_1` and None it again; save. Re-send designer run 21 → `metadata.po_reference` written. If the page breaks on the array, the maintainer clears the var and re-picks; note it in `config-and-connections.md`. Record what None stores (export the test configuration or read the var in a run log).
- [ ] **Step 4 (approval):** publish v37; maintainer updates the instance; its own wizard shows the rows; record in arc 0010 and README.
- [ ] **Step 5:** End to end (exit criterion 2): a new DealHub invoice with CF1 filled **before Post** → Rillet invoice metadata shows the value; DealHub SUCCESS. Tick arc 0010's criteria; log; TODO.
