<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Log (`log`)

| | |
|---|---|
| Component key | `log` |
| Versions in our exports | _not used in any export yet_ |
| Used in | — |
| Docs | https://prismatic.io/docs/components/log · `pdocs show '#502'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## Other actions (docs only, input keys UNVERIFIED)

- `writeLog` "Write Log Message": inputs Log Level, Log Message
- `writeMetric` "Write Metric(s)": inputs Metrics

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `writeLog` | Write Log Message | Log Level (`debug`, `info`, `warn`, `error`); Log Message | Writes one log line. |
| `writeMetric` | Write Metric(s) | Metrics | Sends metrics to an external log provider (log streaming). |

Source: https://prismatic.io/docs/components/log.md
