<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# dealhub-billy (`dealhub-billy`)

| | |
|---|---|
| Component key | `dealhub-billy` (**private** custom component) |
| Versions in our exports | v5 (6 steps) |
| Used in | dealhub-dev/xero-export.yml, rillet/rillet-export.yml |
| Docs | none (private component) |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `dealhubCallback`: used in 6 steps

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connectionInput` | — | configVar | `cv:"Dealhub Billy Connection"` |
| ✅ | `customerExternalId` | — | reference | `ref:getCustomerExternalId.results` |
| ✅ | `debugInput` | — | value | `"true"` |
| ✅ | `entity` | — | reference, value | `"ACCOUNT_CONTACT"` |
| ✅ | `entityData` | — | reference | `ref:buildCallbackPayload3.results.payload` |
| ✅ | `entityId` | — | reference | `ref:buildCallbackPayload3.results.entityId` |

<details><summary>Example from <code>examples/dealhub-dev/xero-export.yml</code> L6925–6952</summary>

```yaml
- action:
    component:
      isPublic: false
      key: dealhub-billy
      version: 5
    key: dealhubCallback
  description: ''
  inputs:
    connectionInput:
      type: configVar
      value: Dealhub Billy Connection
    customerExternalId:
      type: reference
      value: >-
        dealhubCallbackTrigger.results.body.data.payload.customerExternalId
    debugInput:
      type: value
      value: 'true'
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

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._

- DealHub's private component for the Subskribe ("Billy") platform; source in `external/prismatic/dealhub-billing/`
  (`docs/apps/dealhub-billy.md`). Signs every request with HMAC.
- `entity`: `ACCOUNT`, `INVOICE`, `ACCOUNT_CONTACT` seen. `entityData`: `{ customerExternalId, status, internalId, externalId, message }`
  (Xero "Create Account Xero" `buildCallbackPayload`, 2026-11-17).
- Xero sets `debugInput: "true"`. The Rillet integration sets `"false"`: `debugInput` becomes Spectral's `createClient({ debug })`
  (`dealhub-billing/src/client.ts`), which logs request and response bodies, i.e. callback data, into Prismatic's logs.
