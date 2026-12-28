# tools

Tooling for integration YAML: validate, normalize, inspect, diff, and later run (arc 0003).
The plan is in `arc/0002-yaml-tooling.md`, and the runtime choice in ADR 0002 (Node.js).

Setup: `npm install` at the repo root. Tests: `npm test`.

## Conventions (all tools)

Agents are first-class users of these tools, so every tool must:

1. **Be non-interactive.** No prompts. Everything comes from flags, args or env vars.
2. **Self-document.** `--help` prints usage, flags and examples.
3. **Separate data from chatter.** Results go to stdout and diagnostics to stderr.
   Support `--json` for machine-readable output.
4. **Use meaningful exit codes.** `0` ok, `1` the check found problems, `2` usage/internal error.
5. **Be read-only by default.** Anything that writes files needs an explicit flag (`--write`), and
   tools never call Prismatic in ways that change things. The one exception is `builder publish`, which
   publishes a component only with `--confirm <org>` equal to `--org <org>`.
6. **Be deterministic.** Same input, same output. No timestamps or random ordering in the output.
7. **Never print secrets.** Report where a credential is (file, line, rule, length), never its value.
   Mask credential-shaped values in output by default, behind an explicit `--reveal`. Never build file
   paths from YAML content without validating them (`isSafeKey`) and checking that they stay in the
   intended folder.
8. **Have tests with fixtures.** Fixtures go under `tools/<tool>/fixtures/` and must be sanitized
   (no real customer data or secrets).

## Layout (proposed)

```
tools/
├── README.md
├── schema/            # JSON Schema for integration YAML (derived from real exports), planned
├── core/              # shared logic (no node: imports outside core/node.mjs)
└── <tool-name>/       # one folder per tool: entry, test/ (+ fixtures), README
```

## Index

| Tool | Purpose | Status |
|---|---|---|
| [builder](builder/README.md) | The single channel from a custom component's source to an org: checks (technical, security, data visibility), surface diff, publish (arc 0006) | usable |
| [cards](cards/README.md) | Generates component cards + `_observed.json` evidence from exports and the docs dump (`npm run cards`) | usable |
| [core](core/) | Shared, browser-safe parsing/model/checks used by iview and the viewer | library |
| [drift](drift/README.md) | Before a replace-import: fails if an integration's Prismatic draft differs from our baseline export (designer edits); paths only, never values | usable (read-only) |
| [iview](iview/README.md) | Token-efficient CLI viewer and consistency checker for integration YAML | usable (read-only) |
| [secrets](secrets/README.md) | Secret and personal-data scanner for the working tree, staged changes and history. Also the pre-commit hook (`npm run secrets`) | usable |
| [pdocs](pdocs/README.md) | Page-level access to Prismatic's 15 MB `llms-full.txt` docs dump (toc/show/search/connector) | usable |
| [viewer](viewer/README.md) | Flow Viewer SPA: designer-like flows, lineage, issues, review notes, live reload (`npm run viewer`) | usable |
