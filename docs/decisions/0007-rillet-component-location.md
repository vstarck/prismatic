# 0007. Rillet component lives in DealHub's repo, under `components/rillet/`

- Status: accepted
- Date: 2026-11-12
- Arc: 0005-rillet-integration
- Supersedes: the "Built locally first, in `components/rillet/` in this repo" clause of ADR 0006 (the rest of 0006
  stands)

## Context
ADR 0006 planned to build the component in this repo and copy it to DealHub's repo later. Since then we have
write access to a working branch there: `DEV-51920` (the PRD's Jira story), created from `DealHub` in
`external/prismatic` (git-ignored here). DealHub's repo has one component at its root (`dealhub-billing/`, key
`dealhub-billy`) and integrations under `integrations/<name>/`.

## Decision
- The component is built **directly in DealHub's repo, on branch `DEV-51920`, at `components/rillet/`**:
  - a new `components/` folder, mirroring `integrations/`, with one folder per component named by its key;
  - `dealhub-billing/` stays where it is (moving it is DealHub's call).
- **Toolchain:** the current `prism components:init` template (Spectral 10.39, tsdown, Vitest, Biome), not
  `dealhub-billing`'s webpack, Jest and ESLint.
- **Source layout:** `dealhub-billing`'s (`src/actions/<model>/`, `inputs/`, `endpoints/`, `errors/`, `util/`,
  `tests/`, `examplePayloads.ts`).
- **No commits or pushes without the maintainer's explicit request.**
- **Secrets:** DealHub's repo has no secret scanner. Before any commit there, run ours on the folder.

## Alternatives considered
- **Build in this repo, copy later (ADR 0006).** Keeps our pre-commit hook, but adds a copy step and two copies
  to keep in sync.
- **Top-level `rillet/` (DealHub's current convention).** Every new component would add another root folder.

## Consequences
- Our tools (`iview`, the secret scanner) are run against `external/prismatic/components/rillet` by path.
- Arc and TARGET references to `components/rillet/` mean DealHub's repo, not this one.
