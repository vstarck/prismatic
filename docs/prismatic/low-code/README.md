# Prismatic low-code reference (curated)

Condensed from Prismatic's full docs dump (`llms-full.txt`, updated October 2026), **low-code only**.
Every section cites its source. Read these before reaching for `tools/pdocs`, and never read the dump directly.

| Doc | Read it when you need |
|---|---|
| [flows-and-triggers.md](flows-and-triggers.md) | Integration structure, flows, every trigger type, endpoint config, sync vs async, concurrency/FIFO, testing |
| [steps-and-data.md](steps-and-data.md) | Step anatomy, references between steps, branching operators, looping, code step `context`, error handling, raw requests |
| [config-and-connections.md](config-and-connections.md) | Config pages, all 12 config var data types, visibility, data sources/JSON forms, connection types, OAuth 2.0 |
| [runtime-and-operations.md](runtime-and-operations.md) | Runner limits, instance lifecycle, persisted state, executions, logs, retry/replay, alerting, multi-region |
| [patterns.md](patterns.md) | Pagination, large data and files, parallel and recursive flows, FIFO queues |
| [../components/](../components/README.md) | **Component cards**: one per component we use (keys seen in exports, examples, behavior notes) |
| [connectors.md](connectors.md) | Helpers without a card yet, plus cross-component discrepancies |
| [../cli.md](../cli.md) | `prism` commands for the export → edit → validate → import loop, with risk levels |

## Most important facts

These are the facts that most often change a design. Each one was checked against its source page.

| Fact | Value | Where |
|---|---|---|
| Max execution time | 15 min | runtime-and-operations |
| Synchronous invocation timeout | ~30 s (one page says 29 s, so design for < 29 s) | flows-and-triggers |
| Webhook payload | 6 MB; 50 requests/s per endpoint, then HTTP 429 | flows-and-triggers |
| Memory | 1 GB default, up to 10 GB via instance profile | runtime-and-operations |
| Persisted state (all scopes combined) | 64 MB. Written only when the execution **succeeds** | runtime-and-operations, steps-and-data |
| Logs and step results retention | 14 days. Log lines are truncated at 4,096 chars | runtime-and-operations |
| Runtime | Node.js 22 | runtime-and-operations |
| Branch `exists` | **false for `0`, `false`, `""`, `NaN`, `null`, `undefined`** | steps-and-data |
| Renaming a flow or config var | New webhook URLs / customers must reconfigure, unless `renameAttributes` is used on import | runtime-and-operations |
| Validate YAML before importing | `prism integrations validate-yaml <path>` | ../cli.md |

## Rules of evidence

- These docs describe **behavior and UI labels**. **YAML keys** come only from real exports, recorded in
  [`../yaml-format.md`](../yaml-format.md). Connector pages give action keys, but input *labels* only.
- `UNVERIFIED` marks claims that neither the docs nor an export settle.
- Each doc ends with **Discrepancies and open questions**. Resolve them with an export or `pdocs`, then
  update the doc and its source line.
- If the dump is refreshed (`npm run docs:fetch`), spot-check the numbers above against `pdocs search`.
