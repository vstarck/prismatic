<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Persist Data (`persist-data`)

| | |
|---|---|
| Component key | `persist-data` |
| Versions in our exports | v9 (29 steps), v11 (21 steps), v33 (15 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/xero-export.yml |
| Docs | https://prismatic.io/docs/components/persist-data · `pdocs show '#506'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `saveInstanceValue` ("Flow - Save Value"): used in 35 steps

> Save a value with the specified key for use at a later time

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ⚠️ | `dynamicValues` | — | complex | — |
| ✅ | `keyInput` | ≈ Key | value | `"account"` |
| ✅ | `valueInput` | ≈ Value | reference, value | `"0"` |
| ❓ | UNVERIFIED | Key/Values | — | `key1: value1, key2: value2` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L1457–1474</summary>

```yaml
- action:
    component:
      isPublic: true
      key: persist-data
      version: 33
    key: saveInstanceValue
  description: ''
  inputs:
    dynamicValues:
      type: complex
      value: []
    keyInput:
      type: value
      value: account
    valueInput:
      type: value
      value: '0'
  name: Initialize Account
```

</details>

## `getInstanceValue` ("Flow - Get Value"): used in 21 steps

> Get the value with the specified key, returning the specified default value if key not present

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `defaultValueInput` | ≈ Default Value | value | — |
| ✅ | `keyInput` | ≈ Key | value | `"account"` |

**Results read by other steps as:** `<step>.results`, `<step>.results}}`

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L1591–1605</summary>

```yaml
- action:
    component:
      isPublic: true
      key: persist-data
      version: 33
    key: getInstanceValue
  description: ''
  inputs:
    defaultValueInput:
      type: value
      value: ''
    keyInput:
      type: value
      value: account
  name: Get Account Id
```

</details>

## `appendInstanceValueToList` ("Flow - Append Value To List"): used in 9 steps

> Append a value to the list with the specified key, creating the list as needed

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `keyInput` | ≈ Key | value | `"items"` |
| ✅ | `valueInput` | ≈ Value | reference | `ref:buildItem.results` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L2352–2366</summary>

```yaml
- action:
    component:
      isPublic: true
      key: persist-data
      version: 33
    key: appendInstanceValueToList
  description: ''
  inputs:
    keyInput:
      type: value
      value: items
    valueInput:
      type: reference
      value: buildItem.results
  name: Add Item to list
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `addCrossFlowValueToSet` "Cross Flow - Add Value To Set": inputs Key, Value
- `appendCrossFlowValuesToList` "Cross Flow - Append Multiple Values To a List": inputs Dynamic Values, Flatten Values, Key, Values
- `appendCrossFlowValueToList` "Cross Flow - Append Value To List": inputs Key, Value
- `removeCrossFlowState` "Cross Flow - Clear All State"
- `decrementCrossFlowValue` "Cross Flow - Decrement Value": inputs Amount, Key
- `getCrossFlowValue` "Cross Flow - Get Value": inputs Default Value, Key
- `incrementCrossFlowValue` "Cross Flow - Increment Value": inputs Amount, Key
- `listCrossFlowKeys` "Cross Flow - List Keys"
- `removeCrossFlowValue` "Cross Flow - Remove Value": inputs Multiple Keys, Key
- `removeCrossFlowValueFromList` "Cross Flow - Remove Value From List": inputs Key, Value
- `removeCrossFlowValueFromSet` "Cross Flow - Remove Value From Set": inputs Key, Value
- `saveCrossFlowCurrentTime` "Cross Flow - Save Current Time": inputs Key
- `saveCrossFlowValue` "Cross Flow - Save Value": inputs Key/Values, Key, Value
- `addExecutionValueToSet` "Execution - Add Value To Set": inputs Key, Value
- `appendExecutionValuesToList` "Execution - Append Multiple Values To a List": inputs Dynamic Values, Flatten Values, Key, Values
- `appendExecutionValueToList` "Execution - Append Value To List": inputs Key, Value
- `removeExecutionState` "Execution - Clear All State"
- `decrementExecutionValue` "Execution - Decrement Value": inputs Amount, Key
- `getExecutionValue` "Execution - Get Value": inputs Default Value, Key
- `incrementExecutionValue` "Execution - Increment Value": inputs Amount, Key
- `listExecutionKeys` "Execution - List Keys"
- `removeExecutionValue` "Execution - Remove Value": inputs Multiple Keys, Key
- `removeExecutionValueFromList` "Execution - Remove Value From List": inputs Key, Value
- `removeExecutionValueFromSet` "Execution - Remove Value From Set": inputs Key, Value
- `saveExecutionCurrentTime` "Execution - Save Current Time": inputs Key
- `saveExecutionValue` "Execution - Save Value": inputs Key/Values, Key, Value
- `addInstanceValueToSet` "Flow - Add Value To Set": inputs Key, Value
- `appendInstanceValuesToList` "Flow - Append Multiple Values To a List": inputs Dynamic Values, Flatten Values, Key, Values
- `removeInstanceState` "Flow - Clear All State"
- `decrementInstanceValue` "Flow - Decrement Value": inputs Amount, Key
- `incrementInstanceValue` "Flow - Increment Value": inputs Amount, Key
- `listInstanceKeys` "Flow - List Keys"
- `removeInstanceValue` "Flow - Remove Value": inputs Multiple Keys, Key
- `removeInstanceValueFromList` "Flow - Remove Value From List": inputs Key, Value
- `removeInstanceValueFromSet` "Flow - Remove Value From Set": inputs Key, Value
- `saveInstanceCurrentTime` "Flow - Save Current Time": inputs Key
- `getUsage` "Get Persist Data Usage Metrics"
- `addIntegrationValueToSet` "Integration - Add Value To Set": inputs Key, Value
- `appendIntegrationValuesToList` "Integration - Append Multiple Values To a List": inputs Dynamic Values, Flatten Values, Key, Values
- `appendIntegrationValueToList` "Integration - Append Value To List": inputs Key, Value
- … 10 more: `pdocs connector persist-data`

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

The connector has four **scopes**, and each scope has the same 13 actions. Action keys follow the pattern `<verb><Scope><Noun>`, where Scope is `Execution`, `Instance` (= **Flow**), `CrossFlow` or `Integration`:

| Action key (Flow scope shown) | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `saveInstanceValue` | Flow - Save Value | Key/Values; Key; Value. | When Key/Values is set, Key and Value are **ignored**. |
| `getInstanceValue` | Flow - Get Value | Default Value; Key. | Returns the default value when the key is missing (otherwise `null`, per the persist-data article). |
| `appendInstanceValueToList` | Flow - Append Value To List | Key; Value. | Creates the list if it doesn't exist. |
| `appendInstanceValuesToList` | Flow - Append Multiple Values To a List | Dynamic Values; Flatten Values; Key; Values | Dynamic Values (JSON) takes precedence over Values. |
| `addInstanceValueToSet` / `removeInstanceValueFromSet` | Add Value To Set / Remove Value From Set | Key; Value | |
| `removeInstanceValueFromList` | Remove Value From List | Key; Value | |
| `removeInstanceValue` | Remove Value | Multiple Keys; Key | When Multiple Keys is set, Key is ignored. |
| `incrementInstanceValue` / `decrementInstanceValue` | Increment / Decrement Value | Amount; Key | Integer values only. |
| `saveInstanceCurrentTime` | Save Current Time | Key | Saves the current time in UTC. |
| `listInstanceKeys` | List Keys | none | |
| `removeInstanceState` | Clear All State | none | |
| `getUsage` | Get Persist Data Usage Metrics | none | Reports bytes per scope. An empty scope is 2 bytes (`{}`). |

Scopes:

| Scope | Action stem | Lifetime | Code name |
|---|---|---|---|
| Execution | `…Execution…` | One execution | `executionState` |
| Flow | `…Instance…` | One flow of one instance, across executions | `instanceState` |
| Cross Flow | `…CrossFlow…` | All flows of one instance | `crossFlowState` |
| Integration | `…Integration…` | All instances of the integration, i.e. all customers | `integrationState` |

**Semantics:**
- Each execution loads flow, cross-flow and integration state at **start**.
- It writes a scope back **only at successful end, only if changed, and as a whole**, so the last writer wins across concurrent executions. Each scope is written independently.
- A failed execution does not write any state.
- Combined state is limited to **64 MB** (`persisted state exceeded maximum limit of 67108864 bytes`).
- Persisted state is not a database. For ordered processing, use a FIFO queue.

Our usage: Invoice Created and Get Look Up Entities use the **Flow** scope (`account`, `items`, `taxCode`, `lookUps`) as scratch variables within one execution. Each run resets them first. The documented accumulator is the Execution scope.

Source: https://prismatic.io/docs/components/persist-data.md ; https://prismatic.io/docs/integrations/persist-data.md
