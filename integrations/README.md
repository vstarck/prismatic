# integrations

Versioned integration definitions. Each integration gets its own folder:

```
integrations/
└── <slug>/
    ├── integration.yaml   # exactly what `prism integrations:export` produced (then normalized, if a normalizer exists)
    ├── README.md          # purpose, Prismatic integration ID, flows overview, known quirks
    └── fixtures/          # sanitized sample payloads/config for local testing (arc 0003)
```

## Rules

- **Review every export for secrets before committing.** Look at config var `defaultValue`s
  and connection fields. Replace real values with placeholders and note that in the README.
- Record the Prismatic integration ID (`SW5…`) and the stack/region in the folder's README.
- Commit exports as-is first, then make edits in separate commits, so diffs show intent.
- Before any `--replace` import, the current remote version must be exported and committed here.
