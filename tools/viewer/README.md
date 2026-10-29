# Flow Viewer

Local web app for reviewing Prismatic integration exports. It renders each flow the way the
Prismatic low-code designer does, and adds what the designer doesn't show.

```bash
npm install          # once, at the repo root (Node ^20.19 or >=22.12)
npm run viewer       # http://localhost:5173
```

It lists every export under `examples/` and `integrations/`. Pick a file and a flow, then click steps.

## What it adds over the Prismatic designer

| | |
|---|---|
| **Step ids** | Every node shows the id that references use (`getInvoiceId`). The designer doesn't show it, and renaming a step silently changes it. |
| **Lineage** | Selecting a step highlights what it uses (blue) and what uses it (amber), from both input references and code (`stepResults.x`). Toggle *transitive lineage* to see the whole chain. |
| **Consistency checks** | The same checks as `iview check`, shown as badges on steps and as lists in the side panel (✖ errors / ⚠ warnings in the top bar). |
| **Review notes** | Comments per step or per flow, stored in a file next to the export and versioned in git (see below). |
| **Code view** | Highlighted JS with clickable `stepResults.*` and `configVars[...]` references. |
| **Config var view** | Click any `⚙` chip: definition, pages, every step that uses it. Connection values are masked. |
| **Live reload** | Edits to the YAML or notes on disk (by you, git, or an agent) show up immediately. |
| **Deep links** | The URL hash holds file, flow and step: `#file=examples/x.yaml&flow=1&step=getInvoice`. |
| **Open in editor** | Opens the YAML at the step's line, using Vite's `/__open-in-editor`. Set `LAUNCH_EDITOR` (e.g. `code`, `phpstorm`) if your editor isn't detected. |
| **Copy helpers** | Copy step id, `stepId.results` reference, or the equivalent `iview` command to hand to an agent. |

Keyboard: `/` focuses search (Enter jumps to the next match, Shift+Enter to the previous), `Esc` clears the selection.

## Review notes format

Notes live in `<export>.review.yaml` next to the export (e.g. `netsuite-v1.review.yaml`).
The file is plain YAML, so humans and agents can read and edit it directly:

```yaml
version: 1
notes:
  - id: 20261029-cb22ae           # generated; must be unique
    flow: Invoice Cancelled       # flow NAME
    step: getInvoiceId            # step ID (omit for a flow-level note)
    status: open                  # open | resolved
    author: Valentin              # git user.name when created from the viewer
    created: 2026-10-29T19:06:13.173Z
    updated: 2026-10-29T19:10:00.000Z   # optional
    text: Why is the invoice id parsed in code instead of a reference?
```

- Notes are anchored by flow name + step id. If a step is renamed, its notes become
  **orphaned**. The viewer lists them under the flow overview so they aren't lost. Fix the anchor in the file.
- The server applies each change as read-modify-write of the current file, so notes added
  concurrently by someone else (or an agent) are kept.
- Notes never touch the export itself, so Prismatic imports are unaffected.

## Architecture

```
tools/viewer/
├── vite.config.ts        # root = tools/viewer; mounts the API plugin
├── server/
│   ├── api.mjs           # filesystem functions (list, read, notes ops, whoami), with path confinement
│   └── plugin.mjs        # Vite plugin: /api/* routes + file watcher → HMR event "prismatic:changed"
├── src/
│   ├── core.ts           # typed facade over tools/core (shared with iview: parsing, lineage, checks)
│   ├── types.ts          # model types
│   ├── App.tsx           # state, loading, live reload, deep links, notes wiring
│   └── components/       # Canvas (flow layout), Inspector (step/var/flow panels), Notes, CodeBlock…
└── test/api.test.mjs     # server API tests (node:test)
```

- **Parsing and checks are not reimplemented here.** They come from `tools/core`, the same code that `iview` uses.
- The layout is nested flexbox, not a graph library: low-code flows are trees (sequence, branches, loops).
- API (dev server only):

| Route | |
|---|---|
| `GET /api/files` | Exports under the roots, with open-note counts |
| `GET /api/file?path=` | Raw YAML text + absolute path |
| `GET /api/notes?path=` | Notes for an export |
| `POST /api/notes?path=` | `{op:'add', note}` · `{op:'update', id, patch}` · `{op:'delete', id}` |
| `GET /api/whoami` | Reviewer name (git `user.name`, falling back to the OS user) |

Paths are repo-relative and confined to `examples/` and `integrations/`. The server listens on
localhost only. It is a local dev tool and has no authentication.

## Development

```bash
npm run typecheck      # tsc (TypeScript 7)
npm test               # includes server API tests
npm run viewer:build   # static build to .tmp/viewer-dist (no API: listing, notes and live reload need the dev server)
```

## Known limitations

- Icons are glyphs per component kind, not connector logos. Labels are component/action keys, not
  the designer's display names (`netsuite · rawRequest` instead of "NetSuite - Raw Request").
- Code lineage is regex-based (see `tools/iview` limitations).
- Single reviewer identity per machine (git `user.name`). There is no auth, by design.
