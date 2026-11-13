# secrets

Finds credentials and personal data before they reach git. Values are never printed: findings
show the file, line, rule and length only.

```bash
npm run secrets                              # working tree: tracked + untracked (not ignored) files
node tools/secrets/secrets.mjs --staged      # what is staged (the pre-commit hook runs this)
node tools/secrets/secrets.mjs --history     # every file version in every commit: run before the first push
node tools/secrets/secrets.mjs --json
```

Exit codes: `0` clean, `1` findings, `2` usage or git error.

## Pre-commit hook

`npm install` runs `prepare`, which points this repo's `core.hooksPath` at `.githooks/` (versioned).
`.githooks/pre-commit` runs `--staged` and blocks the commit on any finding. Run `npm run hooks` to
install it by hand. It won't replace a different `core.hooksPath` without `--force`.

`git commit --no-verify` skips the hook. Use it only for a confirmed false positive you can't mark (see
below), never to push a real finding through.

## What it detects

Rules live in `tools/core/secrets.mjs` (shared with `iview check`, the Flow Viewer and the cards):

| Rule | Catches |
|---|---|
| `private-key` | PEM private key blocks (header plus body, also JSON-escaped) |
| `aws-access-key`, `github-token`, `slack-token`, `sendgrid-key`, `stripe-key`, `google-api-key`, `jwt` | Well-known token formats |
| `auth-header` | `Bearer` / `Basic` / `Token` followed by a token |
| `url-credentials` | `scheme://user:password@host` |
| `webhook-url` | Prismatic trigger URLs (`hooks[.<region>].prismatic.io/trigger/<token>`): anyone with one can run the flow |
| `assigned-secret` | `apiKey = "…"`, `"client_secret": "…"`, `password: '…'` (quoted literal) |
| `credential-field`, `high-entropy` | Exports only: connection inputs with a non-placeholder value |
| `email` | Email addresses outside reserved domains (personal data) |
| `phone` | Phone numbers: `+CC …`, or North American `(NXX) NXX-XXXX` / `NXX-NXX-XXXX` (personal data). Fictional 555-0100…0199 is skipped |
| `iban` | IBANs with a valid mod-97 checksum (personal data) |

Placeholders are ignored: `UPPER_SNAKE`, `<…>`, `{{…}}`, `${…}`, and values containing
`example` / `your_` / `xxxxx`. So are reserved domains (`example.com`, `*.test`, `*.invalid`, `localhost`).

## False positives

- Add `secret-scan: allow` on the line (in a comment).
- Or add the email, domain or path to `tools/secrets/allow.json`.

In tests, assemble fake credentials at runtime (`['Bear', 'er ', '…'].join('')`) so test files pass
the scan too.

## Limits

- It uses patterns plus a heuristic, so it is not complete. Review exports by eye too (`iview vars`, `iview check`).
- Binary files (PNG, …) are skipped. Screenshots can show data: look at them.
- `--history` reports the blob. Find the commits with `git log --all --find-object=<blob>`, then rewrite
  them before pushing. If the credential ever left your machine, rotate it.
