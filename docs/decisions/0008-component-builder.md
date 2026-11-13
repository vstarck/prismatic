# 0008. Component deploys go through our builder

- Status: accepted
- Date: 2026-11-13
- Arc: 0006-component-builder

## Context
Publishing a custom component (`prism components:publish`) uploads all of `dist/` and the definition read from
`dist/index.js` into an org, as a new permanent version. Nothing in that path checks what ships: unfinished actions,
breaking changes to a published surface, credentials or personal data in results, logs, errors or metadata.

## Decision
- Every component publish goes through `tools/builder` (design: `tools/builder/DESIGN.md`): checks first, then
  publish, then a committed record of what went live.
- What ships is an explicit surface list. Breaking changes need an explicit flag.
- The builder lives in **our** repo and is consumer-agnostic: everything component-specific lives in
  `components/<key>/`. It only reads the component's repo.
- Publishing needs `--confirm <org>`: the per-org approval rule (AGENTS.md) in tool form.

## Alternatives considered
- Registration is shipping (no tooling): no record of intent and no surface diff.
- Named build profiles: the extra profiles are the half-finished surface we don't want in an org.
- The builder in the component's repo: it's our working tool, not something to hand over.

## Consequences
- One place to add checks; a publish needs no extra knowledge.
- `publish` is the one tool that writes to Prismatic (a documented exception to `tools/README.md` convention 5).
- Each component needs a config and probes in our repo before its first publish.
