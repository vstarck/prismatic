<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Cross Flow (`cross-flow`)

| | |
|---|---|
| Component key | `cross-flow` |
| Versions in our exports | v2 (35 steps), v3 (15 steps), v4 (7 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml, dealhub-dev/dev-rillet-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/xero-export.yml, rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | https://prismatic.io/docs/components/cross-flow · `pdocs show '#516'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `invokeFlow` ("Invoke Flow"): used in 44 steps

> Invokes another flow and passes data to that flow.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `data` | Data | reference | `ref:buildInvoiceNotExistErrorPayload.results` |
| ✅ | `flowName` | Flow Name | value | `"Report Error"` |

**Results read by other steps as:** `<step>.results`, `<step>.results.accountSynced`, `<step>.results.failure`, `<step>.results.id`

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L565–579</summary>

```yaml
- action:
    component:
      isPublic: true
      key: cross-flow
      version: 2
    key: invokeFlow
  description: ''
  inputs:
    data:
      type: reference
      value: buildInvoiceNotExistErrorPayload.results
    flowName:
      type: value
      value: Report Error
  name: Report Error 2
```

</details>

## `crossFlow` ("Cross Flow Trigger"): used in 13 steps (trigger)

> The cross flow trigger allows you to create flows that are designed to be invoked by other flows.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|

**Results read by other steps as:** `<step>.results.body.data.encodedId`, `<step>.results.body.data.id`, `<step>.results.body.data.payload.customerExternalId`

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L639–648</summary>

```yaml
- action:
    component:
      isPublic: true
      key: cross-flow
      version: 2
    key: crossFlow
  description: ''
  inputs: {}
  isTrigger: true
  name: Dealhub Callback Trigger
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `crossFlow` (trigger) | Cross Flow Trigger | none | Starts a flow that other flows invoke. Observed with `inputs: {}`. |
| `invokeFlow` | Invoke Flow | Data ("payload to send… Must be a string"); Flow Name. | `flowName` is a literal flow **name** (`type: value`). In our exports `data` is a `reference` to a code step's (object) results. |

Behaviour:
- The invoked flow reads the payload at `<trigger>.results.body.data`.
- **Synchronous** trigger (Response Type, which is flow `isSynchronous: true` in YAML): the caller waits, and the sibling must finish within **30 s**. **Asynchronous**: the caller continues without waiting, and the sibling can run up to 15 min.
- Each Invoke Flow step targets exactly one flow. To pick a flow dynamically, wrap several Invoke Flow steps in a Branch.
- A cross-flow trigger also has a webhook URL, but only a call through Invoke Flow links the executions (`lineage`, "View linked executions").
- The component blocks a flow from invoking **itself**. To do that anyway, POST to the flow's own trigger URL from an HTTP step (`results.webhookUrls.<Flow Name>`), or use Recursive Flow.
- Don't use persisted state to hand data to a sibling. The sibling starts before the caller has written its state, so send the data through `data` instead.

Source: https://prismatic.io/docs/components/cross-flow.md ; https://prismatic.io/docs/integrations/triggers/cross-flow.md
