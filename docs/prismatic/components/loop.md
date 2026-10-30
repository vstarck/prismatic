<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Loop (`loop`)

| | |
|---|---|
| Component key | `loop` |
| Versions in our exports | v21 (3 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml |
| Docs | https://prismatic.io/docs/components/loop · `pdocs show '#517'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `loopOverItems` ("Repeat for Each"): used in 3 steps

> Loop over items. Applies each step in sequence, and returns a new collection of the results. Items must be an Array or Object.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `items` | Items | reference | `ref:liveInstances.results.data.data.instances.nodes` |

**Results read by other steps as:** `<step>.currentItem.id`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L371–775 (nested steps collapsed)</summary>

```yaml
- action:
    component:
      isPublic: true
      key: loop
      version: 21
    key: loopOverItems
  description: ""
  inputs:
    items:
      type: reference
      value: liveInstances.results.data.data.instances.nodes
  name: Process Instances
  steps:
    - … 2 nested steps omitted
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `breakLoop` "Break Loop"
- `loopNTimes` "Repeat X Times": inputs Number of Iterations

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `loopOverItems` | Repeat for Each | Items (an Array or Object, normally a reference). | The body is in the step's `steps:` list. Each iteration exposes `<loopId>.currentItem` and `<loopId>.index` (0-based). All items should have the same type. |
| `loopNTimes` | Repeat X Times | Number of Iterations (example 1000) | Repeats N times or until a Break Loop. A common pattern is an outer page loop with a high N as an infinite-loop guard. |
| `breakLoop` | Break Loop | none | Exits the **containing** loop. Execution resumes after that loop. |

**Results:** a loop's `results` is an array of the **last body step's** result, one per iteration.
A loop runs inside one execution, so the 15-minute limit applies. For larger data sets, use recursive flows or the large-data-sync pattern.

Source: https://prismatic.io/docs/components/loop.md ; https://prismatic.io/docs/integrations/low-code-integration-designer/looping (page header)

### From `generic-router-export.yml` (2026-10-30)
- The designer subtitle reads **"Loop - Loop Over Items"**, while the connector docs call it "Repeat for Each". Same
  action, `loopOverItems`. In the designer the loop body is drawn inline, with a dashed line returning to the loop step.
- Nested branches inside a loop body work. The generic router has three levels (loop → branch → branch → branch).
