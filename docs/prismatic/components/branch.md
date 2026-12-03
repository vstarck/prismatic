<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Branch (`branch`)

| | |
|---|---|
| Component key | `branch` |
| Versions in our exports | v3 (27 steps), v5 (22 steps), v7 (37 steps), v37 (15 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/dev-rillet-export.yml, dealhub-dev/dev-rillet-smoke-test-export.yml, dealhub-dev/generic-router-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml, rillet/rillet-export.yml |
| Docs | https://prismatic.io/docs/components/branch · `pdocs show '#526'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `branchOnExpression` ("If Condition is Met"): used in 101 steps

> Branch on Expression. Choose which step to execute next based on a condition.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `conditions` | ≈ Condition | complex | `[Yes: and(isNotEmpty(ref:getWebhooksInstanceUrl.results, ""))]` |

**Condition operator ids seen in exports:** `and` ×104, `isTrue` ×30, `exists` ×22, `isNotEmpty` ×20, `equal` ×17, `greaterThan` ×17, `or` ×3, `doesNotExist` ×1, `isFalse` ×1, `notEqual` ×1

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L425–751 (nested steps collapsed)</summary>

```yaml
- action:
    component:
      isPublic: true
      key: branch
      version: 37
    key: branchOnExpression
  branches:
    - name: "True"
      steps:
        - … 3 nested steps omitted
    - name: Else
      steps:
        - … 2 nested steps omitted
  description: ""
  inputs:
    conditions:
      type: complex
      value:
        - name: "True"
          type: complex
          value:
            - and
            - - exists
              - name: ""
                type: reference
                value: generalRouterProcessor.results.body.data.EventType
  name: Event Type Exists?
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `branchOnValue` "If Value Equals": inputs Branch Value Mapping, Input Value
- `selectExecutedStepResult` "Select Executed Step Result": inputs Step Result

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `branchOnExpression` | If Condition is Met | Condition. | One condition per named branch, plus an automatic `Else`. Conditions can be grouped with And/Or. |
| `branchOnValue` | If Value Equals | Branch Value Mapping; Input Value | Works like switch/case: each branch matches one value of Input Value (a config var or step output), and anything else goes to the generated `Else` branch. Not used in our exports, so YAML keys are UNVERIFIED. |
| `selectExecutedStepResult` | Select Executed Step Result | Step Result | Branches always converge after they run. This action returns the **first non-null** result from a list of steps, so steps after the convergence can read "whichever step ran". Not used in our exports, so YAML keys are UNVERIFIED. |

**YAML shape (observed).** `inputs.conditions = { type: complex, value: [ { name: <branch name>, type: complex, value: <expr> } ] }`.
The step's `branches:` list holds one entry per condition, plus `{ name: Else }`. The Else entry has no condition.
`<expr>` is a prefix array. Each operand is `{ name: '', type: reference|value|configVar, value }`.
- `[and, [exists, <ref>]]` (unary)
- `[and, [isTrue, <ref>]]` (unary)
- `[and, [greaterThan, <ref>, {type: value, value: '0'}]]` (binary, left then right)
- `[and, [isNotEmpty, <ref>, {type: value, value: ''}]]`: exported with an empty second operand.

Operator ids observed in YAML: `and`, `exists`, `isTrue`, `greaterThan`, `isNotEmpty`. The YAML ids
of the other operators below are UNVERIFIED. They look like camelCase forms of the UI names, but none has been seen in an export.

**If Condition is Met operators** (UI names; from the Branching article):

| Operator | Semantics |
|---|---|
| equals / does not equal | Loose equality, so type is ignored: `"5.2"`=`5.2`, `false`=`0`. Arrays and objects are compared deeply. Strings are case-sensitive. |
| exactly matches / does not exactly match | Strict equality, so type matters: `"5"`≠`5`. |
| is greater than / ≥ / is less than / ≤ | JS comparison operators. A string is cast to a number when compared with a number. Two strings compare by ASCII order (`"hello"` > `"World"`). `true`=1. |
| contained in / not contained in | True when the left value is in the right value. The right value must be an array or a string. Matching is case-sensitive and type-sensitive: `"2"` is not in `[1,2,3]`. |
| is empty | True for `""` or `[]`. |
| starts the string / does not start the string; ends the string / does not end the string | Tests whether the **right** string starts or ends with the **left** string. Case-sensitive. |
| is after / is before / is the same (date/time) | Each side can be an ISO string, epoch **ms**, or a JS `Date`. |
| is true / is false | is true checks truthiness. The values `false`, `"false"`, `"False"`, `"No"`, `"no"`, `"N"`, `"n"`, `0`, `null`, `undefined`, `NaN` and `""` count as false. Everything else is true, including `[]` and `{}`. |
| exists / does not exist | does not exist is true for `undefined`, `null`, `0`, `NaN`, `false` and `""`. Note that **`0` "does not exist"**. |

Source: https://prismatic.io/docs/components/branch.md ; https://prismatic.io/docs/integrations/low-code-integration-designer/branching.md#branch-if-condition-is-met-operators

### From `generic-router-export.yml` (2026-10-30)
- New operator ids seen: **`or`** and **`equal`**. Example:
  `or(equal(ref:getInstance.results.data.data.instance.name, "Generic Router"), equal(…))`. The docs' "equals" is a
  loose comparison (`"5"` equals `5`).
- Branch names are free text (`Yes`, `True`, `Success`). `Else` is always the fallback.
- `isNotEmpty(ref:…, "")` is used to test that a string or array result has content. The second argument is an empty value.
