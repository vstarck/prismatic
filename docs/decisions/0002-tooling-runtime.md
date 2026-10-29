# 0002. Node.js as the tooling runtime

- Status: accepted (2026-10-29, when building `tools/iview`; the maintainer approved the proposal. Reopen with a new ADR if PHP is preferred)
- Date: 2026-10-29
- Arc: 0002-yaml-tooling

## Context
`tools/` will hold scripts that parse, validate, normalize and diff integration YAML. Later, a
local mock runtime will need to run flows. The maintainer's main languages are PHP and JavaScript.
The whole Prismatic toolchain (`prism` CLI, `prism-mcp`, Spectral SDK, code step runtime) is
Node/TypeScript.

## Decision
Use Node.js (LTS) with modern JavaScript (ES modules). TypeScript is optional and decided per tool.
Rely on mature libraries for YAML (`yaml`) and schema validation (JSON Schema via `ajv`).

## Alternatives considered
- **PHP**: the most familiar language here, but it would be a second runtime next to the Node-based Prismatic
  tools. It also can't execute low-code *code steps* (JS) or reuse Spectral for the mock runtime.
- **Python**: good YAML tooling, but it adds a runtime and brings no Prismatic-specific benefit.

## Consequences
- One runtime for everything: our tools, `prism`, the MCP server, and code step execution in the mock.
- Expect modern JS idioms (ESM, async/await, optional chaining) beyond ES5.
  Decide whether that is acceptable before accepting this ADR.
