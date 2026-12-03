<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Log (`log`)

| | |
|---|---|
| Component key | `log` |
| Versions in our exports | v3 (20 steps), v5 (1 step), v24 (1 step) |
| Used in | dacodes-stm/generic-router-export.yml, dealhub-dev/generic-router-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml |
| Docs | https://prismatic.io/docs/components/log · `pdocs show '#513'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `writeLog` ("Write Log Message"): used in 22 steps

> Write a log message

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `level` | ≈ Log Level | value | `"info"` |
| ✅ | `message` | ≈ Log Message | template, value | `"Skip forward  to Generic Router."` |

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L408–422</summary>

```yaml
- action:
    component:
      isPublic: true
      key: log
      version: 24
    key: writeLog
  description: ''
  inputs:
    level:
      type: value
      value: info
    message:
      type: value
      value: Skip forward  to Generic Router.
  name: Write Log Message
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `writeMetric` "Write Metric(s)": inputs Metrics

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `writeLog` | Write Log Message | Log Level (`debug`, `info`, `warn`, `error`); Log Message | Writes one log line. |
| `writeMetric` | Write Metric(s) | Metrics | Sends metrics to an external log provider (log streaming). |

Source: https://prismatic.io/docs/components/log.md

### From `generic-router-export.yml` (2026-10-30)
- `writeLog` ("Log - Write Log Message" in the designer): `level` (e.g. `info`) and `message` (static text or
  reference). It's a declarative alternative to `logger.info` in a code step. Log lines are truncated at 4,096 chars.
