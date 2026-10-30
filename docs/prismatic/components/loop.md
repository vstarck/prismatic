<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Loop (`loop`)

| | |
|---|---|
| Component key | `loop` |
| Versions in our exports | v21 (2 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml |
| Docs | https://prismatic.io/docs/components/loop · `pdocs show '#517'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `loopOverItems` ("Repeat for Each"): used in 2 steps

> Loop over items. Applies each step in sequence, and returns a new collection of the results. Items must be an Array or Object.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `items` | Items | reference | `ref:getInvoiceLines.results` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L1893–2460 (nested steps collapsed)</summary>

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
      value: getInvoiceLines.results
  name: Loop Over Items
  steps:
    - … 3 nested steps omitted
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
