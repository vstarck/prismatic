# prismatic

Workspace for designing, versioning and testing [Prismatic](https://prismatic.io/) integrations.
Built to be worked on by humans and AI coding agents alike, without tying it to any single agent.

## Layout

```
.
├── AGENTS.md          # Canonical instructions for AI agents (any vendor)
├── CLAUDE.md          # Pointer to AGENTS.md for Claude Code
├── docs/              # Technical knowledge: Prismatic concepts, YAML format, CLI, ADRs
│   ├── prismatic/
│   └── decisions/
├── arc/               # Development arcs (scoped bodies of work)
├── memory/            # Agent memory: curated facts + dated session logs
├── tools/             # core (shared logic), iview (CLI), viewer (Flow Viewer SPA), secrets (scanner)
├── integrations/      # Versioned integration definitions (exported YAML)
├── examples/          # Reference exports used to learn the format
└── package.json       # Node tooling deps (npm install)
```

## Prerequisites

- Node.js **26.13.0** (active LTS, pinned in `.nvmrc`, see ADR 0004): `nvm install && nvm use`.
  `npm install` refuses other majors (`engine-strict`). On Linux, Node 25+ needs `libatomic`
  (`sudo apt install libatomic1` if `node` won't start).
- Prism CLI:

  ```bash
  npm install --global @prismatic-io/prism
  prism login
  ```

- `npm install` at the repo root (installs tool dependencies and the pre-commit secret-scan hook).
- `npm run verify` checks everything works: Node version, tests, typecheck, cards, secret scans, viewer build.
- Copy `.env.example` to `.env` and fill it in. `.env` is git-ignored.

## Tools

| Command | What |
|---|---|
| `npm run viewer` | Flow Viewer at http://localhost:5173: review flows, lineage, issues, notes |
| `node tools/iview/iview.mjs summary <file>` | Compact CLI views of an export (what agents use) |
| `npm test` / `npm run typecheck` | Tests / TypeScript check |
| `npm run verify` | Full health check of the workspace on this machine |
| `npm run secrets` | Secret / personal-data scan (`--staged`, `--history`) |

## Typical loop (target state)

1. `prism integrations:export <ID> > integrations/<slug>/integration.yaml`
2. Explore it with `node tools/iview/iview.mjs summary <file>` (never read whole exports into an agent).
   Review the diff and check for secrets (`iview vars` shows which connections carry values). Commit.
3. Edit the YAML (or have an agent edit it), run `iview check`, and test it locally (later arcs).
4. `prism integrations:import --path integrations/<slug>/integration.yaml`

See `docs/prismatic/cli.md` for the commands and their caveats.

## Status

Active arcs: `0002-yaml-tooling`, `0004-flow-viewer`. See `arc/README.md`.
