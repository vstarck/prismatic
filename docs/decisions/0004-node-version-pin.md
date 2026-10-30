# 0004. Pin Node.js to the active LTS (26.x)

- Status: accepted (2026-10-30, the maintainer asked to pin to the latest LTS)
- Date: 2026-10-30
- Arc: 0002-yaml-tooling

## Context
ADR 0002 chose "Node.js (LTS)" without a version. `engines` allowed `^20.19 || >=22.12`, and only
Node 22 was ever tested. That hid a real bug: `npm test` used a glob that Node 20 doesn't expand.
Node 26.13.0 "Lithium" entered Active LTS on 2026-10-28, with support through April 2029
([release notes](https://nodejs.org/en/blog/release/v26.13.0)).

## Decision
- `.nvmrc` pins the exact version (`26.13.0`); `nvm use` / `nvm install` pick it up.
- `package.json` `engines.node` is `>=26.13.0 <27`, and `.npmrc` sets `engine-strict=true`, so
  `npm install` fails on another major instead of half-working.
- `npm run verify` checks the running Node against `.nvmrc`, then runs tests (including a real Vite
  smoke test), typecheck, the card freshness check, the secret scan and a viewer build.
- Bump the pin with each Node 26 LTS patch when convenient. Move to the next even major when it
  enters Active LTS, in a new ADR.

## Alternatives considered
- **A range only (`>=22`)**: this is what hid the Node 20 bug. A single tested version is cheaper to reason about.
- **Volta / `packageManager` field**: another tool to install. nvm is already on the maintainer's machine.

## Consequences
- Contributors (and agents) must run `nvm use` before `npm install`. `engine-strict` makes forgetting loud.
- Node 25+ official Linux binaries link against `libatomic`. Install it if `node` fails to start
  (e.g. `sudo apt install libatomic1`).
- Supersedes nothing. ADR 0002 (Node as the runtime) still stands; this fixes the version.
