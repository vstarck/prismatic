---
id: 0004
title: Flow viewer
status: active
started: 2026-10-29
finished:
depends_on: [0002]
---

# 0004. Flow viewer

## Goal
A local web app for loading an integration export and reviewing its flows the way the
Prismatic designer shows them. It adds what the designer lacks: step ids, data lineage, consistency
issues, and review notes that are versioned in git.

## Out of scope
- Editing the integration itself (step inputs, code, structure). The viewer is read-only on the YAML.
- Executing flows (arc 0003).
- Hosting or deploying the viewer. It is a local developer tool.

## Exit criteria
- [x] `npm run viewer` opens a SPA listing every export under `examples/` and `integrations/`
- [x] Flows render like the designer: vertical steps, branches as labeled columns, loops as containers
- [x] Rendering of `netsuite-v1` flow 1 matches `examples/dacodes-stm/netsuite-v1.png` (order, branches, labels)
- [x] Step inspector: name, step id (copyable), component/action@version, inputs, code, line range
- [x] Lineage: selecting a step highlights what it uses and what uses it. References are clickable.
- [x] `iview check` issues are shown on the affected steps and in a list
- [x] Review notes per step or flow, persisted in `<export>.review.yaml` next to the export, and orphaned
      notes (whose step was renamed) are kept and shown
- [x] Live reload: editing the YAML or notes on disk updates the open view
- [x] Parsing and checks are shared with `tools/iview` (one core, no duplicated logic)
- [x] Typecheck, build and tests pass. README documents usage and the notes format.

## Tasks
- [x] ADR 0003: stack (Vite + Node server plugin, React + TypeScript, shared core)
- [x] Extract a browser-safe core (`tools/core`) from iview
- [x] Dev server API: list files, read YAML, read/write notes, whoami, file watching
- [x] UI: file/flow pickers, canvas, inspector, lineage, issues, notes, search, zoom, deep links
- [x] Verify against the screenshot in a real browser

## Ideas (not committed)
- Mermaid export of a flow
- Diff two versions of an export (e.g. git HEAD vs working copy) in the canvas
- Config wizard preview (pages and fields)
- Display names for components/actions (the UI shows "NetSuite - Raw Request", YAML has `netsuite/rawRequest`)
- `iview notes` command so agents can read review notes compactly

## Open questions
- Should review notes also be possible on config vars and config pages?

## Log
- 2026-10-29: v1 built. `tools/core` was extracted from iview (browser-safe; issues now carry structured
  targets). Vite 8 + React 19 + TS 7; the API is a Vite plugin with path confinement; live reload goes over
  the HMR socket. Verified in Chromium: flow 1 matches the designer screenshot; flow 5 (69 steps, nested
  branch in loop) lays out correctly; e2e covered UI note → sidecar file, agent edit on disk → live update,
  step rename → broken-reference error + orphaned note. Exit criteria met. Waiting for maintainer review before
  closing.
- 2026-10-29: Arc opened. The maintainer chose Vite + Node, React + TS, and a v1 scope of inspector + lineage,
  inline issues, review notes, and live reload with a file list.
