<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# HTTP (`http`)

| | |
|---|---|
| Component key | `http` |
| Versions in our exports | v10 (12 steps), v108 (5 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/generic-router-export.yml, dealhub-dev/subskribe-generic-router-export.yml |
| Docs | https://prismatic.io/docs/components/http · `pdocs show '#498'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `httpPost` ("POST Request"): used in 17 steps

> Issue a HTTP POST request

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | — |
| ✅ | `data` | Data | reference | `ref:buildNotificationForWebhooks.results` |
| ✅ | `debugRequest` | Debug Request | value | `"false"` |
| ✅ | `headers` | ≈ Header | complex | — |
| ⚠️ | `ignoreSslErrors` | — | value | `"false"` |
| ✅ | `includeFullResponse` | Include Full Response | value | `"false"` |
| ⚠️ | `maxRetries` | — | value | `"0"` |
| ⚠️ | `queryParams` | — | complex | — |
| ✅ | `responseType` | Response Type | value | `"json"` |
| ⚠️ | `retryDelayMS` | — | value | `"0"` |
| ✅ | `retryOnAllErrors` | Retry On All Errors | value | `"false"` |
| ✅ | `timeout` | Timeout | value | `"60000"` |
| ✅ | `url` | URL | reference, template | `ref:getWebhooksInstanceUrl.results` |
| ✅ | `useExponentialBackoff` | Use Exponential Backoff | value | `"false"` |
| ❓ | UNVERIFIED | Ignore SSL Errors (Not Recommended) | — | `false` |
| ❓ | UNVERIFIED | Max Redirects | — | `5` |
| ❓ | UNVERIFIED | Max Retry Count | — | `3` |
| ❓ | UNVERIFIED | Query Parameter | — | `page: 1` |
| ❓ | UNVERIFIED | Retry Delay (ms) | — | `1000` |

**Results read by other steps as:** `<step>.results.executionId`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L301–351</summary>

```yaml
- action:
    component:
      isPublic: true
      key: http
      version: 108
    key: httpPost
  description: ''
  inputs:
    connection:
      type: configVar
      value: ''
    data:
      type: reference
      value: buildNotificationForWebhooks.results
    debugRequest:
      type: value
      value: 'false'
    headers:
      type: complex
      value: []
    ignoreSslErrors:
      type: value
      value: 'false'
    includeFullResponse:
      type: value
      value: 'false'
    maxRetries:
      type: value
      value: '0'
    queryParams:
      type: complex
      value: []
    responseType:
      type: value
      value: json
    retryDelayMS:
      type: value
      value: '0'
    retryOnAllErrors:
      type: value
      value: 'false'
    timeout:
      type: value
      value: ''
    url:
# … truncated
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `apiKey` "API Key": inputs API Key, Authentication Scheme, Header Key, Host, Port
- `authorizationCode` "OAuth 2.0 Authorization Code": inputs Authorize URL, Client ID, Client Secret, Headers, Refresh URL, Scopes, Token URL
- `basic` "Basic Username/Password": inputs Host, Password, Port, Username
- `clientCredentials` "OAuth 2.0 Client Credentials": inputs Client ID, Client Secret, Headers, Scopes, Token URL
- `httpDelete` "DELETE request": inputs Connection, Debug Request, Header, Ignore SSL Errors (Not Recommended), Include Full Response, Max Redirects, Max Retry Count, Query Parameter, Response Type, Retry Delay (ms), Retry On All Errors, Timeout, URL, Use Exponential Backoff
- `httpGet` "GET Request": inputs Connection, Debug Request, Header, Ignore SSL Errors (Not Recommended), Include Full Response, Max Redirects, Max Retry Count, Query Parameter, Response Type, Retry Delay (ms), Retry On All Errors, Timeout, URL, Use Exponential Backoff
- `httpPatch` "PATCH request": inputs Connection, Data, Debug Request, Header, Ignore SSL Errors (Not Recommended), Include Full Response, Max Redirects, Max Retry Count, Query Parameter, Response Type, Retry Delay (ms), Retry On All Errors, Timeout, URL, Use Exponential Backoff
- `httpPostFormData` "POST/PUT Form Data Request": inputs Connection, Debug Request, File Data, File Data File Names, Form Data, Header, HTTP Method, Ignore SSL Errors (Not Recommended), Include Full Response, Max Redirects, Max Retry Count, Query Parameter, Response Type, Retry Delay (ms), Retry On All Errors, Timeout, URL, Use Exponential Backoff
- `httpPut` "PUT request": inputs Connection, Data, Debug Request, Header, Ignore SSL Errors (Not Recommended), Include Full Response, Max Redirects, Max Retry Count, Query Parameter, Response Type, Retry Delay (ms), Retry On All Errors, Timeout, URL, Use Exponential Backoff

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `httpGet` | GET Request | Connection, Debug Request, Header, Ignore SSL Errors (Not Recommended), Include Full Response, Max Redirects, Max Retry Count, Query Parameter, Response Type, Retry Delay (ms), Retry On All Errors, Timeout, URL, Use Exponential Backoff | |
| `httpDelete` | DELETE request | same as GET | |
| `httpPost` | POST Request | same as GET, plus **Data** | Data is a string or a reference. |
| `httpPut` | PUT request | same as POST | |
| `httpPatch` | PATCH request | same as POST | |
| `httpPostFormData` | POST/PUT Form Data Request | same as GET, plus Form Data, File Data, File Data File Names, HTTP Method | Sends `multipart/form-data`. A file's filename is taken from its key. |

**YAML keys (observed, `httpPost` v108):** `connection`, `data`, `debugRequest`, `headers` (complex),
`ignoreSslErrors`, `includeFullResponse`, `maxRetries`, `queryParams` (complex), `responseType`,
`retryDelayMS`, `retryOnAllErrors`, `timeout`, `url`, `useExponentialBackoff`. No Max Redirects key appears in v108.

**Behaviour:**
- Response Type is `json`, `text` or `binary`.
- Include Full Response returns status and headers as well as the body, not just the data.
- Retries cover only HTTP 5xx and network errors, unless **Retry On All Errors** is set (useful for 429 and other 4xx responses).
- **Use Exponential Backoff** overrides Retry Delay.
- Timeout is in ms (docs example 30000). Max Redirects example is 5.
- Our step uses `maxRetries: '0'`, `retryDelayMS: '0'` and `timeout: ''`. The default timeout is UNVERIFIED.

Connection types: `apiKey` (Basic or Bearer `Authorization` header, on-prem capable), `basic` (on-prem capable),
`authorizationCode`, `clientCredentials`. The changelog also mentions a "Custom API Key" connection that the connection list doesn't include.

Source: https://prismatic.io/docs/components/http.md

### From `generic-router-export.yml` (2026-10-30)
- `httpPost` with `timeout: "60000"` (ms) and `includeFullResponse: "true"` (returns status/headers too).
- ⚠️ `debugRequest: "true"` logs the outgoing request, **payload included**, into execution logs (kept 14 days).
  Turn it off once a flow is stable if payloads carry customer data.
- `url` can be a **template** (`{{$step.results.…webhookUrl}}`) or a reference.
- The router's `callFlow` uses `errorConfig: ignore`: a failed POST doesn't stop the loop, and nothing records the failure.
