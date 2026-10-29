# Facts

## People & preferences
- The maintainer is a senior full-stack developer (15+ years), mostly PHP and ES5-era JavaScript. _(source: maintainer, 2026-10-29)_
- The maintainer wants directness and pushback, sources cited, and mutual respect. _(source: maintainer, 2026-10-29)_
- The repo must stay agent-agnostic. _(source: maintainer, 2026-10-29)_

## Prismatic
- There is no public full schema for the integration YAML. The docs show only top-level keys. _(source: docs research, 2026-10-29)_
- Low-code to code-native conversion is one-way. _(source: Prismatic docs, 2026-10-29)_
- The official Prism MCP server (`@prismatic-io/prism-mcp`) focuses on code-native integrations and connectors, not low-code YAML. _(source: Prismatic docs, 2026-10-29)_

- Step reference ids derive from step names; renaming a step breaks references to it. Rule: see docs/prismatic/yaml-format.md. _(source: netsuite-v1 export, 2026-10-29)_
- Exports include connection input values (placeholders in the sandbox sample). _(source: netsuite-v1 export, 2026-10-29)_

## Tooling
- Use `tools/iview` to explore integration YAML. Never read exports whole (netsuite-v1 ≈ 37k tokens). _(source: session, 2026-10-29)_
- `npm test` uses a glob (`node --test "tools/**/*.test.mjs"`); passing a directory to `node --test` fails on Node 22. _(source: session, 2026-10-29)_

- Flow Viewer: `npm run viewer` (port 5173). Review notes live in `<export>.review.yaml`. _(source: arc 0004, 2026-10-29)_
- Dependency versions in use: Vite 8, React 19, TypeScript 7 (native compiler); Node ^20.19 or >=22.12 required. _(source: session, 2026-10-29)_

## Environment
- Repo lives at `~/code/dacodes/prismatic` on the maintainer's machine. _(source: session, 2026-10-29)_
