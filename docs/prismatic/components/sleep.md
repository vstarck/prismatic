<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Sleep (`sleep`)

| | |
|---|---|
| Component key | `sleep` |
| Versions in our exports | v2 (3 steps), v7 (1 step) |
| Used in | dacodes-stm/netsuite-v1.yaml, dealhub-dev/generic-router-export.yml, dealhub-dev/subskribe-generic-router-export.yml |
| Docs | https://prismatic.io/docs/components/sleep · `pdocs show '#519'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `sleep` ("Sleep"): used in 4 steps

> Sleep for a number of milliseconds before continuing the integration.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ⚠️ | `ms` | — | value | `"40000"` |
| ❓ | UNVERIFIED | Milliseconds | — | `1000` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L3226–3237</summary>

```yaml
- action:
    component:
      isPublic: true
      key: sleep
      version: 7
    key: sleep
  description: ''
  inputs:
    ms:
      type: value
      value: '40000'
  name: Sleep
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `sleep` | Sleep | Milliseconds. | Pauses for the given number of ms, and counts toward the 15-minute execution limit. The docs discourage it: poll a status endpoint instead. We use `40000` in Integration Router, between an async HTTP call to a flow and a Prismatic `executionResult` query. |

Source: https://prismatic.io/docs/components/sleep.md
