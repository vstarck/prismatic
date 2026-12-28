---
id: 0002
title: YAML tooling from real exports
status: active
started: 2026-10-29
finished:
depends_on: [0001]
---

# 0002. YAML tooling from real exports

## Goal
Make integration YAML safe to edit by hand or by an agent: a schema that we derived from real
exports, plus tools to validate, normalize and diff it.

## Out of scope
Executing flows (that is arc 0003).

## Exit criteria
- [ ] At least 2–3 real integrations exported into `integrations/`, reviewed for secrets
- [ ] `docs/prismatic/yaml-format.md` "Observed" section covers the step schema
- [ ] A JSON Schema for the YAML lives in `tools/` and validates every committed export
- [ ] A round trip (export → normalize → import → export) produces no semantic diff
- [ ] Tools follow `tools/README.md` conventions and are documented

## Tasks
- [x] Accept/reject ADR 0002 (runtime): accepted, Node.js
- [ ] Export sample integrations with deliberately varied features (branch, loop, code step,
      multiple flows, connections, data sources)
- [x] Write a secret scan (or adopt `gitleaks`) and run it before commits (`tools/secrets` + pre-commit hook)
- [ ] Derive the schema, starting loose (`additionalProperties: true`) and tightening it over time
- [ ] `validate`: JSON Schema check (the semantic checks already live in `iview check`)
- [ ] `normalize`: stable key ordering and formatting, only if exports turn out to be non-deterministic
- [x] `inspect`/`graph`: print flows, steps and data dependencies for humans and agents (`tools/iview`)
- [x] Semantic `check` (dangling references, undeclared config vars, unknown flows): part of `iview`
- [ ] Write path: inject code edited in extracted `.js` files back into the YAML
- [ ] Confirm deterministic export (re-export unchanged integration, diff). Decides whether `normalize` is needed

## Open questions
- Is there a non-production Prismatic org or environment to round-trip against?
- Does Prismatic's import validate strictly, or does it accept and then silently drop unknown fields?

## Log
- 2026-11-13: Scanner rules added after a data review: `webhook-url` (Prismatic trigger URLs, a credential), and
  personal data `phone` and `iban` (mod-97 checked) via `findPii()`. Fictional 555-0100…0199 numbers are skipped.
  Our repo stays clean (tree + history). In DealHub's repo the new rules found 6 real-looking phone numbers in history.
- 2026-10-30: Node pinned to 26.13.0 LTS (ADR 0004: `.nvmrc`, `engines`, `engine-strict`). `npm test` no longer uses a glob (it broke on Node 20).
  Added `npm run verify` and a real Vite smoke test.
- 2026-10-30: Security review (an independent agent reviewed tools/, its findings were reproduced) and fixes:
  - **Scanning:** shared detector `tools/core/secrets.mjs` (PEM blocks, token formats, auth headers, URL creds,
    assignments, emails), used by:
    - `iview check`: `possible-secret` is now an error and covers defaults, step inputs and code. New
      `possible-pii` warning, new `invalid-component-key` check.
    - the repo scanner `tools/secrets` (`--staged`/`--history`, pre-commit hook);
    - masking in iview output (`get` included, `--reveal` to opt out) and redaction of card examples.
  - **Viewer:** per-start API token (CSRF and cross-origin reads), Sec-Fetch-Site check, JSON-only POST,
    `cors: false`, narrowed `fs.allow`, symlink refusal, gated `/__open-in-editor`, no absolute paths in
    responses.
  - **Other tools:** cards refuse unsafe component keys (a crafted key overwrote AGENTS.md); the YAML alias
    limit is restored (billion laughs); control characters are stripped from text output; `pdocs fetch`
    has a size cap, follows redirects only within prismatic.io, and prints a sha256.
- 2026-10-30: Second export (`generic-router-export.yml`) verified the **template syntax** `{{$step.results.path}}`, new
  operators (`or`, `equal`), `.0` array indexes, and 13 new input keys (prismatic `listCustomers`/`getInstance`/
  `rawRequest.variables`, `log/writeLog`). The step-id rule held on it too. Added the `possible-secret` check and operator
  extraction to the cards. The export contained a real-looking Prismatic API key (the maintainer was told to redact it).
- 2026-10-30: Component cards (`tools/cards`, `docs/prismatic/components/`): per-component YAML reference generated from
  exports + docs dump, with preserved hand-written notes. `_observed.json` powers the new `iview check` evidence rules
  (`unverified-action`, `unverified-input-key`) for hand-authored YAML. Per-component bullets moved from yaml-format.md.
- 2026-10-30: `prism integrations validate-yaml` exists: use it as the authoritative validator. A local JSON
  Schema remains useful for offline and agent use. `check` no longer flags scoped connections (`useScopedConfigVar`)
  as missing from pages. yaml-format.md now records `dataSource` shape, `tagline`, Stop Execution keys and scoped connections.
- 2026-10-29: Got the first real export (`examples/dacodes-stm/netsuite-v1.yaml`, sandbox). Built
  `tools/iview` (summary/tree/step/code/vars/pages/find/get/check/extract-code). Found that the step id
  rule is NOT lodash camelCase (inner capitals are not word boundaries); documented it in yaml-format.md.
  Measured: summary ≈360 tokens vs ≈37.6k to read the file. Export keys are alphabetically sorted.
- 2026-12-28: `tools/drift` (maintainer: handle designer edits on our side, "diff before exporting and fail"): exports an
  integration's draft read-only, compares it by meaning with a baseline export, exit 1 on any difference (paths with
  flow/step names, never values), always ignores and reports `configuration.instance.version`. `npm run rillet:drift`.
  15 tests; live: DEV == baseline (exit 0), v45 backup → 36 differences (exit 1). Release routine (facts): the baseline is
  now the post-publish export, which replaces the pre-import backup.
