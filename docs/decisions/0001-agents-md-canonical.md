# 0001. AGENTS.md is the canonical agent instruction file

- Status: accepted
- Date: 2026-10-29
- Arc: 0001-foundation

## Context
The repo must work with any AI coding agent. Each vendor looks for its own file (`CLAUDE.md`,
`GEMINI.md`, `.cursor/rules`, `.github/copilot-instructions.md`, …). Keeping several copies
in sync is error-prone. `AGENTS.md` is an open convention (<https://agents.md>) that a growing number of
agents read natively.

## Decision
- `AGENTS.md` at the repo root holds all agent instructions.
- A vendor-specific file is added only when that agent can't be pointed at `AGENTS.md` another way,
  and it contains nothing but a pointer. `CLAUDE.md` uses Claude Code's `@AGENTS.md` import.
- Agent "memory" lives in plain Markdown under `memory/`, not in any vendor's proprietary store.
- Agent-specific config (MCP server files, settings folders) is not committed by default. The generic
  config is documented in `docs/prismatic/sources.md` instead.

## Alternatives considered
- One file per vendor with duplicated content: drifts quickly.
- Symlinks (`CLAUDE.md -> AGENTS.md`): fine on Linux/macOS, unreliable on Windows checkouts.

## Consequences
- Adding an agent that doesn't support `AGENTS.md` means adding a one-line pointer file.
- Nested `AGENTS.md` files (e.g. `tools/AGENTS.md`) are allowed for local rules. They must not contradict the root file.
