<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# dealhub-billing (`dealhub-billing`)

| | |
|---|---|
| Component key | `dealhub-billing` (**private** custom component) |
| Versions in our exports | v1 (4 steps), v15 (3 steps), v16 (1 step), v21 (10 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/xero-export.yml |
| Docs | none (private component) |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `dealhubCallback`: used in 10 steps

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

## `getAccount`: used in 7 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `accountExtIdInput` | — | reference, template, value | `ref:trigger.results.body.data.id` |
| ✅ | `connectionInput` | — | configVar | `cv:"Dealhub Billing Connection Stage"` |
| ✅ | `debugInput` | — | value | `"false"` |

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L2286–2303</summary>

```yaml
- action:
    component:
      isPublic: false
      key: dealhub-billing
      version: 21
    key: getAccount
  description: ''
  inputs:
    accountExtIdInput:
      type: reference
      value: getEndUserAccountExternalId.results
    connectionInput:
      type: configVar
      value: Dealhub Billing Connection
    debugInput:
      type: value
      value: 'false'
  name: Get Account 2
```

</details>

## `createPayment`: used in 1 step

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connectionInput` | — | configVar | `cv:"Dealhub Billing Connection"` |
| ✅ | `debugInput` | — | value | `"false"` |
| ✅ | `paymentData` | — | reference | `ref:buildCreatePaymentOnBillingPayload.results` |

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L5514–5531</summary>

```yaml
- action:
    component:
      isPublic: false
      key: dealhub-billing
      version: 21
    key: createPayment
  description: ''
  inputs:
    connectionInput:
      type: configVar
      value: Dealhub Billing Connection
    debugInput:
      type: value
      value: 'false'
    paymentData:
      type: reference
      value: buildCreatePaymentOnBillingPayload.results
  name: Create Payment
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

v1. This is our own custom component, so it isn't in the Prismatic docs.
- Observed actions: `dealhubCallback` (`connectionInput`, `debugInput`, `entity`, `entityData`, `entityId`) and `getAccount` (`accountExtIdInput`, `connectionInput`, `debugInput`).
- Our steps use `errorConfig.errorHandlerType: ignore`.
- Connection config var: "Dealhub Billing Connection Stage".
