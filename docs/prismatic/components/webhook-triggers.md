<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Universal Webhook (`webhook-triggers`)

| | |
|---|---|
| Component key | `webhook-triggers` |
| Versions in our exports | v6 (11 steps), v8 (11 steps), v9 (10 steps), v13 (5 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/dev-rillet-export.yml, dealhub-dev/dev-rillet-smoke-test-export.yml, dealhub-dev/generic-router-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml, rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | https://prismatic.io/docs/components/webhook-triggers · `pdocs show '#524'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `webhook` ("Universal Webhook"): used in 37 steps (trigger)

> Invoke a flow by making an HTTP request to the trigger's URL.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `body` | ≈ Response Body | value | — |
| ⚠️ | `contentType` | — | value | — |
| ✅ | `headers` | ≈ Additional Response Headers | complex | — |
| ⚠️ | `statusCode` | — | value | — |
| ❓ | UNVERIFIED | Response Content Type | — | `application/json` |
| ❓ | UNVERIFIED | Response Status Code | — | `200` |

**Results read by other steps as:** `<step>.results.body.data`, `<step>.results.body.data.CustomerExternalId`, `<step>.results.body.data.EventType`, `<step>.results.body.data.customerExternalId`, `<step>.results.body.data.id`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L19–40</summary>

```yaml
- action:
    component:
      isPublic: true
      key: webhook-triggers
      version: 13
    key: webhook
  description: ''
  inputs:
    body:
      type: value
      value: ''
    contentType:
      type: value
      value: ''
    headers:
      type: complex
      value: []
    statusCode:
      type: value
      value: ''
  isTrigger: true
  name: General Router Processor
```

</details>

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `webhook` (trigger) | Universal Webhook | Response Body; Response Content Type; Additional Response Headers; Response Status Code. | Each flow gets its own URL per instance unless Endpoint Configuration sets shared endpoints. All four inputs are `''`/`[]` in our exports, so the default response applies. |

The trigger step marks itself with `isTrigger: true`. Trigger results:

| Path | Contents |
|---|---|
| `results.body.data` | Parsed JSON body |
| `results.rawBody` | Body that isn't JSON (XML, binary, …) |
| `results.headers.<H>` | Request headers |
| `results.queryParameters.<P>` | Query parameters |
| `results.pathFragment` | URL path after the trigger URL |
| `results.webhookUrls` | Sibling flows' URLs |
| `results.webhookApiKeys` | Sibling flows' API keys |
| `results.invokeUrl` | Shared endpoint URL |

Calls are asynchronous by default and return `{executionId}`. A call is synchronous when the flow has `isSynchronous: true` or the request sends the header `prismatic-synchronous: true`.
Use a custom trigger instead when the caller needs a challenge response, sends XML or YAML, or signs requests with HMAC. The Hash connector offers `hmacWebhookTrigger`.

Source: https://prismatic.io/docs/components/webhook-triggers.md ; https://prismatic.io/docs/integrations/triggers/webhook/sending-data.md

**Observed in a code step (DealHub DEV, 2026-11-23, universal trigger v9, code v11, JSON body):**
- `results.rawBody.data` is present for JSON bodies too, as a Buffer with the exact bytes sent (spacing kept), next to
  the parsed `results.body.data`. So HMAC checks can use the raw body; `JSON.stringify(body.data)` differs from it.
- Header-name casing in `results.headers` is mixed: custom headers came lowercased (`x-rillet-id`, `content-type`),
  proxy headers capitalized (`X-Amzn-Trace-Id`, `User-Agent`). Look headers up case-insensitively.
- The code step's `context.webhookUrls[flow.name]` equals the flow's test URL in the designer's test instance.

Source: `integrations/rillet-webhook-capture/` smoke test (curl), Capture step result.
