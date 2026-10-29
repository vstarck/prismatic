---
id: 0003
title: Local mock runtime
status: planned
started:
finished:
depends_on: [0002]
---

# 0003. Local mock runtime

## Goal
Exercise integration logic locally (data wiring between steps, branching, config var resolution,
code steps) with deterministic fixtures, before using the Prismatic UI.

## Out of scope
Faithfully reproducing third-party component behavior. A mock can only be as true as its fixtures.

## Context: options (to settle with an ADR before building)

**A. Convert to code-native and use Spectral's test harness.**
`prism integrations:convert` produces a TypeScript project. `invokeFlow` from
`@prismatic-io/spectral/dist/testing` runs flows locally.
+ Official, supported, real runtime semantics.
− Conversion is one-way, and the YAML stops being the source of truth.
− Per the docs, unit tests don't work for flows that use existing (public) components. Those are
  the steps we would most want to mock.

**B. Our own interpreter for the YAML.**
Walk flows and steps, resolve inputs (literal, config var, step reference), run code steps in a
sandbox, and stub component actions with recorded fixtures keyed by `component/action`.
+ Keeps YAML as the source of truth, and we fully control mocking.
− We would be reimplementing undocumented semantics, which can silently drift from Prismatic's behavior.
− Depends on understanding the step schema well (arc 0002).

**C. Record/replay against a real test instance.**
`prism integrations:flows:listen` captures payloads, and `prism integrations:flows:test --payload`
replays them.
+ Real behavior.
− Not local. It needs a test instance and network, and touches real third parties.

Initial lean: **B, narrowly scoped** (structure and data flow only, with components always mocked),
plus **C** for fidelity checks. Revisit after arc 0002.

## Exit criteria
- [ ] ADR choosing the approach
- [ ] (to be defined once the approach is chosen)

## Log
