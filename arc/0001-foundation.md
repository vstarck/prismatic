---
id: 0001
title: Repository foundation
status: active
started: 2026-10-29
finished:
depends_on: []
---

# 0001. Repository foundation

## Goal
A versioned, agent-agnostic repository skeleton that any agent can open and immediately
understand: where things go, how to work, and what is next.

## Out of scope
Any tooling code or integration content.

## Exit criteria
- [x] `AGENTS.md` written and treated as canonical (ADR 0001)
- [x] `docs/`, `arc/`, `memory/`, `tools/`, `integrations/` exist with READMEs explaining conventions
- [x] Initial Prismatic knowledge captured with sources (`docs/prismatic/`)
- [ ] `git init` done and initial commit made
- [ ] Human has reviewed the conventions and accepted or amended them
- [x] ADR 0002 (tooling runtime) accepted or rejected

## Tasks
- [x] Scaffold directories and READMEs
- [x] Glossary, YAML notes, CLI cheat sheet, sources
- [ ] Initial commit
- [ ] Decide whether to commit agent-specific MCP configs (see ADR 0001)

## Open questions
- Should `integrations/` hold one integration per folder (current proposal) or be split by customer/environment?
- Which Prismatic stack/region does the org use? This affects `PRISMATIC_URL`.

## Log
- 2026-10-29: Scaffolded the repo. Found that Prismatic publishes no full YAML schema, so
  arc 0002 is built around deriving one from real exports. Found the official Prism MCP server
  (code-native and connector focused) and documented it in `docs/prismatic/sources.md`.
