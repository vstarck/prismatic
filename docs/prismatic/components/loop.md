<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Loop (`loop`)

| | |
|---|---|
| Component key | `loop` |
| Versions in our exports | v3 (6 steps), v4 (4 steps), v6 (6 steps), v21 (3 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/generic-router-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml, rillet/rillet-export.yml |
| Docs | https://prismatic.io/docs/components/loop · `pdocs show '#517'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `loopOverItems` ("Repeat for Each"): used in 17 steps

> Loop over items. Applies each step in sequence, and returns a new collection of the results. Items must be an Array or Object.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `items` | Items | reference | `ref:liveInstances.results.data.data.instances.nodes` |

**Results read by other steps as:** `<step>.currentItem`, `<step>.currentItem.PaymentID`, `<step>.currentItem.id`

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

## `breakLoop` ("Break Loop"): used in 1 step

> Breaks out of the current Loop, causing execution to resume after the containing Loop.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|

<details><summary>Example from <code>examples/dealhub-dev/generic-router-export.yml</code> L903–911</summary>

```yaml
- action:
    component:
      isPublic: true
      key: loop
      version: 3
    key: breakLoop
  description: ''
  inputs: {}
  name: Break Retry Loop
```

</details>

## `loopNTimes` ("Repeat X Times"): used in 1 step

> Loops over the the steps in the loop N times, or until a loop break occurs.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ⚠️ | `iterationCount` | — | value | `"10"` |
| ❓ | UNVERIFIED | Number of Iterations | — | `1000` |

<details><summary>Example from <code>examples/dealhub-dev/generic-router-export.yml</code> L697–933 (nested steps collapsed)</summary>

```yaml
- action:
    component:
      isPublic: true
      key: loop
      version: 3
    key: loopNTimes
  description: ""
  inputs:
    iterationCount:
      type: value
      value: "10"
  name: Retry Loop
  steps:
    - … 6 nested steps omitted
```

</details>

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

### From mocked run 3 of "Rillet" Invoice Posted (DealHub DEV, loop v6, 2026-11-19)
- **Verified:** after the loop, `<loop>.results` is a plain array of the **last body step's** result (its `data`, not
  wrapped), one per item, in item order. Here the last body step was a code step after a branch, so a branch earlier
  in the body doesn't change what is collected.
- The loop step's result also carries `currentItem`, `index`, **`isFirst`** and **`isLast`** (booleans). After the run,
  the designer showed `currentItem` = the first item with `index: 0`, `isFirst: true`, `isLast: false`; read
  `currentItem` only inside the body.

