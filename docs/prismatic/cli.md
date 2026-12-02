# `prism` CLI cheat sheet (low-code workflow)

Commands, flags and risk levels for exporting, editing, importing, testing and deploying low-code integrations with `prism`.

> Condensed from Prismatic docs (llms-full.txt, updated October 2026).

Legend: 🟢 read-only · 🟡 creates or changes things · 🔴 destructive or overwrites.

## Safety rules (from `AGENTS.md`)

- **Never run 🔴 without explicit human approval.** This covers `integrations import ... --replace`,
  every `delete`, and anything that targets a production or customer instance.
- **Back up before replace.** Before any import that overwrites an integration, export the current
  version and commit it first.
- Review every export for secrets (config var `defaultValue`s) before committing.
- For exploration, add the global `--read-only` flag ("Reject commands that can modify state"). Don't
  pass `--yes` ("Approve non-interactive confirmation prompts") unless a human approved the action.

Source: `AGENTS.md`; <https://prismatic.io/docs/cli/prism>

## Install, syntax and global flags

```bash
npm install -g @prismatic-io/prism@11   # pin the major version in CI/CD
prism --help                            # topics; `prism COMMAND --help` for subcommands and flags
prism autocomplete                      # shell completion instructions
```

- The docs use two syntaxes interchangeably: `prism integrations list` (the reference and newer
  pages) and `prism integrations:list` (older pages). This sheet uses the space form.
- The reference uses kebab-case flags such as `--integration-id` and `--external-id`. Older pages and
  some reference examples use camelCase (`--integrationId`, `--executionId`, `--externalId`). See
  Discrepancies.
- Global flags on every command:

| Flag | Meaning |
|---|---|
| `--profile <name>` | Use a saved auth profile |
| `--read-only` | Reject commands that can modify state |
| `--agent` | "Force structured output optimized for AI agents" |
| `--quiet` | Reduce helpful notes and text |
| `--print-requests` | Print every GraphQL request issued (useful for learning the API) |
| `--yes` | Approve non-interactive confirmation prompts |

Source: <https://prismatic.io/docs/cli.md>; <https://prismatic.io/docs/cli/prism>

## Authentication, profiles, tenants, regions

| Command | Risk | Notes |
|---|---|---|
| `prism login [--force] [--url] [--tenant-id <id>]` | 🟡 | Opens a browser. `--url` prints the challenge URL instead of opening a browser. `--force` re-authenticates. |
| `prism login --profile eu` | 🟡 | Creates or updates a named profile (endpoint, tenant, credentials). |
| `prism login switch [--tenant-id <id>]` | 🟡 | Switches tenant within a region. Prompts if `--tenant-id` is omitted. |
| `prism me` | 🟢 | Shows name, org, **Endpoint URL** and **Profile**. Run it before anything risky. |
| `prism me token [--type access\|refresh]` | 🟢 | Prints a token. The refresh token never expires, so treat it as a secret. |
| `prism me token revoke` | 🔴 | Revokes **all** refresh tokens for your user, which breaks CI. |
| `prism profiles list` / `prism profiles use <name>` / `prism profiles delete <name>` | 🟢 / 🟡 / 🔴 | List profiles, set the default, or delete one. |
| `prism logout [--browser]` | 🟡 | Clears the token. `--browser` also ends the browser session. |

Precedence: the `--profile` flag beats `PRISM_PROFILE`, which beats the saved default. `PRISM_ACCESS_TOKEN`
and `PRISM_REFRESH_TOKEN` override profile credentials. When either is set, the endpoint and tenant come
from `PRISMATIC_URL` and `PRISMATIC_TENANT_ID`.

The default is US Commercial. Regional `PRISMATIC_URL`s:

| Region | URL |
|---|---|
| US Commercial (Ohio) | `https://app.prismatic.io` |
| US GovCloud | `https://app.us-gov-west-1.prismatic.io` |
| Europe (Ireland) | `https://app.eu-west-1.prismatic.io` |
| Europe (London) | `https://app.eu-west-2.prismatic.io` |
| Canada (Central) | `https://app.ca-central-1.prismatic.io` |
| Australia (Sydney) | `https://app.ap-southeast-2.prismatic.io` |
| Africa (Cape Town) | `https://app.af-south-1.prismatic.io` |

A white-labeled domain also works as `PRISMATIC_URL`.

Source: <https://prismatic.io/docs/cli.md>; <https://prismatic.io/docs/configure-prismatic/deployment-regions>; <https://prismatic.io/docs/cli/prism>

## Listing, filtering and output formats

Every `list`-style command (`integrations list`, `integrations versions`, `integrations flows list`,
`instances list`, `customers list`, `components list`, `executions list`, `logs list`, and others)
accepts these flags:

| Flag | Meaning |
|---|---|
| `--extended`, `-x` | Extra columns, **including IDs** (IDs are hidden by default) |
| `--columns "id,name"` | Only these columns |
| `--filter 'name=^Acme$'` | Regex filter on a property. Prefix the key with `-` to invert. |
| `--output csv\|json\|yaml` (`--csv` alias) | Machine-readable output |
| `--no-header` / `--no-truncate` | Hide headers / show full values |
| `--sort <prop>` | Sort; comma-separated for multiple keys; `-` prefix for descending |
| `--first <n>` / `--after <cursor>` / `--all` | Paging. `--all` fetches every page. Not on every list command (`integrations versions` lacks them). |

`--filter` is a regex, so anchor it with `^…$`.

Scripting pattern (bash):

```bash
CUSTOMER_ID=$(prism customers list --columns id --filter 'Name=^FTL Rockets$' --no-header)
INTEGRATION_ID=$(prism integrations list --columns id --filter 'name=^Acme$' --no-header)
VERSION_ID=$(prism integrations versions ${INTEGRATION_ID} --columns id --latest-available --no-header)
prism instances create --customer ${CUSTOMER_ID} --integration ${VERSION_ID} \
  --name 'Acme ERP' --description 'Sync data with Acme ERP'
```

**Headless/CI:** run `prism login` on a machine with a browser, then run `prism me token --type refresh`.
On CI, set `PRISM_REFRESH_TOKEN`, plus `PRISMATIC_URL` for non-US regions and `PRISMATIC_TENANT_ID` for
multi-tenant users. Use one token, URL and tenant per environment. `Error: spawn xdg-open ENOENT` means a
headless `prism login`; use the refresh token instead.

Source: llms-full #102 Listing Resources with Prism CLI; <https://prismatic.io/docs/cli/bash-scripting.md>; <https://prismatic.io/docs/get-started/build-integrations/configure-git-repository>; llms-full #104 Troubleshooting and FAQ

## Integrations

| Command | Risk | Notes |
|---|---|---|
| `prism integrations list [--search <text>] [--customer <id>] [--org-only] [--show-all-versions]` | 🟢 | Add `-x` to get `SW5…` IDs. The ID is also in the designer URL. |
| `prism integrations versions <id> [--latest-available]` | 🟢 | Version IDs, for instances and marketplace commands. |
| `prism integrations export <id> > file.yaml` | 🟢 | Writes YAML to stdout. **prism 11 (observed 2026-12-01):** the output is `definition: "<the YAML as one string>"`; take `.definition` before comparing or committing. |
| `prism integrations export <id> --latest-components` | 🟢 | Uses the latest component versions on import, for cross-region moves where component versions differ. |
| `prism integrations export <id> --version <n>` | 🟢 | "Define the definition version to export." UNVERIFIED whether this means the YAML `definitionVersion` or an integration version number. |
| `prism integrations validate-yaml <path\|->` | 🟢 | Validates YAML **without importing**. `-` reads stdin. Run it before every import. |
| `prism integrations import --path ./file.yaml` | 🟡 | With no `--integration-id`, creates a **new** integration and returns its ID. |
| `prism integrations import --path ./file.yaml --integration-id <id>` | 🟡/🔴 | Targets an existing integration. See Discrepancies; treat it as 🔴 (overwrites the draft) until verified. Back up first. |
| `prism integrations import --integration-id <id> --replace [--path …]` | 🔴 | "allows replacing an existing integration regardless of code-native status. Requires integrationId." **Export and commit first.** |
| `prism integrations open <id>` | 🟢 | Opens the designer in a browser. |
| `prism integrations publish <id> --comment "…" [--commit-hash … --commit-url … --repo-url … --pull-request-url …]` | 🟡 | Publishes a new version and returns an **integration version ID**. Waits by default; `--no-wait` / `--wait-timeout`. |
| `--yes` (prism 11) | — | **Observed 2026-12-02:** `integrations import` and `integrations publish` stop with `CONFIRMATION_REQUIRED` ("This command can modify state. Approve with --yes") unless `--yes` is passed. `graphql query` takes `--format json` for JSON; `--output json` still printed TOON. |
| `prism integrations available <versionId> --available` | 🟡 | Marks a version available or unavailable. |
| `prism integrations marketplace <versionId> --available [--[no-]deployable] [--allow-multiple-instances] [--overview "…"]` | 🟡 | Lists the version in the embedded marketplace. Customer-visible. |
| `prism integrations update <id> [--name] [--description] [--customer] [--test-config-vars '<json>']` | 🟡 | `--test-config-vars` sets the test instance's config vars (JSON). |
| `prism integrations set-debug <true\|false> [--integration-id <id>]` | 🟡 | Debug mode on the integration's test instance. |
| `prism integrations create --name … --description …` / `fork <parent> --name … --description …` | 🟡 | Creates an empty integration or a copy. |
| `prism integrations convert <id> [--registry-prefix <p>] [--registry-url <u>] [--include-comments]` | 🟡 | Low-code to code-native project. A one-way migration. |
| `prism integrations delete <id>` | 🔴 | Deletes the integration. |

Import's other flags: `--icon-path <png>`, `--open` (opens the designer), `--test-api-key flowName="KEY"`
(repeatable), `--[no-]wait` and `--wait-timeout` (wait for the test instance to be ready).

YAML import matches flows and config vars **by name**. A renamed flow or config var is deleted and
recreated unless you add a `renameAttributes` block. Deleting and recreating changes webhook URLs and
wipes customers' config, OAuth included. See `docs/prismatic/yaml-format.md`.

Source: <https://prismatic.io/docs/cli/prism>; <https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions.md>; <https://prismatic.io/docs/integrations/code-native/get-started/convert-low-code-code-native.md>

## Testing flows

| Command | Risk | Notes |
|---|---|---|
| `prism integrations flows list <integrationId>` | 🟢 | Flow names and IDs (`-x`). |
| `prism integrations flows test --integration-id <id> --flow-name "<name>" [--payload file] [--payload-content-type …] [--tail-logs] [--tail-results] [--timeout <s>]` | 🟡 | Runs a test execution on the integration's **test instance**. |
| `prism integrations flows listen --integration-id <id> [--flow-id\|--flow-name] [--output dir] [--timeout s]` | 🟡 | Puts the test instance in listening mode and saves webhook payloads to `./payloads/payload-<executionid>-<timestamp>.json`. `--reset` turns listening mode off. |

More `flows test` flags: `--flow-id` (preferred) or `--flow-url`, `--sync` (forces synchronous),
`--debug`, `--api-key` (secured endpoints), `--result-file` (appends JSON Lines), `--jsonl`.
`--cni-auto-end` "DOES NOT WORK FOR LOW-CODE FLOWS". `--timeout` works for both low-code and code-native.

Loop: run `flows listen` to capture a real payload. Then run
`flows test --payload ./payloads/… --tail-logs --tail-results`.

Source: <https://prismatic.io/docs/cli/prism>; <https://prismatic.io/docs/integrations/code-native/testing>

## Instances

| Command | Risk | Notes |
|---|---|---|
| `prism instances list [--customer <id>] [--integration <id>]` | 🟢 | Add `-x` for IDs. |
| `prism instances config-vars list <instanceId>` | 🟢 | Config vars on an instance. |
| `prism instances flow-configs list <instanceId>` | 🟢 | Flow config IDs, which `flow-configs test` needs. |
| `prism instances create --name … --integration <versionId> --customer <id> [--description] [--config-vars '<json>'] [--label …]` | 🟡 | `--config-vars` is a JSON array like `[{"key":"My Endpoint","value":"…"},{"key":"Acme Basic Auth","values":"${CREDENTIALS}"}]`. Credentials must be escaped. |
| `prism instances update <id> [--version <versionId>] [--deploy] [--name] [--description] [--label]` | 🟡/🔴 | Moves an instance to a new integration version. 🔴 if it's a customer or production instance. |
| `prism instances deploy <id> [--force]` | 🟡/🔴 | Deploys. `--force` overrides "certain conditions" that would normally block it. |
| `prism instances enable <id>` / `disable <id>` | 🟡/🔴 | Disabling a live customer instance stops its integrations: 🔴. |
| `prism instances flow-configs test <flowConfigId> [--payload '<json>'] [--content-type …] [--tail]` | 🟡/🔴 | Runs a **real instance's** flow. 🔴 on customer instances. |
| `prism instances delete <id>` | 🔴 | |

There is no `instances config-vars set`. Config vars go in at `create --config-vars`. For test
instances, use `integrations update --test-config-vars`.

Source: <https://prismatic.io/docs/cli/prism>; <https://prismatic.io/docs/cli/bash-scripting.md>

## Executions and logs (all 🟢)

| Command | Notes |
|---|---|
| `prism executions list [--since 7d] [--until …] [--instance\|--customer\|--integration\|--flow <id>] [--status error] [--result …] [--invoke-type webhook] [--error <text>] [--payload key=value] [--where key~text] [--order-by durationMs] [--no-desc] [--include-tests]` | Default window is 24 h. **Test executions are hidden unless you pass `--include-tests`.** |
| `prism executions count [same filters]` | Count only. |
| `prism executions fields [--search order] [--instance <id>]` | Discovers filterable fields, including trigger-payload keys. Default window is 14 d. |
| `prism executions get <executionId>` | Outcome, timing, lineage, trigger payload, and a step summary. |
| `prism executions steps <executionId> [--failed]` | The steps that ran. |
| `prism executions logs <executionId> [--severity error] [--direction desc] [--step <name>] [--message <text>]` | One execution's logs. |
| `prism executions step-result get --execution-id <id> --step-name "<name>" [--output-path file]` | A step's output, for tests or instances. |
| `prism logs list [--since 6h] [--severity error] [--instance <id>] [--execution <id>] [--type connection] [--message <text>] [--include-tests]` | Logs across executions. Default window is **1 h**. |

`--where` operators: `=`, `!=`, `~` (contains), `^=` (prefix), `>=`, `<=`, `=null`, `'key in a,b'`.
They are repeatable. `--payload` and `--step` are "modern API only".

Source: <https://prismatic.io/docs/cli/prism>

## Customers, components and other commands

| Command | Risk | Notes |
|---|---|---|
| `prism customers list` | 🟢 | Add `-x` for IDs. |
| `prism customers create --name … [--external-id …] [--description …] [--label …]` | 🟡 | |
| `prism customers update …` | 🟡 | |
| `prism customers delete <id>` | 🔴 | |
| `prism components list [--search <text>] [--fulltext <text>] [--public\|--private] [--has-triggers] [--has-connections] [--show-all-versions]` | 🟢 | Component keys for YAML. Add `-x` for IDs. |
| `prism components actions list` / `triggers list` / `connections list` / `data-sources list` | 🟢 | Per-component details. Flags not checked for this sheet. |
| `prism organization connections list [--managed-by org\|customer]` | 🟢 | Integration-agnostic connections. |
| `prism graphql query '<q>' [--file] [--variables '<json>'] [--output json\|yaml\|table] [--data-path a.b]` | 🟡/🔴 | Arbitrary GraphQL. Read-only for queries, but a mutation can do anything. |
| Component authoring: `components init`, `publish`, `dev run`, `dev test`, `delete` | 🟡/🔴 | Out of scope. See the reference. |

Source: <https://prismatic.io/docs/cli/prism>; <https://prismatic.io/docs/cli.md>

## Typical YAML export, edit, import loop

```bash
prism me                                                   # right tenant/region?
prism integrations list -x --filter 'name=^Acme$'          # get SW5… ID
prism integrations export SW5… > integrations/acme/acme.yaml
git add -p && git commit -m "chore: back up acme before edit"   # backup BEFORE any overwrite
# … edit, then: node tools/iview/iview.mjs check integrations/acme/acme.yaml
prism integrations validate-yaml integrations/acme/acme.yaml
prism integrations import --path integrations/acme/acme.yaml   # 🟡 new copy (safe sandbox)
#   or, with human approval: --integration-id SW5… [--replace]    # 🔴
prism integrations flows test --integration-id SW5… --flow-name "…" --tail-logs --tail-results
prism executions list --integration SW5… --include-tests --since 1h
prism integrations publish SW5… --comment "…" --commit-hash $(git rev-parse HEAD)
```

Source: <https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions.md>; <https://prismatic.io/docs/cli/prism>

## Discrepancies and open questions

1. **`import --integration-id` without `--replace`** (UNVERIFIED, partly resolved). The reference
   describes `--replace` as allowing replacement "regardless of code-native status", and it "Requires
   integrationId". The convert page says a safeguard against overwriting a **low-code** integration
   with a **code-native** one makes import create a new integration by default. Together these imply:
   `--integration-id` alone updates an existing integration of the **same** type (low-code to
   low-code), and `--replace` is only needed to cross the low-code/code-native boundary. Neither page
   says this outright. Verify on a sandbox integration, and meanwhile treat it as overwriting (back up
   first).
2. **Flag spelling.** The old cheat sheet and the convert page use `--integrationId` and
   `--registryPrefix`. The reference uses `--integration-id` and `--registry-prefix`. Reference examples
   also mix in camelCase (`--orderBy`, `--executionId`, `--stepName`, `--externalId`, `--hasTriggers`).
   UNVERIFIED whether camelCase aliases still work, so use kebab-case.
3. **Shorthands.** The code-native testing page uses `flows:test -u=<url> -p=<file>`. The reference
   lists no shorthands for `flows test`. Use `--flow-url` and `--payload`.
4. **`integrations export --version <number>`**: unclear whether it means the YAML `definitionVersion`
   or an integration version. UNVERIFIED.
5. **Prompts.** `--yes` "Approve[s] non-interactive confirmation prompts", but the docs don't say which
   commands prompt. Don't assume `delete` asks first. UNVERIFIED.
6. **Agent mode (prism 11.4.0, verified 2026-11-16).** prism switches it on by itself when it sees an AI tool's env
   var (`CLAUDECODE`, `CLAUDE_CODE`, `CODEX`, `CURSOR_AGENT`, `AIDER`, `CLINE`, `GITHUB_COPILOT`, …; list in the CLI
   source). It then prints "TOON" (`items[1]{key,…}:` rows) and **ignores `--output json`**. `PRISM_AGENT=0` or
   `PRISM_AGENT_MODE=0` don't turn it off (they are detection vars); **`--no-agent`**, or `PRISM_NO_AGENT=1` /
   `FORCE_HUMAN_MODE=1`, does. Agent mode also lists only the first page unless `--all`, and rejects `--no-confirm`. **`--format json`** gives the same JSON in both
   modes: lists as `{ items: [...], pageInfo: { hasNextPage, endCursor } }`, typed values (`versionNumber: 1`,
   `public: false`; `--output json` gave strings). Scripts that parse prism output: pass `--no-agent --format json`.
   prism 11 also maps old flag names (`--commitHash` → `--commit-hash`, `--no-confirm` → `--yes`) and needs
   Node ≥ 22.19. Source: `prism … --help` and `lib/run.js` of 11.4.0; live `components list` against a DEV org.
7. **`validate-yaml`** calls the API: one GraphQL mutation `validateIntegrationSchema` that returns `isValid` and `errors`, and imports nothing. It needs `prism login` (or `--profile`) and passes `--read-only`. It checks the schema; whether it also checks component versions, action keys or scoped config var ids is UNVERIFIED. Source: `--print-requests` run against DealHub DEV, 2026-11-17.
8. The `prism --help` output on the overview page shows version 7.6.4, but the install command pins
   `@11`. The help sample is outdated: it lacks `profiles`, `graphql` and `workflows`.
9. Updating instances after publish: the multi-region page points to the `updateInstance` GraphQL
   mutation. The CLI equivalent appears to be `instances update <id> --version <versionId> --deploy`,
   UNVERIFIED as equivalent.

Source: <https://prismatic.io/docs/cli/prism>; <https://prismatic.io/docs/integrations/code-native/get-started/convert-low-code-code-native.md>; <https://prismatic.io/docs/integrations/code-native/testing>; <https://prismatic.io/docs/cli.md>
