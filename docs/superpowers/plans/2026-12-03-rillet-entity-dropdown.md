# Subsidiaries form with DealHub entities (demo): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the Subsidiaries page's "DealHub Entity" column is a dropdown of the tenant's DealHub entities when the hidden
"DealHub API Key" is set; otherwise typed, as today.

**Architecture:** v17's `code` data source comes back (`steps/subsidiary-form.cjs` + its test, from `53b92f8`), extended
with a DealHub entity list read with `contextValue` = the new config var. The rillet component is untouched.

**Tech Stack:** CommonJS code step + node:test (stubbed `fetch`, as v17's test); `build-yaml.mjs` → `rillet.yml`.

**Spec:** `docs/superpowers/specs/2026-12-03-rillet-entity-dropdown-design.md`

## Global Constraints
- Demo/dev only; "Rillet should only know about Rillet": no change in `external/prismatic`.
- Host constant `https://service-eu3-billy.dealhub.io`, path `/entities`, header `X-API-Key`, 15 s timeout.
- Saved shape unchanged: rows `{ "DealHub Entity": <entityId>, "Rillet Subsidiary": <id> }`; Get Subsidiary unchanged.
- Never in a message, description or log: the key, a response body, `companyContact`. Only `entityId`, `displayId`, `name`.
- Style as the existing steps (headers ≤ 3 lines, helpers below the export, lines ≤ 120). Node from `.nvmrc`
  (`. ~/.nvm/nvm.sh; nvm use`). Branch `feat/rillet-entity-dropdown`. Import/publish: the maintainer's calls.

## Review Focus
- The key arrives with spaces or as an empty string → treated as no key (no call): test in Task 1.
- `/entities` answers 401 (wrong host or key) → typed field, description names HTTP 401, not the key: test in Task 1.
- An entity without `entityId` is skipped; one without `name` shows its display id: test in Task 1.
- DealHub failing must not break the Rillet column (and the reverse): test in Task 1.
- `contextValue` from a string config var is unverified: designer check in Task 3.

---

### Task 1: Form code with DealHub entities

**Files:** restore `integrations/rillet/steps/subsidiary-form.cjs` and `subsidiary-form.test.mjs` from `53b92f8`
(`git show 53b92f8:<path> > <path>`), then extend both.

**Interfaces:** `module.exports = async (context, { connection, contextValue }) => ({ schema, uiSchema, data: [] })`
(v17's return, no `result` wrapper: `runCodeJsonForm`). `contextValue` = the API key (string, may be empty).

- [ ] **Step 1: Restore** both files; run `node --test integrations/rillet/steps/subsidiary-form.test.mjs` → v17's 4
  tests pass. Make `stubFetch` route by URL (Rillet host vs DealHub host).
- [ ] **Step 2: Failing tests:**
  - key `'k1'`, entities `[{ entityId: 'ENT-A', displayId: 'DHUS', name: 'DH US', companyContact: { email:
    'x@example.com' } }, { entityId: 'ENT-B', displayId: 'DHUK', name: null }, { displayId: 'NOID' }]` → one call to
    `https://service-eu3-billy.dealhub.io/entities` with `X-API-Key: k1`; `properties['DealHub Entity']` deep-equals
    `{ type: 'string', title: 'DealHub Entity', oneOf: [{ title: 'DH US (DHUS)', const: 'ENT-A' }, { title: 'DHUK',
    const: 'ENT-B' }] }`; the Rillet column unchanged; the schema's JSON never contains `x@example.com`.
  - `contextValue` `''`, `'  '` or missing → no DealHub call; DealHub column typed with `title: 'DealHub Entity'` and the
    description `'The DealHub entity id (ENT-…) or display id (ENT-1).'` (v17's text) unchanged.
  - DealHub 401 → typed, description ends `Couldn't list DealHub entities (HTTP 401).`; network error → `(network
    error).`; `[]` → `DealHub has no entity to pick from.`; the key never appears in the schema JSON.
  - DealHub fails, Rillet works → Rillet column is a dropdown; Rillet fails, DealHub works → DealHub column is a dropdown.
- [ ] **Step 3:** run → the new tests fail.
- [ ] **Step 4: Implement:** a `listEntities(apiKey)` helper shaped like v17's `listLegalEntities` (`{ entities,
  problem }`, `AbortSignal.timeout(15_000)`), a `DEALHUB_HOST` constant next to `HOSTS` with a one-line "demo/dev: the
  DEV tenant's host" comment; both lists fetched with `Promise.all`. Header: 3 lines (what the form is; DealHub entities
  only with the demo key; typed otherwise).
- [ ] **Step 5:** run the file, then `npm test` (fails only on yaml/stale: wired in Task 2). Commit
  `feat(rillet): Subsidiaries form lists DealHub entities with the demo API key`.

### Task 2: YAML, docs

**Files:** `build-yaml.mjs`, `yaml.test.mjs`, regenerated `rillet.yml`, `README.md`, `TARGET.md`, arc 0005, TODO.

- [ ] **Step 1: Failing yaml tests** (replace the "Entity Subsidiary Mapping: a jsonForm from the rillet data source"
  test): `dataSource` = `{ component: code (public, v11), key: 'runCodeJsonForm' }`; inputs `code` (= the step file),
  `connection` (cv Rillet Connection), `contextValue` (cv `DealHub API Key`), all with v17's hidden `meta`. New var
  `DealHub API Key`: `{ dataType: 'string', defaultValue: '', orgOnly: true, meta: { visibleToCustomerDeployer: false,
  visibleToOrgDeployer: true } }`, description mentions demo/dev; on the Configuration page after "External Reference
  Type". No config var references `subsidiaryMapping`. Add the form to the "code steps verbatim" check if it counts
  data sources (else a separate assertion).
- [ ] **Step 2:** `npm test` → those fail.
- [ ] **Step 3: Implement:** v17's `jsonForm(key, file, connectionVar, contextVar)` (drop `rilletForm`), the new var
  in `requiredConfigVars` and page 1. Rillet steps still pin v20 (the component stays as is).
- [ ] **Step 4:** `node integrations/rillet/build-yaml.mjs --write`; `npm test`; `iview check` (0 errors);
  `npx prism integrations validate-yaml integrations/rillet/rillet.yml --profile dealhub-dev` (valid).
- [ ] **Step 5: Docs:** README config var table (new row; Entity Subsidiary Mapping row: code data source, entities
  dropdown with the key); TARGET change log; arc 0005 log; TODO: v21 checks. Commit
  `feat(rillet): DealHub API Key config var feeds the Subsidiaries form (demo)`.

### Task 3: Review, release, check (⏸ = maintainer)
- [ ] Fresh review of the branch; fix; merge `main` (fast-forward).
- [ ] ⏸ Backup (DEV draft == v20 source `35d0bd1`), replace-import (re-export == rillet.yml, 6 test URLs unchanged),
  ⏸ publish v21.
- [ ] Designer/instance check (maintainer): Subsidiaries page with the key empty (typed, as before) and set (dropdown of
  3 entities; the saved `ENT-WNKGYB2` row still selected). If `contextValue` doesn't carry the string, stop: rule it in
  the ledger and ask.
- [ ] Log, TODO.
