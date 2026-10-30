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
- Secrets: `npm run secrets` (`--staged`, `--history`); a pre-commit hook blocks findings. Tests build fake credentials at runtime so they pass the scan. _(source: session, 2026-10-30)_
- Use `tools/iview` to explore integration YAML. Never read exports whole (netsuite-v1 ≈ 37k tokens). _(source: session, 2026-10-29)_
- `npm test` runs `tools/run-tests.mjs`, which lists the test files itself: Node 20 does not expand globs in `node --test`, and Node 22 rejects directories. _(source: session, 2026-10-30)_

- Flow Viewer: `npm run viewer` (port 5173). Review notes live in `<export>.review.yaml`. _(source: arc 0004, 2026-10-29)_
- Dependency versions in use: Vite 8, React 19, TypeScript 7 (native compiler). Node is pinned to 26.13.0 (LTS) in `.nvmrc` with `engine-strict`; see ADR 0004. _(source: session, 2026-10-30)_
- I can't download Node binaries in my cloud environment (blocked), so Node-version checks run on the maintainer's machine via nvm (`npm run verify`). _(source: session, 2026-10-30)_

- Prismatic docs: read `docs/prismatic/low-code/` first. Use `tools/pdocs` for page lookups. Never read `llms-full.txt` (git-ignored, `npm run docs:fetch`). _(source: session, 2026-10-30)_
- Branch `exists` is false for 0, false, "", NaN, null, undefined. Don't use it on counts or booleans. _(source: Prismatic Branching docs, 2026-10-30)_

- DealHub ⇄ ERP integrations: DealHub posts `{eventType,...}` where `eventType` = **target flow name**. Callbacks carry `erpSyncStatus/erpInternalId/erpExtId/erpSyncMessage/erpLastSyncDate`. See docs/apps/dealhub.md. _(source: netsuite-v1 export, 2026-10-30)_

- Component cards: `docs/prismatic/components/<key>.md`. Only ✅/⚠️ input keys are safe to write. Regenerate with `npm run cards`. _(source: session, 2026-10-30)_

- Template inputs: `{{$<stepId>.results.<path>}}` (verified in an export). Branch operator ids seen: and, or, exists, isNotEmpty, isTrue, greaterThan, equal. _(source: generic-router export, 2026-10-30)_
- DealHub events enter through the **Generic Router** integration, which fans out to each live instance's "Integration Router" flow. _(source: generic-router export, 2026-10-30)_

## Environment
- Repo lives at `~/code/dacodes/prismatic` on the maintainer's machine. _(source: session, 2026-10-29)_
