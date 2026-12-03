<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Oracle NetSuite (`netsuite`)

| | |
|---|---|
| Component key | `netsuite` |
| Versions in our exports | v19 (13 steps), v23 (30 steps) |
| Used in | dacodes-stm/netsuite-v1.yaml, dealhub-dev/netsuite-v-1-export.yml |
| Docs | https://prismatic.io/docs/components/netsuite · `pdocs show '#408'` |
| Connections seen | oauthClientCredentials (config var "NetSuite Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `suiteQLQuery` ("SuiteQL Query"): used in 21 steps

> Execute a SuiteQL query through NetSuite's REST Web Services.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ⚠️ | `debugInput` | — | value | `"false"` |
| ⚠️ | `limitInput` | — | value | `"1000"` |
| ⚠️ | `offsetInput` | — | value | — |
| ✅ | `pagination` | Pagination | structuredObject | `structuredObject:{"limitInput":{"type":"value","value":"1000"}}` |
| ⚠️ | `suiteQLInput` | — | reference, value | `ref:buildGetCreditMemoQuery.results` |
| ❓ | UNVERIFIED | Query Parameters | — | `See Example` |
| ❓ | UNVERIFIED | SuiteQL Payload | — | `See Example` |

**Results read by other steps as:** `<step>.results.data.count`, `<step>.results.data.items`, `<step>.results.data.items.0`, `<step>.results.data.items[0].id`, `<step>.results.data.totalResults`

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L414–434</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 23
    key: suiteQLQuery
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    pagination:
      type: structuredObject
      value:
        limitInput:
          type: value
          value: '1000'
    suiteQLInput:
      type: reference
      value: buildGetCreditMemoQuery.results
  name: Get Credit Memo
```

</details>

## `createRecord` ("Create Record"): used in 8 steps

> Create record of specified type.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ⚠️ | `debugInput` | — | value | `"false"` |
| ✅ | `payload` | Payload | reference, value | `ref:parseNsAccountData.results` |
| ✅ | `recordType` | Record Type | value | `"customer"` |

**Results read by other steps as:** `<step>.results.data.id`

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L1403–1420</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 23
    key: createRecord
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    payload:
      type: reference
      value: parseNsAccountData.results
    recordType:
      type: value
      value: customer
  name: Create Account
```

</details>

## `getRecord` ("Get Record"): used in 7 steps

> Get record of specified type.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ⚠️ | `debugInput` | — | value | `"false"` |
| ✅ | `expandSubResources` | Expand Sub-Resources | value | `"false"` |
| ✅ | `fields` | ≈ Fields to Return | complex | — |
| ✅ | `id` | ≈ Record ID | reference, value | `ref:getInvoiceId.results` |
| ✅ | `recordType` | Record Type | value | `"invoice"` |
| ✅ | `simpleEnumFormat` | Simple Enum Format | value | `"false"` |

**Results read by other steps as:** `<step>.results.data`

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L240–266</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 23
    key: getRecord
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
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

## `rawRequest` ("Raw Request"): used in 4 steps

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

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L475–531</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 23
    key: rawRequest
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    data:
      type: reference
      value: buildApplyCreditmemoToInvoicePayload.results.body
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
      type: value
      value: '0'
    serviceType:
# … truncated
```

</details>

## `updateRecord` ("Update Record"): used in 2 steps

> Update record of the specified type.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ✅ | `id` | ≈ Record ID | reference, value | `"950116"` |
| ✅ | `payload` | Payload | value | `<text 3 lines, 41 chars>` |
| ✅ | `recordType` | Record Type | value | `"invoice"` |
| ✅ | `replace` | Replace | complex | — |
| ✅ | `replaceSelectedFields` | Replace Selected Fields | value | `"false"` |

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L4593–4622</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 23
    key: updateRecord
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    id:
      type: value
      value: '950116'
    payload:
      type: value
      value: |-
        {
          "custbody_gs_end_customer": "90674"
        }
    recordType:
      type: value
      value: invoice
    replace:
      type: complex
      value: []
    replaceSelectedFields:
      type: value
      value: 'false'
  name: Update Record
```

</details>

## `deleteRecord` ("Delete Record"): used in 1 step

> Delete record of the specified type.

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"NetSuite Connection"` |
| ✅ | `id` | ≈ Record ID | value | `"4977"` |
| ✅ | `recordType` | Record Type | value | `"invoice"` |

<details><summary>Example from <code>examples/dealhub-dev/netsuite-v-1-export.yml</code> L4488–4505</summary>

```yaml
- action:
    component:
      isPublic: true
      key: netsuite
      version: 23
    key: deleteRecord
  description: ''
  inputs:
    connection:
      type: configVar
      value: NetSuite Connection
    id:
      type: value
      value: '4977'
    recordType:
      type: value
      value: invoice
  name: Delete Record
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `oauth` "NetSuite OAuth Auth Code": inputs Authorize URL, Consumer Key (Client ID), Consumer Secret (Client Secret), Scopes, Token URL
- `oauthClientCredentials` "NetSuite OAuth Client Credentials": inputs Consumer Key (Client ID), Certificate ID (Key ID), Private Key for JWT, Scopes, Token URL
- `pollRecords` "New and Updated Records": inputs Additional Filter, Connection, Look-back Date, Record Type, Show New Records, Show Updated Records
- `selectRecord` "Select Record": inputs Connection, Pagination, Query, Record Field, Record Type
- `selectRecordType` "Select Record Type": inputs Connection
- `selectSuiteQl` "Select SuiteQL": inputs Connection, Key Field, Label Field, Pagination, Query Parameters, SuiteQL Payload
- `listRecord` "List Records": inputs Connection, Pagination, Query, Record Type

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
