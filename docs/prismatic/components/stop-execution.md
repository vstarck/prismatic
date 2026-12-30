<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Stop Execution (`stop-execution`)

| | |
|---|---|
| Component key | `stop-execution` |
| Versions in our exports | v3 (40 steps), v5 (55 steps), v23 (10 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/dev-rillet-export.yml, dealhub-dev/generic-router-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml, rillet/rillet-export.yml |
| Docs | https://prismatic.io/docs/components/stop-execution · `pdocs show '#520'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `stopExecution` ("Stop Execution"): used in 105 steps

> Terminates the current execution

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ⚠️ | `contentType` | — | value | `"application/json"` |
| ✅ | `headers` | ≈ HTTP Headers | complex | — |
| ⚠️ | `jsonBody` | — | reference, value | `ref:buildReturnOnSuccessPayload.results` |
| ⚠️ | `statusCode` | — | value | `"200"` |
| ❓ | UNVERIFIED | Response Content Type | — | `application/json` |
| ❓ | UNVERIFIED | Response Body | — | `{"example": "hello"}` |
| ❓ | UNVERIFIED | HTTP Status Code | — | `200` |

**Results read by other steps as:** `<step>.results`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L776–796</summary>

```yaml
- action:
    component:
      isPublic: true
      key: stop-execution
      version: 23
    key: stopExecution
  description: ''
  inputs:
    contentType:
      type: value
      value: application/json
    headers:
      type: complex
      value: []
    jsonBody:
      type: value
      value: ''
    statusCode:
      type: value
      value: '200'
  name: Terminate Flow
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `stopExecution` | Stop Execution | Response Content Type; HTTP Headers; Response Body; HTTP Status Code. | Ends the execution. In a **synchronous** flow, the status code, headers and body become the HTTP response. We use status codes 200, 400 and 404, with `jsonBody` as a reference. |

Behaviour notes:
- A synchronous flow returns 200 by default. Ending it with Stop Execution is the documented low-code way to return another status code.
- If the last step is a Stop Execution, or any step that returns `statusCode`, the usual redirect to the result does **not** happen, and the docs say "the caller receives a `null` response body". This contradicts the Response Body input; see Discrepancies.
- Synchronous calls must finish in **29 s** (API Gateway). Results over 5 MB are returned as a 303 to S3.
- The docs don't say whether a stopped execution is recorded as success or failure. UNVERIFIED.

Source: https://prismatic.io/docs/components/stop-execution.md ; https://prismatic.io/docs/integrations/triggers/webhook/synchronous-and-asynchronous.md
