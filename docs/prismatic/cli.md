# `prism` CLI cheat sheet

Install: `npm install --global @prismatic-io/prism`, then `prism login`.
Full reference: <https://prismatic.io/docs/cli.md>

Legend: 🟢 read-only · 🟡 creates or changes things · 🔴 destructive or overwrites. Never run 🔴 without
explicit human approval (see `AGENTS.md`).

## Integrations

| Command | Risk | Purpose |
|---|---|---|
| `prism integrations:list --extended` | 🟢 | List integrations with IDs (`SW5…`) |
| `prism integrations:export <ID> > file.yaml` | 🟢 | Export a low-code integration as YAML |
| `prism integrations:export --latest-components <ID>` | 🟢 | Same, using the latest component versions (for cross-region moves) |
| `prism integrations:import --path ./file.yaml` | 🟡 | Import YAML (creates a new integration by default) |
| `prism integrations:import --integrationId <ID> --path ./file.yaml` | 🟡 | UNVERIFIED: without `--replace`, the docs say this still creates a *new* integration. Check before relying on it. |
| `prism integrations:import --integrationId <ID> --replace [--path …]` | 🔴 | Overwrite an existing integration. **Export and commit a backup first.** |
| `prism integrations:convert <ID> [--registryPrefix "@scope"]` | 🟡 | Convert low-code to a code-native project (one-way) |
| `prism integrations:flows:test` | 🟡 | Run a flow from the terminal. Accepts `--tail-logs` and `--payload <file>` |
| `prism integrations:flows:listen --integration-id <ID>` | 🟢 | Capture incoming webhook payloads locally (default `./payloads`, git-ignored) |

## Components

| Command | Risk | Purpose |
|---|---|---|
| `prism components:list` | 🟢 | List available components (UNVERIFIED exact flags) |
| `prism components:dev:run` | 🟡 | Run locally with a real connection fetched from a test instance (for OAuth testing) |

## Sources

- <https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions>
- <https://prismatic.io/docs/integrations/code-native/get-started/convert-low-code-code-native.md>
- <https://prismatic.io/docs/integrations/code-native/testing/>
