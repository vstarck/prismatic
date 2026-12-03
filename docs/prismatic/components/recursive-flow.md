<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Recursive Flow (`recursive-flow`)

| | |
|---|---|
| Component key | `recursive-flow` |
| Versions in our exports | _not used in any export yet_ |
| Used in | — |
| Docs | https://prismatic.io/docs/components/recursive-flow · `pdocs show '#529'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## Other actions (docs only, input keys UNVERIFIED)

- `recursiveTrigger` "Recursive Trigger": inputs Default Cursor Value, Run on Deploy?
- `getCursor` "Get Recursive Cursor"
- `invokeRecursive` "Invoke Recursive Trigger"
- `setCursor` "Set Recursive Cursor": inputs Cursor

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `recursiveTrigger` (trigger) | Recursive Trigger | Default Cursor Value; Run on Deploy? | Accepts a POST of `{"cursor": "…"}` and saves the cursor to **execution state**. With no cursor (a manual run, a webhook call without a body, a schedule, or a deploy), it uses Default Cursor Value, e.g. `0` or `1970-01-01T00:00:00Z`. |
| `getCursor` | Get Recursive Cursor | none | Reads the current cursor from execution state. Often placed at the top of a loop. |
| `setCursor` | Set Recursive Cursor | Cursor | Writes the cursor for the next loop iteration or next invocation. |
| `invokeRecursive` | Invoke Recursive Trigger | none | Starts a **new execution** of the current flow with the current cursor. Executions are linked through lineage. |

Semantics: the pattern processes data in serial chunks so each execution stays under the 15-minute limit. You must add a path that skips `invokeRecursive` once the work is done, or the flow loops forever.
To stop a runaway flow, put a Stop Execution at the top of the flow and save it, or disable the instance.
"Run on Deploy?" runs again on **every** redeploy, so the flow must be idempotent (for example, keep a flag in flow state).

Source: https://prismatic.io/docs/components/recursive-flow.md ; llms-full #272 Processing Data with Recursive Flows
