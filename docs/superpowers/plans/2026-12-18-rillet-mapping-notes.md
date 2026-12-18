# Subsidiaries notes + standard field follow-ups (rillet v35, integration v41) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each Subsidiaries row gets an optional multi-line Notes box; the standard fields form shares the same accordion helper; the invoice metadata warnings say "Invoice fields" and a typed `generatedBy` is never sent.

**Architecture:** Component: `accordionLayout` gains an optional trailing Notes control; Subsidiary Mapping always uses it; Metadata Field Mapping's standard form switches to it (same output). Integration: pin v35; Map/Note Custom Fields' wording; Map Custom Fields refuses personal-data standard fields.

**Tech Stack:** TypeScript, spectral 10, vitest + nock, biome (component); CommonJS steps, node:test, `build-yaml.mjs` (integration).

**Spec:** `docs/superpowers/specs/2026-12-18-rillet-mapping-notes-design.md`; follow-ups from the final review of `docs/superpowers/plans/2026-12-18-rillet-standard-fields.md` (its ledger's deferred minors 1 and 5, maintainer 2026-12-18).

**Repos:** component in `external/prismatic/components/rillet` (branch `DEV-51920`); ours on `feat/rillet-mapping-notes` from `main`. **Execution:** native.

## Global Constraints

- DealHub repo commits: `DEV-51920: Rillet integration (Prismatic) - ERP integration V2 - <change>.`, no body/trailers; never push; secrets scan (`node tools/secrets/secrets.mjs --repo external/prismatic/components/rillet`) before each commit; leave the untracked READMEs.
- Component: biome width 100, `npx biome format .` clean; every run under `nvm use` (component: Node 22; ours: Node 26).
- Notes: `{ type: "string", title: "Notes" }`, never required; its Control `{ type: "Control", scope: "#/properties/Notes", options: { multi: true } }`, last in the panel on its own line.
- Subsidiaries panel header unchanged (Header Column input, today "Rillet Subsidiary").
- The sync never reads Notes. Personal-data standard fields (`generatedBy`) are never sent, even typed.
- Publish, import, instance changes: maintainer's approval each time; back up DEV before replace.

## Review Focus

- An instance's saved Subsidiaries table (rows without Notes) still opens and saves: no `required` on Notes (Task 1 test asserts `required` unchanged: key + subsidiary only).
- An integration passing a Key Column or Extra Column titled "Notes" → refused as a duplicate title (Task 1 test).
- A Subsidiaries row carrying Notes resolves exactly like one without in Get Subsidiary, Check Payment and Sync Payment (Task 2 test).
- A typed `generatedBy` standard row with an invoice carrying an email → nothing sent, a warning naming the field only (Task 2 test).
- The standard form's layout is byte-for-byte v34's after moving to the helper (Task 1: the existing "root Control lays out the rows" test stays green unchanged).

---

### Task 1: Accordion helper with Notes; Subsidiaries uses it (rillet v35)

**Files:**
- Modify: `src/dataSources/accordionLayout.ts`, `src/dataSources/subsidiaryMapping.ts`, `src/dataSources/metadataMapping.ts`
- Test: `src/tests/dataSources/subsidiaryMapping.test.ts`

**Interfaces:**
- Produces: `accordionLayout(header: string, titles: string[], options?: { notes?: string }): Record<string, unknown>`; Subsidiary Mapping items gain `Notes`.

- [ ] **Step 1: Write the failing tests** (subsidiaryMapping.test.ts):
  - `"each row has an optional multi-line Notes box at the bottom"`: `schema.items.properties.Notes` equals `{ type: "string", title: "Notes" }`; `schema.items.required` equals `["DealHub Entity", "Rillet Subsidiary"]`; the detail layout's last element equals `{ type: "Control", scope: "#/properties/Notes", options: { multi: true } }`; the header (`elementLabelProp`) unchanged.
  - `"a column titled Notes is refused like any duplicate"`: Extra Columns `[{ title: "Notes" }]` → throws the "Column titles must be unique" error; Key Column `"Notes"` → same.
  - Update the existing layout assertions (lines 73–120) so they expect the trailing Notes control.
- [ ] **Step 2: Run** `npm test -- subsidiaryMapping` → the new/updated tests FAIL.
- [ ] **Step 3: Implement**: `accordionLayout`'s optional `notes`; Subsidiary Mapping adds `"Notes"` to the uniqueness check's titles and to the item properties, passes `{ notes: "Notes" }`; Metadata Field Mapping's standard form replaces its inline Accordion with `accordionLayout(keyTitle, [keyTitle, RILLET_COLUMN], { notes: NOTES })` — its existing layout test must pass unchanged (if the helper's two-per-line output differs from v34's single HorizontalLayout, keep v34's shape: ruling).
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npx biome format .` → clean; ours: `npm run builder -- check rillet` → PASS; `npm run builder -- surface rillet --org dev` → no changes.
- [ ] **Step 5: Commit** DealHub `… - Subsidiary Mapping: optional notes per row.`. Hand over: maintainer pushes and publishes v35; commit `components/rillet/published/dev.json`.

### Task 2: Integration: pin v35; invoice field wording; no personal data

**Files:**
- Modify: `integrations/rillet/build-yaml.mjs` (pin 35), `rillet.yml` (regenerated), `steps/map-custom-fields.cjs`, `steps/note-custom-fields.cjs`, `yaml.test.mjs` (35), `steps/custom-fields.test.mjs` (sentence), `steps/standard-fields.test.mjs`, a subsidiary test file (`steps/payment-sync.test.mjs` or the one holding Get Subsidiary's tests)
- Docs: `TARGET.md` change log, `README.md` (Entity Subsidiary Mapping row: Notes)

- [ ] **Step 1: Write the failing tests:**
  - standard-fields.test.mjs `"personal data is never sent, even typed"`: row `{ 'DealHub Field': 'generatedBy', 'Rillet Field': 'metadata.by' }`, invoice `generatedBy: 'someone@example.com'` → metadata `{}`, warnings `['generatedBy not sent: personal data']`, no logged line contains `example.com`.
  - standard-fields.test.mjs `"warnings say Invoice fields"`: a recorded logger's warn line starts `Invoice fields: `.
  - custom-fields.test.mjs: every `'Custom fields not written: …'` expectation becomes `'Invoice fields not written: …'`; the warn prefix `Custom fields: ` → `Invoice fields: ` wherever asserted.
  - Subsidiaries readers `"a row's Notes changes nothing"`: Get Subsidiary, Check Payment and Sync Payment with the CONFIG_VARS table plus `Notes: 'ENT-1 keeps the old invoices'` on each row → same results as without.
  - yaml.test.mjs: rillet version 34 → 35 everywhere it's pinned.
- [ ] **Step 2: Run** `node --test integrations/rillet/steps/*.test.mjs integrations/rillet/yaml.test.mjs` → the new/updated tests FAIL (the Notes readers test may pass already: regression guard, ledger it).
- [ ] **Step 3: Implement**: `PERSONAL_FIELDS = new Set(["generatedBy"])` in map-custom-fields.cjs (comment: mirrors the component's list), checked before reading a standard value, warning `<field> not sent: personal data`; warn prefix `Invoice fields: `; note-custom-fields.cjs sentence `Invoice fields not written: …`; pin 35, regenerate.
- [ ] **Step 4: Run** `npm test` → PASS; iview check → no new findings; `validate-yaml` after v35 is published → valid.
- [ ] **Step 5: Commit** `feat(rillet): Subsidiaries notes (rillet v35); invoice field warnings; no personal data in metadata`.

### Task 3: Review and release

- [ ] **Step 1:** Fresh whole-branch review (both repos); fix Critical/Important; merge (approved).
- [ ] **Step 2 (approval):** backup, replace-import (0 diffs, URLs unchanged), designer: Subsidiaries panels show Notes, a saved table without Notes opens and saves; publish v41; maintainer updates the instance and writes the ENT-1/DHUS note.
