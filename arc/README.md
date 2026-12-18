# arc

An **arc** is a scoped body of work with a goal, a checklist and exit criteria. It is bigger than a
task and smaller than a roadmap. Arcs give agents and humans a shared answer to "what are we doing
right now, and when is it done?"

## Files

- `NNNN-slug.md`: one file per arc, numbered in sequence.
- `_template.md`: copy it to start a new arc.

## Lifecycle

`planned` → `active` → `done` | `abandoned`

- Usually only one or two arcs are `active` at a time.
- An arc's **Goal** and **Exit criteria** change only with human approval.
- **Tasks** and **Log** are living sections. Update them while you work.
- When an arc closes, write a short retrospective in its log and move durable learnings to `docs/`.

## Index

| # | Arc | Status |
|---|---|---|
| [0001](0001-foundation.md) | Repository foundation | active |
| [0002](0002-yaml-tooling.md) | YAML tooling from real exports | active |
| [0003](0003-local-mock-runtime.md) | Local mock runtime | planned |
| [0004](0004-flow-viewer.md) | Flow viewer | active |
| [0005](0005-rillet-integration.md) | DealHub ⇄ Rillet integration | active |
| [0006](0006-component-builder.md) | Component builder | active |
| [0007](0007-rillet-payments.md) | Rillet payments ⇄ DealHub | active |
| [0008](0008-rillet-account-sync.md) | Rillet account sync ⇄ DealHub | active |
| [0009](0009-rillet-credit-memos.md) | Rillet credit memos (DealHub → Rillet) | active |
| [0010](0010-rillet-custom-fields.md) | Rillet custom fields (DealHub → Rillet metadata) | active |

Open items across all arcs: [`TODO.md`](../TODO.md).
