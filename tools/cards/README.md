# cards

Generates **component cards** in `docs/prismatic/components/`: one Markdown file per Prismatic component our
integrations use (or plan to use), as the YAML-authoring reference for humans and agents.

```bash
npm run cards              # regenerate after adding or refreshing an export
npm run cards -- --check   # exit 1 if any card is stale (writes nothing)
```

Requires the docs dump (`npm run docs:fetch`).

## What a card contains

| Part | Source | Editable? |
|---|---|---|
| Component key, versions in use, files, connections, data sources | our exports (via `tools/core`) | no (generated) |
| Per used action: docs name and description | docs dump (via `tools/pdocs`) | no |
| Per input: YAML key, docs label, types seen, example | exports + dump. ✅ seen in an export · ⚠️ seen, label unmatched · ≈ label inferred · ❓ docs label only (UNVERIFIED) | no |
| How other steps read the results (`<step>.results.data…`) | exports | no |
| Example step (smallest one; loops and branches collapsed) | exports | no |
| Other actions from the docs (keys + labels, input keys UNVERIFIED) | dump | no |
| **Notes**: behavior, gotchas, decisions, sources | humans and agents | **yes**, everything after `<!-- GENERATED:END -->` |

Also generated: `README.md` (index) and `_observed.json` (evidence: action → input key → export files).

## Evidence rules in `iview check`

`iview check` reads `_observed.json` and, **for files that are not reference exports** (hand-authored or new YAML),
warns about:
- `unverified-action`: the component/action isn't used in any reference export, so its input keys are unknown.
- `unverified-input-key`: the action is known, but this input key was never seen in an export.

That catches guessed YAML keys (e.g. writing `loopNTimes` with an invented input name) before Prismatic does.

## Config: `tools/cards/config.json`

| Key | Meaning |
|---|---|
| `sources` | Folders scanned for exports (`*.yaml`, excluding `*.review.yaml` and `fixtures/`) |
| `exclude` | Files that are **not evidence**, with a reason. Hand-authored YAML belongs here until it has been imported and re-exported |
| `extra` | Components to card even though no export uses them yet (docs-only cards) |
| `outDir`, `dump` | Output folder and docs dump path |

## Workflow

1. New or refreshed export → commit it → `npm run cards` → review the card diffs. They show exactly what we
   learned (new keys, versions, actions) → commit.
2. Hand-authored YAML → add it to `exclude` until it has been round-tripped through Prismatic.
3. Learned something about a component's behavior → write it in that card's **Notes**, with a source.
