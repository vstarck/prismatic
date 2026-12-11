# Rillet custom fields — integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integration "Rillet" gets a "Custom Fields" page (config var "Invoice Custom Fields") and writes the mapped DealHub invoice custom fields to the Rillet invoice's metadata in Invoice Posted.

**Architecture:** A pure code step, "Map Custom Fields", turns the config var's rows and the event's `invoice.customFields` into `{ metadata, warnings }`. Invoice Posted's two branches (created / already there) converge on "Build Invoice Response"; after it, when there is metadata and the invoice isn't held, rillet v27's "Update Invoice Metadata" runs with errors ignored, and "Note Custom Fields" logs what wasn't written and adds it to the response's `message`.

**Tech Stack:** `integrations/rillet/build-yaml.mjs` → `rillet.yml`; CommonJS code steps in `steps/`, node:test with `steps/_harness.mjs`; `prism` CLI (Node 26 via nvm, `--profile dealhub-dev`).

**Spec:** `docs/superpowers/specs/2026-12-11-rillet-custom-fields-design.md` (sections 4–5, Testing).

**Depends on:** the component plan (`2026-12-11-rillet-custom-fields-component.md`) published as rillet v27: data source `metadataMapping`, action `updateInvoiceMetadata`.

## Global Constraints

- Our commits: Conventional Commits, ending with the Claude Opus 5.5 Co-Authored-By trailer. Work on branch `feat/rillet-custom-fields`.
- `rillet.yml` is generated: `node integrations/rillet/build-yaml.mjs --write`; never edit by hand. `npm test` fails when it is stale.
- Replace-import, publish and anything on DEV need the maintainer's approval; back up (export + commit) before any replace.
- Stop step names never contain "account" (router).
- Value rule (spec §4): DealHub's `value` for every type; if empty and `selections` non-empty, selections joined `"; "`; trimmed; line breaks → single spaces; empty/absent → not sent; > 256 chars → not sent, warning. Characters otherwise unchanged.
- Warnings and logs name fields, never values.
- A custom field problem never fails or holds the invoice; the status stays SUCCESS.

## Review Focus

- A saved row whose DealHub field no longer exists, or a field DealHub didn't send on this invoice → warning naming the field and the names DealHub did send; others still written. (Task 1 test.)
- Two rows pointing to the same Rillet key → the first row with a value wins, a warning names the duplicate. (Task 1 test.)
- Config var empty, `""`, JSON text, or malformed JSON → no metadata, no crash (malformed: one warning). (Task 1 test.)
- Rillet refuses the write (400, unknown/archived key) or the step's result carries `error` → invoice response unchanged except `message`, run SUCCESS. (Task 2 test; designer run.)
- An invoice found again (re-sent event) gets the same write: same metadata, no second invoice. (Task 2 YAML test; designer run.)

---

### Task 1: Map Custom Fields

**Files:**
- Modify: `integrations/rillet/steps/get-invoice-payload.cjs` (add `"customFields"` to the picked invoice keys)
- Create: `integrations/rillet/steps/map-custom-fields.cjs`, `integrations/rillet/fixtures/invoice-posted-custom-fields.json` (a copy of `invoice-posted.json` with INV-000013's three `customFields`, values and labels verbatim)
- Modify: `integrations/rillet/steps/_harness.mjs` (`CONFIG_VARS['Invoice Custom Fields'] = []`)
- Test: `integrations/rillet/steps/custom-fields.test.mjs`; `invoice.test.mjs` ("keeps only the invoice fields" now includes `customFields`)

**Interfaces:**
- Consumes: `stepResults.getInvoicePayload.results.invoice.customFields`; `configVars['Invoice Custom Fields']` rows `{ "DealHub Custom Field", "Rillet Field" }` (array or JSON text).
- Produces: step "Map Custom Fields" → `{ hasMetadata: boolean, metadata: { [rilletKey]: string }, warnings: string[] }`.

- [ ] **Step 1: Write the failing tests** (fixture event; rows mapping all three fields to `metadata.cf1`, `metadata.multi`, `metadata.pick`):
  - `maps STRING, PICKLIST and MULTISELECT to DealHub's value, verbatim` → `{ "metadata.cf1": "wrtitten value", "metadata.pick": ">Weird Value',;><", "metadata.multi": "Value \"3\"; Value >2<; Value '4'" }`, `warnings: []`.
  - `matches the DealHub field by name, then by label, case-insensitively` (row `"CF1"` and row `"CUSTOM_FIELD_1"` both hit `custom_field_1`).
  - `uses the selections joined "; " when value is empty`.
  - `skips empty or absent values without a warning`; `skips rows with an empty Rillet Field`.
  - `line breaks become single spaces; a 257-character value is not sent and warned` (warning names the DealHub field, not the value).
  - `a mapped field DealHub didn't send → warning listing the names it sent`.
  - `two rows to the same Rillet key → first value wins, warning`.
  - `config var empty, "", JSON text, malformed JSON` → `hasMetadata: false` (malformed: one warning).
  - `no invoice.customFields at all → hasMetadata false, no warning when nothing is mapped`.
  - `getInvoicePayload keeps invoice.customFields`.
- [ ] **Step 2: Run** `node --test integrations/rillet/steps/custom-fields.test.mjs` → FAIL.
- [ ] **Step 3: Implement** `map-custom-fields.cjs` (`module.exports = async ({ logger, configVars }, stepResults) => ({ data: { hasMetadata, metadata, warnings } })`); log one info line with the Rillet keys written and each warning as `logger.warn`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(rillet): Map Custom Fields (DealHub invoice custom fields → Rillet metadata)`.

### Task 2: Page, flow and YAML

**Files:**
- Modify: `integrations/rillet/build-yaml.mjs`
  - `C.rillet.version` 27.
  - Config var "Invoice Custom Fields": `dataSource: { component: C.rillet, key: 'metadataMapping' }`, `dataType: 'jsonForm'`, `defaultValue: ''`, inputs (all `meta: HIDDEN`): `connection` = cv `Rillet Connection`, `rilletEntityType` `INVOICE`, `dealhubObject` `INVOICE`, `dealhubConnection` `Dealhub Billy Connection`, `keyColumn` `DealHub Custom Field`, `savedRowsConfigVar` `Invoice Custom Fields` (component review fix, v27); `orgOnly: false`.
  - Config page "Custom Fields" after "Subsidiaries", holding that var.
  - Invoice Posted: "Map Custom Fields" right after "Get Invoice Payload"; branch "Invoice Exists" Yes-branch becomes empty (drop "Build Existing Invoice Response" and "Return Existing Invoice"), so both paths reach "Build Invoice Response"; after "Held For Approval": `ifTrue('Has Custom Fields', 'mapCustomFields.results.hasMetadata', [step(C.rillet, 'updateInvoiceMetadata', 'Update Invoice Metadata', { connection, invoiceId: ref('buildInvoiceResponse.results.response.id'), metadata: ref('mapCustomFields.results.metadata') }, IGNORE_ERRORS)], [])`, then `code('Note Custom Fields', 'note-custom-fields.cjs')`, then "Return Invoice Response" from `noteCustomFields.results.response`.
- Create: `integrations/rillet/steps/note-custom-fields.cjs`
- Modify: `integrations/rillet/yaml.test.mjs` (pins), `integrations/rillet/README.md` (build sheet rows, page), `integrations/rillet/mocked-runs.mjs` (+ run 21) and its test, `integrations/rillet/TARGET.md` (custom fields row, question answered, change log)
- Test: `integrations/rillet/steps/custom-fields.test.mjs` (note step), `yaml.test.mjs`

**Interfaces:**
- Consumes: Task 1's `mapCustomFields.results`; `buildInvoiceResponse.results.response` (`{ id, tranId }`); `updateInvoiceMetadata.results` (`{ held, … }` or a result carrying `error` when ignored).
- Produces: "Note Custom Fields" → `{ response: { id, tranId, message? } }`. `message` only when something wasn't written: `"Custom fields not written: <reasons joined '; '>."`; reasons: the map's warnings, `Rillet refused them (<error message>)`, `they wait for approval in Rillet`.

- [ ] **Step 1: Write the failing tests:**
  - note step: `no metadata → response unchanged`; `written → unchanged`; `map warnings → message`; `update result with error → message names Rillet's error`; `held → message says approval`; `logger.warn` called with the same sentence.
  - YAML: config var shape and inputs as above; page order `Configuration, Subsidiaries, Custom Fields`; Invoice Posted step order (Map Custom Fields after Get Invoice Payload; Invoice Exists Yes-branch empty; Has Custom Fields → Update Invoice Metadata with `errorConfig.errorHandlerType: ignore`; Note Custom Fields before Return Invoice Response); every rillet step on v27; no stop name contains "account".
- [ ] **Step 2: Run** `npm test` → the new tests FAIL.
- [ ] **Step 3: Implement** `note-custom-fields.cjs` and the build-yaml changes; regenerate `rillet.yml`. Update tests that pinned the removed steps (branch Yes list, stop `Return Existing Invoice`, step-file table) and mocked run 2's check (now 200 from "Return Invoice Response").
- [ ] **Step 4: Run** `npm test` → PASS; `node tools/iview/iview.mjs check integrations/rillet/rillet.yml` → no new errors; `prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` → `valid: true`.
- [ ] **Step 5:** README build sheet (page, var, the new and removed steps), mocked run 21 (`--custom-fields`: Invoice Posted with the fixture's custom fields; check: Rillet invoice metadata holds the mapped values), TARGET (flows row "Custom fields", Q answered: invoice → metadata, change log 2026-12-11). Commit `feat(rillet): Custom Fields page and invoice metadata write (rillet v27)`.

### Task 3: Release and end to end

- [ ] **Step 1:** Final whole-branch review (Opus); fix findings; merge `feat/rillet-custom-fields` into main locally (maintainer says when).
- [ ] **Step 2 (approval):** back up the DEV draft (export, compare, commit), replace-import, re-export == `rillet.yml` (0 diffs), flow test URLs unchanged.
- [ ] **Step 3 (approval):** designer: the "Custom Fields" page shows both dropdowns (screenshot); map CF1 → the metadata field created in component Task 4; designer runs 2 (re-send) and 21; record results in arc 0010 and README.
- [ ] **Step 4 (approval):** publish v36; maintainer updates the instance; the instance's own wizard shows the DealHub dropdown (else typed fallback, noted), and a saved row whose DealHub field was renamed still lets the page save (shown marked "not in DealHub now"); record in config-and-connections §4.2.
- [ ] **Step 5:** End to end: a new DealHub invoice with CF1 (and the picklists, if mapped) filled before Post → Rillet invoice metadata shows the values; DealHub status SUCCESS. Tick arc 0010's exit criteria; log.
