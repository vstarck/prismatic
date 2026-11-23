# integrations

Versioned integration definitions. Each integration gets its own folder:

```
integrations/
└── <slug>/
    ├── integration.yaml   # exactly what `prism integrations:export` produced (then normalized, if a normalizer exists)
    ├── TARGET.md          # what and why: scope, mapping, decisions (docs/templates/integration-target.md)
    ├── README.md          # purpose, Prismatic integration ID, flows overview, known quirks
    └── fixtures/          # sanitized sample payloads/config for local testing (arc 0003)
```

## Index

| Integration | Status |
|---|---|
| [fizzbuzz](fizzbuzz/README.md) | Hand-authored reference (loop + code steps). Not yet imported |
| [rillet](rillet/TARGET.md) | DealHub ⇄ Rillet. **Target doc draft only** (arc 0005) |
| [rillet-dev](rillet-dev/README.md) | **Dev only.** "DEV – Rillet": health check, plus the invoice and account flows under construction (steps in `rillet/steps/`) |
| [rillet-webhook-capture](rillet-webhook-capture/README.md) | **Scratch** (arc 0007): captures one Rillet webhook delivery in DealHub DEV. Delete after the spike |

## Rules

- **Review every export for secrets before committing.** Look at config var `defaultValue`s
  and connection fields. Replace real values with placeholders and note that in the README.
- Record the Prismatic integration ID (`SW5…`) and the stack/region in the folder's README.
- Commit exports as-is first, then make edits in separate commits, so diffs show intent.
- Before any `--replace` import, the current remote version must be exported and committed here.
