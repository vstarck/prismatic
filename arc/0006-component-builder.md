---
id: 0006
title: Component builder
status: active
started: 2026-11-13
finished:
depends_on: []
---

# 0006. Component builder

## Goal
One channel (`tools/builder`) from a custom component's source to a Prismatic org, with every technical, security
and data-visibility check built in. Design: `tools/builder/DESIGN.md`. Decision: ADR 0008.

## Out of scope
Code-native integrations, low-code integration YAML, legacy-toolchain components, CI. Fixing components that fail
the checks (that's each component's own arc).

## Exit criteria
- [ ] `check`, `surface`, `status` and `publish` work as designed, with tests and sanitized fixtures
- [ ] The builder holds no consumer-specific names (component, company, org) in code, tests, fixtures or defaults
- [ ] A first consumer config in `components/<key>/` runs `check` end to end (passing or failing for real reasons)
- [ ] One `publish` to a dev org, with the maintainer's approval, writes `published/<org>.json`

## Tasks
- [x] Implementation plan: `tools/builder/PLAN.md` (10 tasks)
- [ ] Tasks 1–10 of the plan

## Open questions
- …

## Log
- 2026-11-13: Designed with the maintainer (brainstorm): approach B (surface list + snapshot + diff) generalised
  into a builder in our repo; data-visibility rules with canary probes; debug counts like everything else; the
  builder is consumer-agnostic. Design reviewed by a fresh agent; its questions answered in the doc.
