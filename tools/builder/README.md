# builder

The one channel from a Prismatic custom component's source to a Prismatic org: it builds the component,
runs the technical, security and data-visibility checks, shows the surface diff, and publishes.
It knows nothing about any particular component: everything specific lives in `components/<key>/`.
Design and rationale: [DESIGN.md](DESIGN.md). Plan: [PLAN.md](PLAN.md). Arc: `arc/0006-component-builder.md`.

```bash
npm install                                   # once, at repo root (Node from .nvmrc)
npm run builder -- --help
npm run builder -- check acme                 # build + all checks, no Prismatic call
npm run builder -- check acme --json          # same, machine-readable
npm run builder -- surface acme               # what the component would ship
npm run builder -- surface acme --org dev     # diff of that against published/dev.json
npm run builder -- status acme                # record vs live version, every org (--org dev: only dev)
npm run builder -- publish acme --org dev --confirm dev
```

## Commands

| Command | Does | Writes |
|---|---|---|
| `check <key>` | Source scripts, staged build, every check. No Prismatic call | `.tmp/builder/<key>/` only |
| `surface <key> [--org N]` | The shipped actions, data sources, triggers and connections, with input keys, types and required flags. With `--org N`: the diff against `published/<N>.json` (`+` added, `-` removed, `~` changed, `!` breaking; `no changes` when equal), exit 1 on a breaking change | `.tmp/builder/<key>/` only |
| `status <key> [--org N]` | Per org (every org in `builder.json`, or only `N`): the record (version, component commit, date, signature) and the live version (`prism components list`), flagged `MISMATCH` when the versions differ. No surface diff (use `surface --org`) and no live signature | nothing |
| `publish <key> --org N --confirm N` | Runs `check`, then the surface diff, then `prism components publish` | `components/<key>/published/<org>.json` |

Options: `--org N` (surface, status, publish), `--confirm N` and `--allow-breaking` (publish only; `--confirm` must
equal `--org` and is the only way to publish), `--json` (all). An option a command does not take is a usage error (exit 2).
Exit codes: `0` ok, `1` a check failed, `2` usage or internal error. Output is deterministic and never holds a
secret or personal value: findings carry stage, rule, item, file and line only.

`publish` is the only command that writes to Prismatic. It calls `prism components publish` with `--profile`,
`--comment`, `--commit-hash`, `--yes` and `--skip-on-signature-match`. It never passes `--include-source`. Breaking
surface changes stop it unless `--allow-breaking` is given.

prism is this repo's devDependency, pinned to an exact version (`package.json`; a test checks the installed copy
matches), and runs on this repo's Node. Every call adds `--no-agent --format json`: prism 11 switches to an agent
output format inside AI tools (it detects `CLAUDECODE`, `CODEX`, …) that ignores `--output`, so the builder would
otherwise parse different output in a terminal and in an agent. Read commands add `--read-only`.

Everything the builder generates goes to `.tmp/builder/<key>/` (git-ignored). The builder itself never writes into
the component's source folder. The component's own toolchain, run by `check` (`npm run lint`, `typecheck`, `test`),
may write its usual caches under the component's `node_modules/`; that is the component's doing, not the builder's.

The builder itself runs on this repo's Node: every command except `--help` first checks the running Node against
`package.json` `engines.node` and exits `2` (`run: nvm use`) when it is outside, before anything runs. Ranges are
space-separated comparators (`>=26.13.0 <27`), read as npm reads them.

Requirement: probes run on the component's Node (its `.nvmrc`) with nock 15, so that Node must be **22.20 or later**.
The component's Node is resolved with bash nvm (`$NVM_DIR`, default `~/.nvm`), whatever Node runs the builder itself
(e.g. nvm.fish): install the component's version there.

## Files per component

```
components/<key>/
  builder.json                         config (below)
  probes/<kind>.<itemKey>.json         one probe file per shipped item (kind: action, dataSource, trigger)
  published/<org>.json                 snapshot of what is live in that org (written by publish)
  allow.json                           optional: scanner allow list (emails, domains), tools/secrets/allow.json format
```

### builder.json

```json
{
  "source": "../component-acme",
  "orgs": { "dev": { "profile": "acme-dev" } },
  "surface": { "actions": ["ping"], "dataSources": [], "triggers": [] },
  "hooks": ["hooks/pre.mjs"],
  "allow": [{ "rule": "dist:phone", "item": "...", "reason": "why this finding is a false positive" }]
}
```

- `source` (required): path to the component's folder, relative to the repo root. It needs a `package.json` with
  `lint`, `typecheck` and `test` scripts and a `.nvmrc`; the scripts run on that Node, resolved with nvm.
- `orgs`: org name to `prism` profile. An org name is a plain identifier. May be empty until an org is chosen.
- `surface`: the keys of the actions, data sources and triggers to ship. Everything else is left out of the bundle.
  An unknown key, a duplicate, or an empty surface is a finding.
- `hooks`: optional modules, relative to `components/<key>/`, whose default export transforms the filtered definition.
- `allow`: findings that are accepted, matched by `rule` and `item`, each with a written `reason`.

### Allowing a finding

| Finding | How to allow it |
|---|---|
| `source:*`, `dist:*` (scanner) | `builder.json` `allow`. Each hit's item is `<file>#<scannerRule>#<hash>` (8 hex of a sha256 of the line holding the hit, never the value; it survives edits elsewhere in the file): copy it from `check --json` to allow that one hit, or give `<file>#<scannerRule>` to allow every hit of that rule in that file. Example: `{ "rule": "dist:phone", "item": "index.js#phone", "reason": "..." }` |
| `source:email`, `dist:email`, `metadata-pii` for an email or domain | Also `components/<key>/allow.json` (`{ "emails": [...], "domains": [...] }`, the `tools/secrets/allow.json` format): the scanner then does not report it at all. Applies to the source, bundle and metadata scans |
| Every other rule | `builder.json` `allow` with the finding's `rule` and `item` |

A malformed `allow.json` is a usage error (exit 2).

### Probe files

A probe runs a shipped item against its staged bundle with the network disabled. HTTP is answered from the file.
Every connection field of type `password` holds a unique credential canary, and `{{PII}}` is replaced by a unique
personal-data canary, in inputs, payload, connection values and response bodies.

```json
{
  "connection": { "key": "acmeApiKey", "values": { "baseUrl": "https://api.example.test" } },
  "cases": [
    {
      "name": "found",
      "expect": "success",
      "inputs": { "id": "t_1" },
      "http": [{ "method": "GET", "url": "https://api.example.test/things/t_1", "status": 200, "body": { "id": "t_1", "owner": "{{PII}}" } }]
    },
    {
      "name": "not found",
      "expect": "error",
      "inputs": { "id": "t_2" },
      "http": [{ "method": "GET", "url": "https://api.example.test/things/t_2", "status": 404, "body": { "error": "no thing for {{PII}}" } }]
    }
  ]
}
```

- `connection` (needed when the item takes one): the connection `key` and non-secret `values`; defaults fill the rest.
- `cases`: at least one `success` and one `error` case. Each has `name`, `expect`, `inputs`, optional `payload`
  and `http` (`method`, absolute `url` with query string, `status`, `body`). A request no entry matches, or an entry never
  requested, is a finding.
- Every case runs twice: with Spectral's debug mode off, then on (and the item's boolean `debug` input, if any).
- `prepare` (triggers only, optional): a module path relative to `components/<key>/`, inside it. Its default export
  `({ payload, inputs, connectionFields }) => payload` runs in the probe child before `perform` (after the `{{PII}}`
  substitution), so a case can sign its payload with the canary credential. A hook that throws is `probe-crashed`
  ("prepare hook failed", without the hook's message).
- Every shipped item needs a probe file.

## Rules

Each finding is one rule on one item (`action:<key>`, `dataSource:<key>`, `trigger:<key>`, `connection:<key>`,
inputs as `action:<key>.input:<inputKey>`). Stages run in order: source, build, technical, security, declarations,
metadata, probes (the last three report rules of the `visibility` stage). A source or build failure stops the run.

| Rule | Meaning |
|---|---|
| `missing-script`, `script-failed` | A required source script (`lint`, `typecheck`, `test`) is absent or failed |
| `build-failed` | The staged tsdown build failed |
| `missing-key`, `component-key-mismatch` | The definition has no `key`, or it differs from the `components/<key>/` folder name |
| `unknown-surface-key`, `duplicate-surface-key`, `empty-surface`, `unlisted-item-shipped` | The surface list does not match the definition |
| `missing-label`, `missing-description`, `icon-missing`, `icon-not-png`, `icon-path-outside-dist` | Incomplete component metadata or icon |
| `source:*`, `dist:*` | The secret and personal-data scanner found something in the source or the shipped bundle (`*` is the scanner rule) |
| `source:scan-failed` | git could not list the component files, or the listing lacks `package.json` (an ignored or foreign folder): the source was not scanned |
| `dist-extra-file` | `dist/` holds a file other than `index.js` and the declared icons |
| `secret-not-password` | A secret-looking connection or action input is not `type: "password"` |
| `metadata-secret`, `metadata-pii` | Published metadata (the component display, every field of each item and each input, e.g. labels, comments, defaults, placeholders, `examplePayload`) holds a credential or personal data |
| `probe-missing`, `probe-invalid`, `probe-incomplete` | No probe file, a malformed one, or no success or no error case |
| `probe-crashed`, `probe-unexpected-outcome`, `probe-unmatched-http` | The run crashed, ended differently from `expect`, or did not match its `http` entries |
| `credential-in-result`, `-logs`, `-console`, `-error` | A connection credential reached the result, logs, console output or an error message |
| `pii-in-logs`, `pii-in-console`, `pii-in-error` | Personal data reached the logs, console output or an error message (it may appear in a step result) |
| `check-crashed` | A check threw; the tool failed, not necessarily the component |

Breaking surface changes (publish) are: a removed action, data source, trigger or connection; a removed or renamed input;
an input that became required; an input whose type changed.
Fixing a failing component is component work, in the component's own repo and arc.

## Tests

`npm test` runs `tools/builder/test/*.test.mjs` against `fixtures/` (an invented component `acme`; fixtures are sanitized).
The agnostic test fails if any file here names a consumer that has a `components/<key>/builder.json`.
