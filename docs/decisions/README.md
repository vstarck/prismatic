# Architecture Decision Records

One file per decision: `NNNN-short-title.md`, numbered in sequence and never renumbered.

Statuses: `proposed` → `accepted` | `rejected`; and later `superseded by NNNN`.
An accepted ADR is not edited, except to change its status line. To revise a decision, write a new ADR.

## Index

| # | Title | Status |
|---|---|---|
| [0001](0001-agents-md-canonical.md) | AGENTS.md is the canonical agent instruction file | accepted |
| [0002](0002-tooling-runtime.md) | Node.js as the tooling runtime | accepted |
| [0003](0003-viewer-stack.md) | Flow viewer stack: Vite + React + TS, shared JS core | accepted |
| [0004](0004-node-version-pin.md) | Pin Node.js to the active LTS (26.x) | accepted |
| [0005](0005-rillet-http-client.md) | Rillet HTTP client: `fetch` in code steps, `@api` SDK in the connector | accepted |
| [0006](0006-rillet-component.md) | Rillet custom component: target-agnostic, built locally, moved to DealHub's repo | accepted (location superseded by 0007) |
| [0007](0007-rillet-component-location.md) | Rillet component lives in DealHub's repo, under `components/rillet/` | accepted |
| [0008](0008-component-builder.md) | Component deploys go through our builder | accepted |

## Template

```markdown
# NNNN. Title

- Status: proposed
- Date: YYYY-MM-DD
- Arc: NNNN-slug (if any)

## Context
What forces are at play? What problem are we solving?

## Decision
What we will do.

## Alternatives considered
What else was on the table and why it lost.

## Consequences
What becomes easier, harder, or locked in.
```
