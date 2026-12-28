# drift

Does an integration's draft in Prismatic still match our last import? A replace-import overwrites the draft, so an edit
made in the designer since our last import (by us or by DealHub's developers) would be lost. Run this first; it fails on
any difference.

```bash
npm run rillet:drift                       # Rillet in DealHub - EU - Dev, against integrations/rillet/rillet-export.yml
node tools/drift/drift.mjs --help
node tools/drift/drift.mjs --baseline <file> --integration <id> --profile <name> [--write-draft <file>] [--json]
node tools/drift/drift.mjs --baseline <file> --draft <file>      # a draft already exported
```

| Exit | Meaning                                                                       |
| ---- | ----------------------------------------------------------------------------- |
| 0    | no drift: the import may go ahead                                             |
| 1    | drift: the listed paths changed in Prismatic. Don't import; bring them home first |
| 2    | usage error, prism failure (e.g. not logged in), unreadable file              |

- **Baseline:** the draft as it was right after our last release, exported and committed then (Rillet:
  `integrations/rillet/rillet-export.yml`). Right after a replace-import, run it with `--baseline` set to the imported
  file to check the import landed.
- **Compared by meaning,** not text: YAML line folding doesn't count. Arrays by position, so an added step also shows
  the steps after it.
- **Paths, not values:** `~ flows[0 "Invoice Posted"].steps[8 "Find Invoice"].action.component.version` (`~` changed,
  `+` only in the draft, `-` only in the baseline). Values can be config var defaults, code or connection inputs.
- **Always ignored:** `configuration.instance.version`, the designer's test configuration reference, which Prismatic
  moves on its own. It is reported with both values: the new one is what `build-yaml.mjs` must follow.
- **Read-only:** `prism integrations export --read-only` through the pinned CLI (`tools/builder/lib/prism.mjs`).
  `--write-draft` saves the export (drift or not): after a publish it is the next baseline to commit, on exit 1 the file to inspect.
