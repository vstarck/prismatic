# builder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `tools/builder`: the single channel from a custom component's source to a Prismatic org (`check`, `surface`, `status`, `publish`), with technical, security and data-visibility checks.

**Architecture:** A Node ESM CLI in our repo, read-only towards the component's repo. It builds two staged bundles in `.tmp/builder/<key>/` (the full definition, and the shipped one filtered to the surface list) with the component's own tsdown, then runs every check against the shipped bundle. Probes run the bundled `perform` functions in a child process on the component's Node, with nock and canary values. `publish` shells out to a pinned `prism`.

**Tech Stack:** Node (repo `.nvmrc` 26; tests also pass on 20), ESM `.mjs`, `node:test`, `nock` (new devDependency), `tools/core/secrets.mjs`, `tools/secrets/secrets.mjs` (`scanText`), `tools/core/check.mjs` (`isSafeKey`), `tools/core/render.mjs` (`stripControl`).

**Spec:** `tools/builder/DESIGN.md` (read it first). Decision: ADR 0008. Arc: 0006.

## Global Constraints

- Tool conventions (`tools/README.md`) 1–8: non-interactive, `--help`, `--json`, exit `0` ok / `1` checks failed / `2` usage or internal error, deterministic output, never print secret or personal values (findings carry file/line/rule/item only), fixtures sanitized.
- The one exception to convention 5: `publish` writes to Prismatic, only with `--confirm <org>` equal to `--org <org>`.
- **Consumer-agnostic:** no component, company or org names in `tools/builder/**/*.{mjs,cjs,json}` (code, tests, fixtures, defaults). Test fixtures use the invented component key `acme`.
- Never write inside the component's source folder. All output goes to `.tmp/builder/<key>/` (git-ignored) and, on publish only, `components/<key>/published/<org>.json`.
- `prism` is `npx -y @prismatic-io/prism@10.6.0` (the version whose publish path is documented in `docs/prismatic/low-code/connectors.md`). Never pass `--include-source`.
- Component scripts and probes run on the Node named in the component's `.nvmrc`, resolved with nvm.
- Probes never touch the network: `nock.disableNetConnect()` in every probe run.
- Tests run with `npm test` (`tools/run-tests.mjs` finds `tools/**/*.test.mjs`, skipping `fixtures/`).

## Review Focus

1. A surface list naming an action that doesn't exist, listing one twice, or listing nothing: must fail `check` with a named finding, never ship silently. (Task 5: `technical: unknown, duplicate and empty surface keys`.)
2. A probe whose action calls an endpoint the fixture didn't mock: must fail fast as `probe-unmatched-http`, never hang or hit the network. (Task 7: `probe: unmocked request fails, no network`.)
3. A canary that leaks in encoded form (JSON-escaped, base64, URL-encoded, e.g. a Basic auth header echoed): must still be caught. (Task 7: `containsCanary: encoded variants`.)
4. nvm missing, or the `.nvmrc` version not installed: exit `2` with an actionable message, not a stack trace. (Task 2: `resolveComponentNode: missing version`.)
5. `prism` failing mid-publish (not logged in, network): no `published/<org>.json` written, exit `2`, prism's stderr shown with secrets masked. (Task 9: `publish: prism failure writes no record`.)

---

## Shared types (JSDoc, in `tools/builder/lib/types.mjs`, no runtime code)

```js
/** @typedef {{ profile: string }} OrgConfig */
/** @typedef {{ actions: string[], dataSources: string[], triggers: string[] }} SurfaceList */
/** @typedef {{ key: string, dir: string, source: string, orgs: Record<string, OrgConfig>,
 *   surface: SurfaceList, hooks: string[] }} BuilderConfig   // dir, source and hooks are absolute paths */
/** @typedef {{ stage: 'source'|'build'|'technical'|'security'|'visibility'|'publish', rule: string,
 *   message: string, item?: string, file?: string, line?: number }} Finding   // message never holds a value */
/** @typedef {{ inputs: Record<string, { type: string, required: boolean }> }} ItemSurface */
/** @typedef {{ actions: Record<string, ItemSurface>, dataSources: Record<string, ItemSurface>,
 *   triggers: Record<string, ItemSurface>, connections: Record<string, ItemSurface> }} Surface */
/** @typedef {{ added: string[], removed: string[], changed: string[], breaking: string[] }} SurfaceDiff */
/** A loaded definition without functions: key, public, display, connections[], actions{}, dataSources{}, triggers{},
 *  each item { key, display, examplePayload?, inputs: [{ key, label, type, required, comments, default }] }.
 *  @typedef {object} DefinitionSnapshot */
/** Injectable process runner, same contract as child_process.spawnSync's return.
 *  @typedef {{ spawn: (cmd: string, args: string[], opts: object) => { status: number|null, stdout: string,
 *   stderr: string, error?: Error } }} Deps */
```

Item ids in findings and diffs: `action:<key>`, `dataSource:<key>`, `trigger:<key>`, `connection:<key>`, inputs as `action:<key>.input:<inputKey>`.

---

### Task 1: CLI skeleton, config loader, agnosticism guard

**Files:**
- Create: `tools/builder/builder.mjs`, `tools/builder/lib/types.mjs`, `tools/builder/lib/errors.mjs`, `tools/builder/lib/config.mjs`
- Create: `tools/builder/test/config.test.mjs`, `tools/builder/test/cli.test.mjs`, `tools/builder/test/agnostic.test.mjs`
- Create: `tools/builder/fixtures/repo/components/acme/builder.json`, `tools/builder/fixtures/component-acme/package.json`
- Modify: `package.json` (script `"builder": "node tools/builder/builder.mjs"`)

**Interfaces:**
- Produces: `class BuilderError extends Error { constructor(message: string, code = 2) }` (`errors.mjs`)
- Produces: `loadConfig(repoRoot: string, key: string): BuilderConfig` (`config.mjs`). Reads `<repoRoot>/components/<key>/builder.json`:
  `{ "source": "<path relative to repoRoot>", "orgs": { "<name>": { "profile": "<prism profile>" } }, "surface": { "actions": [], "dataSources": [], "triggers": [] }, "hooks": ["hooks/<file>.mjs"] }`.
- Produces: `run(argv: string[], deps?: Partial<Deps> & { repoRoot?: string }): Promise<{ text: string, code: 0|1|2, stream?: 'stderr' }>` (`builder.mjs`), main-guard like `tools/secrets/secrets.mjs`.

- [ ] **Step 1: Write the failing tests**
  - `config: loads and resolves paths`: fixture `acme` → `key === 'acme'`, `source` absolute and ending in `fixtures/component-acme`, `surface.dataSources` defaults to `[]` when absent, `hooks` resolved under `components/acme/`.
  - `config: rejects bad input` (each throws `BuilderError` with `code === 2`): key `../x` (fails `isSafeKey`); missing `builder.json`; `source` not containing a `package.json`; a hook path resolving outside `components/<key>/`; an org name failing `isSafeKey`.
  - `cli: --help exits 0 and lists check, surface, status, publish`; `cli: unknown command exits 2 on stderr`; `cli: missing <key> exits 2`.
  - `agnostic: builder files name no consumer`: for every `components/*/builder.json` in the **real** repo root, its folder name must not appear (case-insensitive) in any `tools/builder/**/*.{mjs,cjs,json}`. Passes vacuously until a consumer exists.
- [ ] **Step 2: Run** `node --test tools/builder/test/` → FAIL (modules missing).
- [ ] **Step 3: Implement** `errors.mjs`, `types.mjs`, `config.mjs`, and `builder.mjs` with arg parsing (`<command> <key> [--org N] [--confirm N] [--allow-breaking] [--json]`); commands other than `--help` return `{ code: 2, text: 'not implemented' }` for now.
- [ ] **Step 4: Run** `npm test` → all pass.
- [ ] **Step 5: Commit** `feat(builder): CLI skeleton and component config`.

### Task 2: Run component scripts on the component's Node (Source stage)

**Files:**
- Create: `tools/builder/lib/exec.mjs`, `tools/builder/lib/stages/source.mjs`, `tools/builder/test/exec.test.mjs`

**Interfaces:**
- Consumes: `BuilderConfig`, `BuilderError`.
- Produces: `resolveComponentNode(dir: string, deps: Deps): string` (absolute path of `node`). Reads `<dir>/.nvmrc`; runs `bash -c 'source "$NVM_DIR/nvm.sh" && nvm which "$1"' _ <version>` (`NVM_DIR` defaults to `~/.nvm`).
- Produces: `runScript(dir: string, script: string, nodePath: string, deps: Deps): { ok: boolean, status: number|null, logFile: string }`: runs `<dirname(nodePath)>/npm run <script>` with `cwd: dir` and `PATH` prefixed by `dirname(nodePath)`; writes stdout+stderr to `.tmp/builder/<key>/logs/<script>.log` (never echoed).
- Produces: `sourceStage(config: BuilderConfig, nodePath: string, deps: Deps): Finding[]`: runs `lint`, `typecheck`, `test` in that order. Rules: `missing-script` (not in the component's `package.json`), `script-failed` (message names the script, exit status and log file).

- [ ] **Step 1: Failing tests** (fake `deps.spawn` recording calls):
  - `resolveComponentNode: reads .nvmrc and asks nvm` → spawn called with `bash`, args contain the `.nvmrc` version; returns the trimmed stdout.
  - `resolveComponentNode: missing version` → nvm exits 1 → `BuilderError` code 2, message contains `nvm install 22` for `.nvmrc` `22`. Missing `.nvmrc` → code 2, message names the file.
  - `runScript: uses the component's npm and PATH` → spawn cmd ends with `/npm`, `opts.cwd === dir`, `opts.env.PATH` starts with the node bin dir.
  - `sourceStage: order and findings` → scripts run `lint, typecheck, test`; a failing `typecheck` yields one `script-failed` finding with `item: 'typecheck'`; a package without `lint` yields `missing-script`.
- [ ] **Step 2: Run** `node --test tools/builder/test/exec.test.mjs` → FAIL.
- [ ] **Step 3: Implement** `exec.mjs` and `stages/source.mjs`.
- [ ] **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `feat(builder): run component scripts on its pinned Node`.

### Task 3: Staged builds (full and shipped) and the definition loader

**Files:**
- Create: `tools/builder/lib/stages/build.mjs`, `tools/builder/lib/definition.mjs`, `tools/builder/lib/describe-child.cjs`
- Create: `tools/builder/test/build.test.mjs`, `tools/builder/fixtures/bundle-acme/dist/index.js` (hand-written CJS mimicking Spectral's converted shape: `exports.default = { key, public, display: { label, description, iconPath }, connections: [...], actions: { k: { key, display, examplePayload, inputs: [...], perform } }, dataSources: {}, triggers: {} }`), `tools/builder/fixtures/bundle-acme/dist/icon.png` (a 1×1 PNG)

**Interfaces:**
- Consumes: `BuilderConfig`, `resolveComponentNode`, `Deps`.
- Produces: `stagingDir(repoRoot: string, key: string): string` → `<repoRoot>/.tmp/builder/<key>`.
- Produces: `writeEntry(config: BuilderConfig, variant: 'full'|'ship', dir: string): string` (path of `entry.mjs`). `full` re-exports the component's `src/index.ts` default. `ship` filters by `config.surface` then applies each hook in order:

```js
import def from "<source>/src/index.ts";
import hook0 from "<components/key/hooks/x.mjs>"; // one per hook
const pick = (o = {}, ks) => Object.fromEntries(ks.filter((k) => k in o).map((k) => [k, o[k]]));
const filtered = { ...def, actions: pick(def.actions, [/* list */]), dataSources: pick(def.dataSources, [/* list */]), triggers: pick(def.triggers, [/* list */]) };
export default hook0(filtered);
```
- Produces: `writeTsdownConfig(config: BuilderConfig, entry: string, outDir: string): string` → `<variantDir>/tsdown.config.mts`: imports `<source>/tsdown.config.ts` as `base`, exports `{ ...base, entry: { index: entry }, outDir, copy: (base.copy ?? []).map((c) => ({ ...c, from: resolve(source, c.from), to: outDir })) }`.
- Produces: `buildStage(config: BuilderConfig, nodePath: string, deps: Deps, repoRoot: string): { fullDist: string, shipDist: string, findings: Finding[] }`. Runs `<nodePath> <source>/node_modules/.bin/tsdown --config <cfg>` with `cwd: source`, once per variant, into `<staging>/full/dist` and `<staging>/ship/dist`; writes `<staging>/ship/package.json` = `{ "name": "<key>-staging", "private": true }` (prism looks for it). Rule: `build-failed`.
- Produces: `loadDefinition(distDir: string, nodePath: string, deps: Deps): DefinitionSnapshot`. Runs `describe-child.cjs <distDir>/index.js` on `nodePath`; the child `require`s the bundle, drops functions, prints JSON.

- [ ] **Step 1: Failing tests**:
  - `writeEntry: ship filters and applies hooks in order` → generated text imports the source index, contains each listed key once and `hook1(hook0(filtered))` for two hooks; `full` contains no `pick`.
  - `writeTsdownConfig: absolute paths, never the source dist` → output contains the absolute `outDir` and no `outDir: "dist"`.
  - `loadDefinition: reads the fixture bundle` (real child on `process.execPath`) → `key === 'acme'`, `actions.<k>.inputs` present, no function values anywhere in the JSON.
  - `buildStage: two tsdown runs, cwd is the source` (fake spawn) → two calls, both `cwd === source`, configs under `.tmp/builder/acme/{full,ship}/`.
- [ ] **Step 2: Run** `node --test tools/builder/test/build.test.mjs` → FAIL.
- [ ] **Step 3: Implement** the four files.
- [ ] **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Verify against a real template component** (only if the env var `BUILDER_E2E_SOURCE` points to one): add test `buildStage: real component (e2e)`, skipped without the env var, asserting both `dist/index.js` exist, `loadDefinition(ship)` has only the listed actions, and `git -C <source> status --porcelain -- .` is unchanged before/after (no writes into the source). If tsdown can't load the component's config this way, record the finding in the arc 0006 log and switch `writeTsdownConfig` to copying the base config's fields explicitly.
- [ ] **Step 6: Commit** `feat(builder): staged full and shipped bundles`.

### Task 4: Surface description, diff, and the `surface` command

**Files:**
- Create: `tools/builder/lib/surface.mjs`, `tools/builder/test/surface.test.mjs`
- Modify: `tools/builder/builder.mjs` (wire `surface`)

**Interfaces:**
- Consumes: `DefinitionSnapshot`, `buildStage`, `loadDefinition`, `loadConfig`.
- Produces: `describeSurface(def: DefinitionSnapshot): Surface` (inputs keyed by input key; `type: 'connection'` inputs included).
- Produces: `diffSurface(prev: Surface|null, next: Surface): SurfaceDiff`. `prev === null` → everything `added`, nothing breaking.
- Produces: `readRecord(config: BuilderConfig, org: string): { surface: Surface, version: number, ... } | null` (reads `components/<key>/published/<org>.json`).
- `surface <key>`: prints the shipped surface. `surface <key> --org N`: prints the diff against that org's record; exit `1` if `breaking` is non-empty.

- [ ] **Step 1: Failing tests** (literal surfaces):
  - `diffSurface: additive changes` → new action, new optional input: `added` holds `action:b` and `action:a.input:x`; `breaking` empty.
  - `diffSurface: breaking changes` → each of these yields exactly one `breaking` entry: removed action; removed input; input `required` false→true; input `type` changed; new **required** input on an existing item; removed connection input.
  - `diffSurface: first publish` → `prev = null` → all `added`, `breaking` empty.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `surface.mjs`; wire the command (text: one line per item id with `+`, `-`, `~`, `!` for breaking).
- [ ] **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `feat(builder): surface description and breaking-change diff`.

### Task 5: Technical and security checks

**Files:**
- Create: `tools/builder/lib/checks/technical.mjs`, `tools/builder/lib/checks/security.mjs`, `tools/builder/test/checks.test.mjs`

**Interfaces:**
- Consumes: `DefinitionSnapshot` (full and ship), `BuilderConfig`, `scanText(file, text, allow)` from `tools/secrets/secrets.mjs`.
- Produces: `checkTechnical({ config, full, ship, shipDist }): Finding[]`. Rules: `missing-label`, `missing-description`, `icon-missing`, `icon-not-png` (PNG magic bytes `89 50 4E 47`), `unknown-surface-key` (listed, not in `full`), `duplicate-surface-key`, `empty-surface` (no action, data source or trigger listed), `unlisted-item-shipped` (in `ship`, not listed).
- Produces: `checkSecurity({ config, ship, shipDist, deps }): Finding[]`. Scans the component's files (`git -C <source> ls-files -z --cached --others --exclude-standard -- .`) and every file in `shipDist` with `scanText`, allow list from `components/<key>/allow.json` if present (same format as `tools/secrets/allow.json`). Rules: the scanner's rule ids prefixed `source:` / `dist:`, plus `dist-extra-file` (anything except `index.js` and the icon paths named in `display.iconPath` and connections' `iconPath`/`avatarIconPath`).

- [ ] **Step 1: Failing tests**:
  - `technical: unknown, duplicate and empty surface keys` → list `['a','a','zzz']` with full `{a}` → one `duplicate-surface-key`, one `unknown-surface-key` (`item: 'action:zzz'`); empty lists → `empty-surface`.
  - `technical: icon checks` → missing file → `icon-missing`; a text file named `icon.png` → `icon-not-png`.
  - `security: dist extra file and secret in bundle` → temp `dist/` with `index.js`, `icon.png`, `notes.md` → one `dist-extra-file`; an `index.js` containing a runtime-assembled fake bearer token → one `dist:auth-header` finding, and the token text is absent from `JSON.stringify(findings)`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `feat(builder): technical and security checks`.

### Task 6: Data visibility: declarations and published metadata

**Files:**
- Create: `tools/builder/lib/checks/declarations.mjs`, `tools/builder/test/declarations.test.mjs`

**Interfaces:**
- Consumes: `DefinitionSnapshot`, `SECRET_NAME`, `findSecrets`, `findPii` from `tools/core/secrets.mjs`.
- Produces: `checkDeclarations(ship: DefinitionSnapshot): Finding[]`. Rule `secret-not-password`: any connection, action, data source or trigger input whose `key` or `label` matches `SECRET_NAME` and whose `type` is neither `password` nor `connection`.
- Produces: `checkMetadata(ship: DefinitionSnapshot, allow: object): Finding[]`. Scans, per item, `JSON.stringify` of `display`, input `label`/`comments`/`default`, and `examplePayload`. Rules `metadata-secret`, `metadata-pii` (rule id from the scanner in `message`), `item` set.

- [ ] **Step 1: Failing tests**:
  - `declarations: secret-named inputs must be password` → connection input `apiKey` typed `string` → one finding `item: 'connection:c.input:apiKey'`; typed `password` → none; action input `webhookToken` typed `string` → one finding.
  - `metadata: example payloads are scanned` → `examplePayload` with a runtime-assembled email at a non-reserved domain → one `metadata-pii`; with `ops@example.com` → none.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `feat(builder): data-visibility declaration and metadata checks`.

### Task 7: Canary probes

**Files:**
- Create: `tools/builder/lib/probe-child.mjs`, `tools/builder/lib/checks/probes.mjs`, `tools/builder/test/probes.test.mjs`
- Create: `tools/builder/fixtures/repo/components/acme/probes/action.<k>.json` and matching actions in `fixtures/bundle-acme/dist/index.js`: one clean action, one that logs its connection, one that `console.log`s the response body when `debug` is true, one that calls an unmocked URL.
- Modify: `package.json` (devDependency `nock@^15`)

**Interfaces:**
- Probe file: `components/<key>/probes/<kind>.<itemKey>.json`, `kind` ∈ `action|dataSource|trigger`:
  `{ "connection": { "key": "<connection key>", "values": { "<non-secret field>": "<value>" } }, "cases": [ { "name": "...", "expect": "success"|"error", "inputs": {}, "payload": {}, "http": [ { "method": "GET", "url": "https://host/path", "query": {} | true, "status": 200, "body": {} } ] } ] }`.
  `{{PII}}` anywhere in `inputs`, `payload` or `http[].body` is replaced by the personal-data canary.
  Connection tests: the built definition's connections carry no function (keys seen: `key, label, comments, iconPath, avatarIconPath, inputs`), so there is nothing to probe there. If a component adds one later, it gets a probe kind then.
- Child protocol: `probe-child.mjs` reads one JSON job on stdin `{ bundle, kind, key, connection, inputs, payload, http, nockPath, debug }`, prints one JSON line `{ ok: boolean, result, error: string|null, logs: string[], console: string[], pending: string[], netConnect: boolean }`. It captures every `console.*` call and every logger call (`metric, trace, debug, info, log, warn, error`), calls `nock.disableNetConnect()`, sets up interceptors, builds the context like Spectral's `createActionContext` (logger, `instanceState: {}`, `crossFlowState: {}`, `executionState: {}`, `integrationState: {}`, `configVars: {}`, `components: {}`, ids), and calls `perform(context, params)` (triggers: `perform(context, payload, params)`). Connection value: `{ configVarKey: '', key, fields, token: undefined }`.
- Produces: `containsCanary(text: string, canary: string): boolean`: raw, JSON-escaped, base64 (also of `x:<canary>` and `<canary>:x`), URL-encoded.
- Produces: `runProbes({ config, ship, shipDist, nodePath, deps }): Finding[]`. For each shipped item: no probe file → `probe-missing`; no `success` case or no `error` case → `probe-incomplete`. Each case runs with `debug` off, and again with `debug: true` when the item has a boolean input named `debug`. Fresh canaries per run (`crypto.randomBytes`), credential canary in every `password` connection field, never printed. Rules: `credential-in-result|logs|console|error`, `pii-in-logs|console|error`, `probe-unexpected-outcome`, `probe-unmatched-http` (`netConnect` attempted or `pending` non-empty), `probe-crashed` (no JSON, or 30 s timeout).

- [ ] **Step 1: Failing tests** (real child on `process.execPath`, fixture bundle):
  - `containsCanary: encoded variants` → true for raw, `JSON.stringify` inner, base64 of `user:<c>`, `encodeURIComponent`; false for an unrelated string.
  - `probe: clean action passes` → no findings.
  - `probe: connection logged` → one `credential-in-logs` for that action.
  - `probe: debug body logging is caught` → no finding with debug off, `pii-in-console` with debug on.
  - `probe: unmocked request fails, no network` → `probe-unmatched-http`, test completes in < 5 s.
  - `probe: missing and incomplete probes` → item without file → `probe-missing`; file with only a success case → `probe-incomplete`.
  - No finding message contains either canary (assert over `JSON.stringify(findings)`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `feat(builder): canary probes for data visibility`.

### Task 8: The `check` pipeline and its report

**Files:**
- Create: `tools/builder/lib/pipeline.mjs`, `tools/builder/lib/report.mjs`, `tools/builder/test/pipeline.test.mjs`
- Modify: `tools/builder/builder.mjs` (wire `check`)

**Interfaces:**
- Consumes: every stage and check above.
- Produces: `runCheck(config: BuilderConfig, deps: Deps, repoRoot: string): { ok: boolean, stages: { name: string, findings: Finding[] }[], ship: DefinitionSnapshot|null, surface: Surface|null, shipDist: string|null }`. Order: `source` → `build` → verify (`technical`, `security`, `declarations`, `metadata`, `probes`). A failing `source` or `build` stops the run; the verify checks all run and their findings are collected.
- Produces: allowed findings. `builder.json` may hold `"allow": [{ "rule": "<rule>", "item": "<item id>", "reason": "<text>" }]` (all three required). `runCheck` moves matching findings to `stage.allowed` (reported, not failing). This is the per-key allow mechanism the design requires for rules the scanner's `secret-scan: allow` / `allow.json` don't cover. `loadConfig` (Task 1) validates the entries.
- Produces: `renderReport(res, { json: boolean }): string`. Text: one line per stage `PASS|FAIL <stage> (<n>)`, then findings `<stage> <rule> <item|file:line> <message>`, all passed through `stripControl`. JSON: `{ ok, stages }`. Exit `0` if `ok`, else `1`.

- [ ] **Step 1: Failing tests** (fake deps returning canned stage results):
  - `pipeline: source failure stops before build` → build never called, `ok === false`, one stage reported failed.
  - `pipeline: verify runs every check` → a technical finding and a probe finding both appear.
  - `pipeline: allow entries` → a `probe-incomplete` finding matched by an allow entry is in `allowed`, `ok === true`; an allow entry without `reason` makes `loadConfig` throw code 2.
  - `report: deterministic and value-free` → same input twice → identical text; findings sorted by stage order, then rule, then item.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `feat(builder): check pipeline and report`.

### Task 9: `status` and `publish`

**Files:**
- Create: `tools/builder/lib/prism.mjs`, `tools/builder/lib/publish.mjs`, `tools/builder/test/publish.test.mjs`
- Modify: `tools/builder/builder.mjs` (wire `status`, `publish`), `tools/README.md` (convention 5 names the `publish` exception)

**Interfaces:**
- Consumes: `runCheck`, `describeSurface`, `diffSurface`, `readRecord`, `stagingDir`.
- Produces: `PRISM = '@prismatic-io/prism@10.6.0'`; `prism(args: string[], opts: { cwd: string }, deps: Deps): { ok: boolean, stdout: string, stderr: string }` (runs `npx -y <PRISM> ...args`; `stderr` passed through `maskSecrets` before anyone sees it).
- Produces: `liveVersion(config, org, deps): { version: number, signature: string } | null` via `components:list` for the org's profile, filtered to `config.key`.
- Produces: `publish(config, { org, confirm, allowBreaking }, deps, repoRoot): { code: 0|1|2, text: string }`. Order: org exists → `confirm === org` → component folder clean (`git -C <source> status --porcelain -- .`) → `components/<key>/` clean in our repo → `runCheck` ok → diff vs `readRecord(org)` has no `breaking` unless `allowBreaking` → `prism(['components:publish', '--profile', p, '--comment', <one line: our and component short commits>, '--commit-hash', <component HEAD>, '--skip-on-signature-match', '--yes'], { cwd: <staging>/ship })` → `liveVersion` → write `components/<key>/published/<org>.json` `{ version, signature, date, componentCommit, repoCommit, surface }`. Warning (not refusal) when `git -C <source> branch -r --contains HEAD` is empty.
- `status <key>`: per org in config, the record's version/commit/date and `liveVersion`; flags a mismatch.

- [ ] **Step 1: Verify the prism commands** (no org write): run `npx -y @prismatic-io/prism@10.6.0 components:list --help` and `components:publish --help`; note the exact flags for JSON output and filtering in the arc 0006 log, and use them in `liveVersion`.
- [ ] **Step 2: Failing tests** (fake spawn; no real prism):
  - `publish: refuses without matching --confirm` → code 2, no prism call.
  - `publish: refuses on uncommitted component changes` → code 1, no prism call.
  - `publish: refuses breaking changes unless allowed` → code 1; with `allowBreaking` it proceeds.
  - `publish: prism args` → `components:publish` with `--profile`, `--commit-hash`, `--skip-on-signature-match`, `cwd` ending in `/ship`, and never `--include-source`.
  - `publish: prism failure writes no record` → prism exits 1 → code 2, no `published/<org>.json`, a fake token in prism's stderr is masked in `text`.
  - `publish: success writes the record` → JSON with `version`, `componentCommit`, `repoCommit`, `surface`.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** `npm test` → pass.
- [ ] **Step 6: Commit** `feat(builder): status and publish with confirmation and records`.

### Task 10: First consumer and docs

**Files:**
- Create: `components/rillet/builder.json` (source `external/prismatic/components/rillet`, surface `actions: ["findCustomerByExternalReference"]`, `orgs: {}` until the maintainer names the DEV org and profile), `components/rillet/probes/action.findCustomerByExternalReference.json` (success: `GET /customers` returning one customer with `{{PII}}` in name and email; error: `422` whose `detail` echoes `{{PII}}`)
- Create: `tools/builder/README.md` (usage, config and probe formats, rules table; links DESIGN.md)
- Modify: `tools/README.md` (index status `usable`), `arc/0006-component-builder.md` (tasks, log)

- [ ] **Step 1:** `npm run builder -- check rillet --json` → expected exit `1` with real findings, at least `pii-in-error` (Rillet passes `detail` into messages) and `pii-in-console` on the debug run (Spectral body logging). Record the findings (rules and items only) in the arc 0006 log, and add the fixes as tasks in arc 0005 (component work, not builder work).
- [ ] **Step 2:** `npm test` → pass, including `agnostic: builder files name no consumer` (now non-vacuous).
- [ ] **Step 3:** `git -C external/prismatic status --porcelain -- components/rillet` unchanged by the run.
- [ ] **Step 4: Commit** `feat(builder): first consumer config and README`.
- [ ] **Exit criterion left for the maintainer:** the first `publish` to a dev org (needs the org name, the prism profile, a commit in the component's repo, and explicit approval).
