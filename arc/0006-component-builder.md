---
id: 0006
title: Component builder
status: active
started: 2026-11-13
finished:
depends_on: []
---

# 0006. Component builder

## Goal
One channel (`tools/builder`) from a custom component's source to a Prismatic org, with every technical, security
and data-visibility check built in. Design: `tools/builder/DESIGN.md`. Decision: ADR 0008.

## Out of scope
Code-native integrations, low-code integration YAML, legacy-toolchain components, CI. Fixing components that fail
the checks (that's each component's own arc).

## Exit criteria
- [ ] `check`, `surface`, `status` and `publish` work as designed, with tests and sanitized fixtures
- [ ] The builder holds no consumer-specific names (component, company, org) in code, tests, fixtures or defaults
- [x] A first consumer config in `components/<key>/` runs `check` end to end (passing or failing for real reasons)
- [x] One `publish` to a dev org, with the maintainer's approval, writes `published/<org>.json` (rillet v1, 2026-11-16)

## Tasks
- [x] Implementation plan: `tools/builder/PLAN.md` (10 tasks)
- [x] Tasks 1–10 of the plan (2026-11-13; first `publish` to a dev org left for the maintainer, see exit criteria)

## Open questions
- …

## Log
- 2026-11-13: Designed with the maintainer (brainstorm): approach B (surface list + snapshot + diff) generalised
  into a builder in our repo; data-visibility rules with canary probes; debug counts like everything else; the
  builder is consumer-agnostic. Design reviewed by a fresh agent; its questions answered in the doc.
- 2026-11-13: Task 3 (staged builds). Wrapping the component's own tsdown config from `.tmp/builder/<key>/` works
  as designed against a real template component (tsdown 0.22.3, Node 22): both bundles build with `cwd` = source,
  assets copy into the staged dist, the source tree and its `dist/` stay untouched. Findings: the template's config
  is `tsdown.config.mts`, not `.ts`, so the builder looks for any `tsdown.config.{ts,mts,cts,js,mjs,cjs}`; the full
  bundle also gets a `package.json`, because our repo root is `"type": "module"` and would make the CJS dist ESM.
- 2026-11-13: Task 9 (status, publish). Read `prism components:list --help` and `components:publish --help` (npx
  `@prismatic-io/prism@10.6.0`) and the bundled CLI source. Findings: the publish flag is `--commitHash` (camelCase,
  not `--commit-hash`); there is no `--yes`, the prompt is turned off with `--no-confirm` (default `--confirm`);
  `components:list` gives JSON with `--output json`, needs `--extended` to include the `key` column, narrows with
  `--search <key>` (substring on key or label, so the builder filters `key` exactly), and has no signature column.
  The live signature comes from `components:signature` run in the package folder (prints it only if it matches).
- 2026-11-13: Task 10 (first consumer, README). `components/rillet/` (surface: `findCustomerByExternalReference`, `orgs: {}` until
  the maintainer names the dev org and prism profile) runs `check` end to end: exit 1, source/build/technical/declarations/
  metadata pass. Findings (rules and items only): `visibility` `pii-in-error` and `pii-in-console` (the latter only with
  debug on) on `action:findCustomerByExternalReference`; `security` `dist:assigned-secret` (1), `dist:email` (1),
  `dist:phone` (2) in the shipped `index.js`, likely bundled dependency code, to triage. Fixes are tasks in arc 0005.
  The component's repo was not touched. Still open: the first `publish` to a dev org (needs the org name, the prism
  profile, a commit in the component's repo and the maintainer's approval).
- 2026-11-16: `components/rillet/` passes `check` (surface `healthCheck`, 4 dist hits allowed per hit). Learned: `allow` reasons must not quote the matched value, or our own repo scanner flags `builder.json`. The first `publish` still waits on the org name, prism profile and login, a commit in the component's repo, and approval.
- 2026-11-16: First real publish: rillet v1 to dev; `status` shows record = live. Bug found on the way: nvm lookup failed under `npm run` with a non-bash-nvm Node (`npm_config_prefix`); fixed (bf02207).
- 2026-11-16: prism 10.6.0 (npx) → 11.4.0 (exact devDependency). prism 11's agent mode (auto under CLAUDECODE) ignores `--output json`; the builder now passes `--no-agent --format json`, `--read-only` on reads, `--commit-hash`/`--yes` on publish (30cec88). The publish path on 11 is untested until the next publish.
