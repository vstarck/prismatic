<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Oracle NetSuite (`netsuite`)

| | |
|---|---|
| Component key | `netsuite` |
| Versions in our exports | v19 (13 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml |
| Docs | https://prismatic.io/docs/components/netsuite · `pdocs show '#397'` |
| Connections seen | oauthClientCredentials (config var "NetSuite Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `suiteQLQuery` ("SuiteQL Query"): used in 7 steps

> Execute a SuiteQL query through NetSuite's REST Web Services.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ⚠️ | `debugInput` | — | value | `"false"` |
| ⚠️ | `limitInput` | — | value | `"1000"` |
| ⚠️ | `offsetInput` | — | value | — |
| ⚠️ | `suiteQLInput` | — | reference | `ref:buildGetCreditMemoQuery.results` |
| ❓ | UNVERIFIED | Pagination | — | — |
| ❓ | UNVERIFIED | SuiteQL Payload | — | `See Example` |

**Results read by other steps as:** `<step>.results.data.items[0].id`, `<step>.results.data.totalResults`

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L375–398</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 19
    key: suiteQLQuery
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    debugInput:
      type: value
      value: 'false'
    limitInput:
      type: value
      value: '1000'
    offsetInput:
      type: value
      value: ''
    suiteQLInput:
      type: reference
      value: buildGetCreditMemoQuery.results
  name: Get Credit Memo
```

</details>

## `createRecord` ("Create Record"): used in 2 steps

> Create record of specified type.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ⚠️ | `debugInput` | — | value | `"false"` |
| ✅ | `payload` | Payload | reference | `ref:parseNsAccountData.results` |
| ✅ | `recordType` | Record Type | value | `"customer"` |

**Results read by other steps as:** `<step>.results.data.id`

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L1026–1046</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 19
    key: createRecord
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    debugInput:
      type: value
      value: 'false'
    payload:
      type: reference
      value: parseNsAccountData.results
    recordType:
      type: value
      value: customer
  name: Create Account
```

</details>

## `getRecord` ("Get Record"): used in 2 steps

> Get record of specified type.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ⚠️ | `debugInput` | — | value | `"false"` |
| ✅ | `expandSubResources` | Expand Sub-Resources | value | `"false"` |
| ⚠️ | `fields` | — | complex | — |
| ⚠️ | `id` | — | reference | `ref:getInvoiceId.results` |
| ✅ | `recordType` | Record Type | value | `"invoice"` |
| ✅ | `simpleEnumFormat` | Simple Enum Format | value | `"false"` |
| ❓ | UNVERIFIED | Fields to Return | — | `\["email", "companyname", "subsidiary"]` |
| ❓ | UNVERIFIED | Record ID | — | `107` |

**Results read by other steps as:** `<step>.results.data`

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L195–224</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 19
    key: getRecord
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    debugInput:
      type: value
      value: 'false'
    expandSubResources:
      type: value
      value: 'false'
    fields:
      type: complex
      value: []
    id:
      type: reference
      value: getInvoiceId.results
    recordType:
      type: value
      value: invoice
    simpleEnumFormat:
      type: value
      value: 'false'
  name: Get Invoice
```

</details>

## `rawRequest` ("Raw Request"): used in 2 steps

> Send raw HTTP request to NetSuite.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ✅ | `data` | Data | reference | `ref:buildCreditMemoUrl.results.body` |
| ⚠️ | `debugRequest` | — | value | `"false"` |
| ✅ | `fileData` | File Data | complex | — |
| ✅ | `fileDataFileNames` | File Data File Names | complex | — |
| ✅ | `formData` | Form Data | complex | — |
| ✅ | `headers` | ≈ Header | complex | `[Content-Type: "application/json"]` |
| ⚠️ | `maxRetries` | — | value | `"0"` |
| ✅ | `method` | Method | value | `"POST"` |
| ⚠️ | `queryParams` | — | complex | — |
| ✅ | `responseType` | Response Type | value | `"json"` |
| ⚠️ | `retryAllErrors` | — | value | `"false"` |
| ⚠️ | `retryDelayMS` | — | value | `"0"` |
| ✅ | `serviceType` | Service Type | value | `"record"` |
| ✅ | `timeout` | Timeout | value | — |
| ✅ | `url` | URL | reference | `ref:buildCreditMemoUrl.results.url` |
| ✅ | `useExponentialBackoff` | Use Exponential Backoff | value | `"false"` |
| ❓ | UNVERIFIED | Max Retry Count | — | `0` |
| ❓ | UNVERIFIED | Query Parameter | — | — |
| ❓ | UNVERIFIED | Retry On All Errors | — | `false` |
| ❓ | UNVERIFIED | Retry Delay (ms) | — | `0` |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L439–498</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 19
    key: rawRequest
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    data:
      type: reference
      value: buildApplyCreditmemoToInvoicePayload.results.body
    debugRequest:
      type: value
      value: 'false'
    fileData:
      type: complex
      value: []
    fileDataFileNames:
      type: complex
      value: []
    formData:
      type: complex
      value: []
    headers:
      type: complex
      value: []
    maxRetries:
      type: value
      value: '0'
    method:
      type: value
      value: PATCH
    queryParams:
      type: complex
      value: []
    responseType:
      type: value
      value: json
    retryAllErrors:
      type: value
      value: 'false'
    retryDelayMS:
# … truncated
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `oauth` "NetSuite OAuth Auth Code": inputs Authorize URL, Consumer Key (Client ID), Consumer Secret (Client Secret), Scopes, Token URL
- `oauthClientCredentials` "NetSuite OAuth Client Credentials": inputs Consumer Key (Client ID), Certificate ID (Key ID), Private Key for JWT, Scopes, Token URL
- `pollRecords` "New and Updated Records": inputs Additional Filter, Connection, Look-back Date, Record Type, Show New Records, Show Updated Records
- `selectRecord` "Select Record": inputs Connection, Pagination, Query, Record Field, Record Type
- `selectSuiteQl` "Select SuiteQL": inputs Connection, Key Field, Label Field, Pagination, SuiteQL Payload
- `deleteRecord` "Delete Record": inputs Connection, Record ID, Record Type
- `listRecord` "List Records": inputs Connection, Pagination, Query, Record Type
- `updateRecord` "Update Record": inputs Connection, Record ID, Payload, Record Type, Replace, Replace Selected Fields

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

Connections:
- `oauth`: NetSuite OAuth Auth Code (Authorize URL, Consumer Key, Consumer Secret, Scopes, Token URL). PKCE was added on 2026-03-24.
- `oauthClientCredentials`: NetSuite OAuth Client Credentials (Consumer Key (Client ID), Certificate ID (Key ID), Private Key for JWT, Scopes = `rest_webservices`, Token URL `https://<ACCOUNT_ID>.suitetalk.api.netsuite.com/services/rest/auth/oauth2/v1/token`).
  - **This is the one we use.** YAML input keys (observed): `clientId`, `keyId`, `privateKey`, `tokenUrl`. No scopes key was exported.

Trigger `pollRecords` (New and Updated Records). Data sources `selectRecord` and `selectSuiteQl`.

| Action key | Label | Inputs (labels) | Notes / YAML keys (observed, v19) |
|---|---|---|---|
| `createRecord` | Create Record | Connection, Payload, Record Type | **Used.** `connection`, `debugInput`, `payload`, `recordType` (`customer`, `invoice`). |
| `getRecord` | Get Record | Connection, Expand Sub-Resources, Fields to Return, Record ID (`eid:<extId>` for an external ID), Record Type, Simple Enum Format | **Used.** `connection`, `debugInput`, `expandSubResources`, `fields` (complex), `id`, `recordType`, `simpleEnumFormat`. |
| `suiteQLQuery` | SuiteQL Query | Connection, Pagination, SuiteQL Payload | **Used (7 steps).** v19 keys: `connection`, `debugInput`, `limitInput` (`'1000'`), `offsetInput`, `suiteQLInput`. The latest docs combine limit and offset into a "Pagination" object; see Discrepancies. |
| `rawRequest` | Raw Request | Connection, Data, File Data, File Data File Names, Form Data, Header, Max Retry Count, Method, Query Parameter, Response Type, Retry On All Errors, Retry Delay (ms), Service Type, Timeout, URL, Use Exponential Backoff | **Used (2 steps).** URL is a path **relative** to the base URL that the connection and Service Type (`record` or `query`) determine. Max Retry Count `0` means no retries. Observed keys: `connection`, `data`, `debugRequest`, `fileData`, `fileDataFileNames`, `formData`, `headers`, `maxRetries`, `method` (`POST`, `PATCH`), `queryParams`, `responseType`, `retryAllErrors` (**not** `retryOnAllErrors` as in HTTP), `retryDelayMS`, `serviceType`, `timeout`, `url`, `useExponentialBackoff`. |
| `updateRecord` | Update Record | Connection, Record ID, Payload, Record Type, Replace, Replace Selected Fields | |
| `deleteRecord` | Delete Record | Connection, Record ID, Record Type | |
| `listRecord` | List Records | Connection, Pagination, Query (`START_WITH`, `EQUAL`, `CONTAIN` …), Record Type | |

The changelog explains the differences from v19:
- 2026-01-23: per-action debug inputs were replaced by component-wide debug, so `debugInput` no longer exists in current docs.
- 2026-08-11: limit and offset were grouped into **Pagination**, and limit now defaults to 1000.

Source: https://prismatic.io/docs/components/netsuite.md
