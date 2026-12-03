<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Schedule Trigger (`schedule-triggers`)

| | |
|---|---|
| Component key | `schedule-triggers` |
| Versions in our exports | v6 (1 step) |
| Used in | dealhub-dev/netsuite-v-1-export.yml |
| Docs | https://prismatic.io/docs/components/schedule-triggers · `pdocs show '#534'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `schedule` ("Schedule"): used in 1 step (trigger)

> Invoke a flow on a recurring custom schedule.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L5181–5196</summary>

```yaml
- action:
    component:
      isPublic: true
      key: schedule-triggers
      version: 6
    key: schedule
  description: ''
  inputs: {}
  isTrigger: true
  name: Payment Via ERP Trigger
  schedule:
    meta:
      scheduleType: week
      timeZone: America/Buenos_Aires
    type: value
    value: 00 12 * * */1
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

Not used in our exports.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `schedule` (trigger) | Schedule | none listed on the connector page | The Schedule Triggers article describes a **Schedule** setting: every X minutes, hours, days or weeks, or a Custom **cron** string read in **UTC**. It can come from a config var of type *Schedule*, or from a string config var whose value a code data source generates, which lets you stagger customers' schedules. Choosing **Never** disables the schedule, so the flow only runs manually. Turning on "Enable Singleton Executions" under **Flow control** skips a scheduled run while the previous one is still running. |

How the schedule is stored in low-code YAML is **UNVERIFIED**. The `schedule: {value|configVar}` syntax in the docs is for code-native integrations.

Source: https://prismatic.io/docs/components/schedule-triggers.md ; https://prismatic.io/docs/integrations/triggers/schedule.md
