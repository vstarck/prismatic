# 0003. Flow viewer stack: Vite + React + TypeScript, shared JS core

- Status: accepted
- Date: 2026-10-29
- Arc: 0004-flow-viewer

## Context
We want a local SPA for reviewing integration flows (arc 0004). It has to read exports from the repo,
update when files change (often edited by agents), and save review notes back into the repo. The YAML
parsing, step-id rules and consistency checks already exist in `tools/iview` and must not be duplicated.

## Decision
- **Vite dev server with a small server plugin** (`tools/viewer/server/`) exposing `/api/*` for:
  listing exports, reading YAML, reading/writing review notes, and identifying the reviewer.
  Live reload uses Vite's own websocket (custom HMR events) and file watcher, so no extra server is needed.
- **React + TypeScript** for the UI. React is chosen for ecosystem size and how fluently agents write it.
- **Shared core in plain JS ESM with JSDoc** (`tools/core/`): parsing, model, checks, input rendering.
  It is browser-safe (no `node:` imports). `iview` (Node) and the viewer (browser) both import it.
  It stays JS so `iview` keeps running with plain `node`, without a build step or type stripping.
  The viewer adds TypeScript types for the model in `tools/viewer/src/types.ts`.
- **Review notes live in a sidecar file**, `<export>.review.yaml`, next to the export. They are
  plain YAML that humans and agents can read and edit, and git versions them. Notes anchor to
  `flow name + step id`.
- **One root `package.json`** for all tools (no workspaces) until that becomes painful.

## Alternatives considered
- **Plain static HTML page**: no build step, but it can't list files, write notes, or watch files.
- **Separate Express/Fastify server**: more moving parts than a Vite plugin, for the same features.
- **Core in TypeScript**: nicer types, but `iview` would need a build step or Node's type stripping
  (default only from Node 23.6).
- **Graph libraries (React Flow, ELK)**: the low-code flow is a tree (sequence, branches, loops), not an
  arbitrary graph, so a nested-flexbox layout reproduces the designer with no layout engine.
- **Notes inside the export YAML**: Prismatic would reject or drop them on import, and it would pollute diffs.

## Consequences
- Node ≥ 20.19 or ≥ 22.12 is required (Vite 8).
- The viewer is a dev-time tool (`npm run viewer`). `vite build` output is static and has no notes or file API.
- Renaming a step orphans its notes. The viewer must show orphaned notes, not drop them.
