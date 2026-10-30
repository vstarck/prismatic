<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Schedule Trigger (`schedule-triggers`)

| | |
|---|---|
| Component key | `schedule-triggers` |
| Versions in our exports | _not used in any export yet_ |
| Used in | — |
| Docs | https://prismatic.io/docs/components/schedule-triggers · `pdocs show '#523'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## Other actions (docs only, input keys UNVERIFIED)

- `schedule` "Schedule"

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

Not used in our exports.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `schedule` (trigger) | Schedule | none listed on the connector page | The Schedule Triggers article describes a **Schedule** setting: every X minutes, hours, days or weeks, or a Custom **cron** string read in **UTC**. It can come from a config var of type *Schedule*, or from a string config var whose value a code data source generates, which lets you stagger customers' schedules. Choosing **Never** disables the schedule, so the flow only runs manually. Turning on "Enable Singleton Executions" under **Flow control** skips a scheduled run while the previous one is still running. |

How the schedule is stored in low-code YAML is **UNVERIFIED**. The `schedule: {value|configVar}` syntax in the docs is for code-native integrations.

Source: https://prismatic.io/docs/components/schedule-triggers.md ; https://prismatic.io/docs/integrations/triggers/schedule.md
