<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# dealhub-billing (`dealhub-billing`)

| | |
|---|---|
| Component key | `dealhub-billing` (**private** custom component) |
| Versions in our exports | v1 (4 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml |
| Docs | none (private component) |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `dealhubCallback`: used in 3 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connectionInput` | — | configVar | `cv:"Dealhub Billing Connection Stage"` |
| ✅ | `debugInput` | — | value | `"false"` |
| ✅ | `entity` | — | reference, value | `ref:parseDealhubCallbackData.results.entity` |
| ✅ | `entityData` | — | reference | `ref:parseDealhubCallbackData.results.payload` |
| ✅ | `entityId` | — | reference | `ref:parseDealhubCallbackData.results.id` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L752–775</summary>

```yaml
- action:
    component:
      isPublic: false
      key: dealhub-billing
      version: 1
    key: dealhubCallback
  description: ''
  inputs:
    connectionInput:
      type: configVar
      value: Dealhub Billing Connection Stage
    debugInput:
      type: value
      value: 'false'
    entity:
      type: reference
      value: parseDealhubCallbackData.results.entity
    entityData:
      type: reference
      value: parseDealhubCallbackData.results.payload
    entityId:
      type: reference
      value: parseDealhubCallbackData.results.id
  name: Dealhub Callback
```

</details>

## `getAccount`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `accountExtIdInput` | — | reference | `ref:trigger.results.body.data.id` |
| ✅ | `connectionInput` | — | configVar | `cv:"Dealhub Billing Connection Stage"` |
| ✅ | `debugInput` | — | value | `"false"` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L863–886</summary>

```yaml
- action:
    component:
      isPublic: false
      key: dealhub-billing
      version: 1
    key: getAccount
  description: ''
  errorConfig:
    delaySeconds: null
    errorHandlerType: ignore
    ignoreFinalError: null
    maxAttempts: null
    usesExponentialBackoff: null
  inputs:
    accountExtIdInput:
      type: reference
      value: trigger.results.body.data.id
    connectionInput:
      type: configVar
      value: Dealhub Billing Connection Stage
    debugInput:
      type: value
      value: 'false'
  name: Get Account
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

v1. This is our own custom component, so it isn't in the Prismatic docs.
- Observed actions: `dealhubCallback` (`connectionInput`, `debugInput`, `entity`, `entityData`, `entityId`) and `getAccount` (`accountExtIdInput`, `connectionInput`, `debugInput`).
- Our steps use `errorConfig.errorHandlerType: ignore`.
- Connection config var: "Dealhub Billing Connection Stage".
