# Built-in connectors for low-code flows

Reference for the logic, trigger, helper and application connectors that our low-code integrations use or are likely to use, with each one's action keys, input labels, behaviour and the YAML input keys seen in our exports.

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

> **⚠️ Action keys come from the docs, but input keys do not.** The docs give the exact **action key**
> (e.g. `branchOnExpression`), but only the **input LABEL** shown in the designer (e.g. "Condition").
> YAML `inputs:` keys often differ from the labels (the label "Response Body" maps to `jsonBody` on Stop Execution, and "Key" maps to `keyInput` on
> Persist Data). **Take input keys only from real exports.** A "YAML key (observed)" below was
> seen in `examples/dacodes-stm/netsuite-v1.yaml` or `integrations/fizzbuzz/integration.yaml`. Where no
> observed key is listed, the key is UNVERIFIED: do not guess it. Export an integration that
> uses the action and copy the key from there.

Conventions: step shape and input `{ type, value }` are described in `../yaml-format.md`. "vN" is the component version our exports pin, per step. The docs describe the **latest** version, so inputs can differ from older pinned versions (see NetSuite).

Versions observed: code@87, persist-data@33, cross-flow@2, netsuite@19, branch@37, stop-execution@23,
webhook-triggers@13, loop@21, sendgrid@82, http@108, sleep@7, prismatic@19, dealhub-billing@1 (private).

---

## 1. Logic

### Branch — key `branch`
v37 observed (11 steps, all `branchOnExpression`).

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `branchOnExpression` | If Condition is Met | Condition. **YAML key (observed): `conditions`** | One condition per named branch, plus an automatic `Else`. Conditions can be grouped with And/Or. |
| `branchOnValue` | If Value Equals | Branch Value Mapping; Input Value | Works like switch/case: each branch matches one value of Input Value (a config var or step output), and anything else goes to the generated `Else` branch. Not used in our exports, so YAML keys are UNVERIFIED. |
| `selectExecutedStepResult` | Select Executed Step Result | Step Result | Branches always converge after they run. This action returns the **first non-null** result from a list of steps, so steps after the convergence can read "whichever step ran". Not used in our exports, so YAML keys are UNVERIFIED. |

**YAML shape (observed).** `inputs.conditions = { type: complex, value: [ { name: <branch name>, type: complex, value: <expr> } ] }`.
The step's `branches:` list holds one entry per condition, plus `{ name: Else }`. The Else entry has no condition.
`<expr>` is a prefix array. Each operand is `{ name: '', type: reference|value|configVar, value }`.
- `[and, [exists, <ref>]]` (unary)
- `[and, [isTrue, <ref>]]` (unary)
- `[and, [greaterThan, <ref>, {type: value, value: '0'}]]` (binary, left then right)
- `[and, [isNotEmpty, <ref>, {type: value, value: ''}]]`: exported with an empty second operand.

Operator ids observed in YAML: `and`, `exists`, `isTrue`, `greaterThan`, `isNotEmpty`. The YAML ids
of the other operators below are UNVERIFIED. They look like camelCase forms of the UI names, but none has been seen in an export.

**If Condition is Met operators** (UI names; from the Branching article):

| Operator | Semantics |
|---|---|
| equals / does not equal | Loose equality, so type is ignored: `"5.2"`=`5.2`, `false`=`0`. Arrays and objects are compared deeply. Strings are case-sensitive. |
| exactly matches / does not exactly match | Strict equality, so type matters: `"5"`≠`5`. |
| is greater than / ≥ / is less than / ≤ | JS comparison operators. A string is cast to a number when compared with a number. Two strings compare by ASCII order (`"hello"` > `"World"`). `true`=1. |
| contained in / not contained in | True when the left value is in the right value. The right value must be an array or a string. Matching is case-sensitive and type-sensitive: `"2"` is not in `[1,2,3]`. |
| is empty | True for `""` or `[]`. |
| starts the string / does not start the string; ends the string / does not end the string | Tests whether the **right** string starts or ends with the **left** string. Case-sensitive. |
| is after / is before / is the same (date/time) | Each side can be an ISO string, epoch **ms**, or a JS `Date`. |
| is true / is false | is true checks truthiness. The values `false`, `"false"`, `"False"`, `"No"`, `"no"`, `"N"`, `"n"`, `0`, `null`, `undefined`, `NaN` and `""` count as false. Everything else is true, including `[]` and `{}`. |
| exists / does not exist | does not exist is true for `undefined`, `null`, `0`, `NaN`, `false` and `""`. Note that **`0` "does not exist"**. |

Source: https://prismatic.io/docs/components/branch.md ; https://prismatic.io/docs/integrations/low-code-integration-designer/branching.md#branch-if-condition-is-met-operators

### Cross Flow — key `cross-flow`
v2 observed (3 triggers, 11 invokes).

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `crossFlow` (trigger) | Cross Flow Trigger | none | Starts a flow that other flows invoke. Observed with `inputs: {}`. |
| `invokeFlow` | Invoke Flow | Data ("payload to send… Must be a string"); Flow Name. **YAML keys (observed): `data`, `flowName`** | `flowName` is a literal flow **name** (`type: value`). In our exports `data` is a `reference` to a code step's (object) results. |

Behaviour:
- The invoked flow reads the payload at `<trigger>.results.body.data`.
- **Synchronous** trigger (Response Type, which is flow `isSynchronous: true` in YAML): the caller waits, and the sibling must finish within **30 s**. **Asynchronous**: the caller continues without waiting, and the sibling can run up to 15 min.
- Each Invoke Flow step targets exactly one flow. To pick a flow dynamically, wrap several Invoke Flow steps in a Branch.
- A cross-flow trigger also has a webhook URL, but only a call through Invoke Flow links the executions (`lineage`, "View linked executions").
- The component blocks a flow from invoking **itself**. To do that anyway, POST to the flow's own trigger URL from an HTTP step (`results.webhookUrls.<Flow Name>`), or use Recursive Flow.
- Don't use persisted state to hand data to a sibling. The sibling starts before the caller has written its state, so send the data through `data` instead.

Source: https://prismatic.io/docs/components/cross-flow.md ; https://prismatic.io/docs/integrations/triggers/cross-flow.md

### Loop — key `loop`
v21 observed (`loopOverItems` only).

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `loopOverItems` | Repeat for Each | Items (an Array or Object, normally a reference). **YAML key (observed): `items`** | The body is in the step's `steps:` list. Each iteration exposes `<loopId>.currentItem` and `<loopId>.index` (0-based). All items should have the same type. |
| `loopNTimes` | Repeat X Times | Number of Iterations (example 1000) | Repeats N times or until a Break Loop. A common pattern is an outer page loop with a high N as an infinite-loop guard. YAML key UNVERIFIED. |
| `breakLoop` | Break Loop | none | Exits the **containing** loop. Execution resumes after that loop. |

**Results:** a loop's `results` is an array of the **last body step's** result, one per iteration.
A loop runs inside one execution, so the 15-minute limit applies. For larger data sets, use recursive flows or the large-data-sync pattern.

Source: https://prismatic.io/docs/components/loop.md ; https://prismatic.io/docs/integrations/low-code-integration-designer/looping (page header)

### Recursive Flow — key `recursive-flow`
Not used in our exports, so no YAML keys are known.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `recursiveTrigger` (trigger) | Recursive Trigger | Default Cursor Value; Run on Deploy? | Accepts a POST of `{"cursor": "…"}` and saves the cursor to **execution state**. With no cursor (a manual run, a webhook call without a body, a schedule, or a deploy), it uses Default Cursor Value, e.g. `0` or `1970-01-01T00:00:00Z`. |
| `getCursor` | Get Recursive Cursor | none | Reads the current cursor from execution state. Often placed at the top of a loop. |
| `setCursor` | Set Recursive Cursor | Cursor | Writes the cursor for the next loop iteration or next invocation. |
| `invokeRecursive` | Invoke Recursive Trigger | none | Starts a **new execution** of the current flow with the current cursor. Executions are linked through lineage. |

Semantics: the pattern processes data in serial chunks so each execution stays under the 15-minute limit. You must add a path that skips `invokeRecursive` once the work is done, or the flow loops forever.
To stop a runaway flow, put a Stop Execution at the top of the flow and save it, or disable the instance.
"Run on Deploy?" runs again on **every** redeploy, so the flow must be idempotent (for example, keep a flag in flow state).

Source: https://prismatic.io/docs/components/recursive-flow.md ; llms-full #272 Processing Data with Recursive Flows

### Sleep — key `sleep`
v7 observed.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `sleep` | Sleep | Milliseconds. **YAML key (observed): `ms`** | Pauses for the given number of ms, and counts toward the 15-minute execution limit. The docs discourage it: poll a status endpoint instead. We use `40000` in Integration Router, between an async HTTP call to a flow and a Prismatic `executionResult` query. |

Source: https://prismatic.io/docs/components/sleep.md

### Stop Execution — key `stop-execution`
v23 observed (9 steps).

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `stopExecution` | Stop Execution | Response Content Type; HTTP Headers; Response Body; HTTP Status Code. **YAML keys (observed): `contentType`, `headers` (complex), `jsonBody`, `statusCode`** | Ends the execution. In a **synchronous** flow, the status code, headers and body become the HTTP response. We use status codes 200, 400 and 404, with `jsonBody` as a reference. |

Behaviour notes:
- A synchronous flow returns 200 by default. Ending it with Stop Execution is the documented low-code way to return another status code.
- If the last step is a Stop Execution, or any step that returns `statusCode`, the usual redirect to the result does **not** happen, and the docs say "the caller receives a `null` response body". This contradicts the Response Body input; see Discrepancies.
- Synchronous calls must finish in **29 s** (API Gateway). Results over 5 MB are returned as a 303 to S3.
- The docs don't say whether a stopped execution is recorded as success or failure. UNVERIFIED.

Source: https://prismatic.io/docs/components/stop-execution.md ; https://prismatic.io/docs/integrations/triggers/webhook/synchronous-and-asynchronous.md

---

## 2. Triggers

### Universal Webhook — key `webhook-triggers`
v13 observed (4 flows, plus fizzbuzz).

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `webhook` (trigger) | Universal Webhook | Response Body; Response Content Type; Additional Response Headers; Response Status Code. **YAML keys (observed): `body`, `contentType`, `headers` (complex), `statusCode`** | Each flow gets its own URL per instance unless Endpoint Configuration sets shared endpoints. All four inputs are `''`/`[]` in our exports, so the default response applies. |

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

### Schedule Trigger — key `schedule-triggers`
Not used in our exports.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `schedule` (trigger) | Schedule | none listed on the connector page | The Schedule Triggers article describes a **Schedule** setting: every X minutes, hours, days or weeks, or a Custom **cron** string read in **UTC**. It can come from a config var of type *Schedule*, or from a string config var whose value a code data source generates, which lets you stagger customers' schedules. Choosing **Never** disables the schedule, so the flow only runs manually. Turning on "Enable Singleton Executions" under **Flow control** skips a scheduled run while the previous one is still running. |

How the schedule is stored in low-code YAML is **UNVERIFIED**. The `schedule: {value|configVar}` syntax in the docs is for code-native integrations.

Source: https://prismatic.io/docs/components/schedule-triggers.md ; https://prismatic.io/docs/integrations/triggers/schedule.md

### Management Trigger — key `management-triggers`
Not used in our exports.

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `instanceDeploy` (trigger) | Instance Deploy | none | Runs on **every** deploy, including after a config change or a version bump, so it must be idempotent ("create or update" webhooks). |
| `instanceRemove` (trigger) | Instance Remove | none | Runs when an instance is deleted. Use it to clean up what deploy set up. |
| `userLevelConfigDeploy` (trigger) | User Level Config Deploy | none | Runs when a user-level config is completed. |
| `userLevelConfigRemove` (trigger) | User Level Config Remove | none | Runs when a user-level config is removed. |

Source: https://prismatic.io/docs/components/management-triggers.md ; https://prismatic.io/docs/integrations/triggers/management (page header)

---

## 3. Helpers

### Code — key `code`
v87 observed (64 `runCode` steps, 8 `runCodeJsonForm` data sources).

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `runCode` | Code Block | Code. **YAML key (observed): `code`** | `module.exports = async (context, stepResults) => ({ data })`. See below. |
| `runCodeTrigger` (trigger) | Code Block Trigger | Code | Custom trigger logic. |
| `runCodeJsonForm` / `runCodePicklist` / `runCodeString` / `runCodeObjectSelection` (data sources) | Code Block JSON Form / Picklist / String / Object Selection | Code; Connection; Context Value. **YAML keys (observed, jsonForm): `code`, `connection`, `contextValue`** | Used as `dataSource` on config vars. `contextValue` was seen as `type: template`. |

Connection types: `apiKey`, `apiKeySecret`, `basic`, `authorizationCode`, `clientCredentials`, `privateKey`.

**Context:** `context` provides:
- `logger`, `debug`, `configVars` (connections are under `.fields`)
- persisted state: `instanceState` (flow), `crossFlowState`, `integrationState`, `executionState`
- `stepId`, `executionId`, `webhookUrls`, `webhookApiKeys`, `invokeUrl`
- `customer`, `user`, `integration`, `instance`, `flow`

**Results:** `stepResults.<stepId>.results` holds earlier steps' output. Return `{ data }`; types are kept. A step can also return:
- `contentType` (with a Buffer, for binary data)
- `statusCode` and `headers` (for synchronous responses)
- `crossFlowState`, etc. (a `null` value deletes the key)

**Limits:**
- `require("pkg@ver/file")` loads packages from the unpkg CDN, falling back to jsDelivr. Pin a version, and use a self-contained file.
- Node built-ins load locally, without the CDN.
- `spectral` is in scope automatically.
- Log lines are truncated at 4096 chars.

Source: https://prismatic.io/docs/components/code.md ; https://prismatic.io/docs/integrations/low-code-integration-designer/code-step.md

### Log — key `log`

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `writeLog` | Write Log Message | Log Level (`debug`, `info`, `warn`, `error`); Log Message | Writes one log line. |
| `writeMetric` | Write Metric(s) | Metrics | Sends metrics to an external log provider (log streaming). |

Source: https://prismatic.io/docs/components/log.md

### Persist Data — key `persist-data`
v33 observed.

The connector has four **scopes**, and each scope has the same 13 actions. Action keys follow the pattern `<verb><Scope><Noun>`, where Scope is `Execution`, `Instance` (= **Flow**), `CrossFlow` or `Integration`:

| Action key (Flow scope shown) | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `saveInstanceValue` | Flow - Save Value | Key/Values; Key; Value. **YAML keys (observed): `dynamicValues` (complex, Key/Values), `keyInput`, `valueInput`** | When Key/Values is set, Key and Value are **ignored**. |
| `getInstanceValue` | Flow - Get Value | Default Value; Key. **YAML keys (observed): `defaultValueInput`, `keyInput`** | Returns the default value when the key is missing (otherwise `null`, per the persist-data article). |
| `appendInstanceValueToList` | Flow - Append Value To List | Key; Value. **YAML keys (observed): `keyInput`, `valueInput`** | Creates the list if it doesn't exist. |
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

### HTTP — key `http`
v108 observed (1 `httpPost`).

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

### Other helpers (not used in our exports; no YAML keys known)

| Connector — key | Action key: label (inputs) |
|---|---|
| Collection Tools — `collection-tools` | Lists: `append`, `concatenate`, `count`, `create`, `deduplicate`, `filter`, `first`, `last`, `length`, `flatten`, `chunks`, `remove`, `sort`, `takeFirst`, `takeLast`, `selectItemFromList`, `aggregate`. `map` has a (Transform (map) Function, Filter Function, Context Data, List). Objects: `createObject` (Key & Value Pairs), `addKey`, `addMultipleKeys`, `toObject` / `fromObject` (KV list ↔ object), `fieldValueMapping`. `combineCollections` is deprecated. Also `processInOrder` for in-order processing across executions (Collection ID, Collection Length, Item, Item Index), `validateJsonSchema` and `validateXmlSchema`. Source: https://prismatic.io/docs/components/collection-tools.md |
| Change Data Format — `change-data-format` | `convertTo{Boolean,Int,Number,String}`. Convert between formats: `csvTo{Json,Xml,Yaml}`, `jsonTo{Csv,Xml,Yaml}`, `xmlTo{Csv,Json,Yaml}`, `yamlTo{Csv,Json,Xml}`, and `binaryTo{Csv,Json,Xml,Yaml}` (labelled "JavaScript Object to …"). Deserialize: `deserializeFrom{Json,Xml,Yaml,Csv,Binary}`, `deserializeFormData`, `deserializeJsonl`; serialize: `serializeFormData`, `serializeJsonl`; plus `prettyPrint`. Main input is Data. CSV actions add CSV Header and Un-Flatten CSV Keys; XML actions add "Parse numbers as strings?". Source: https://prismatic.io/docs/components/change-data-format.md |
| Date/Time — `datetime` | `adjustDateTime` (Date/Time, Days, Hours, Minutes, Seconds); `convertToEpoch` (Date/Time, Display Epoch In Seconds); `convertToISOString` / `convertToLocalISOString` (Date/Time, Time Zone); `convertFromEpoch` (Epoch Timestamp in Seconds, Epoch Timestamp); `formatDateTime` (Date/Time, Format, Time Zone); `getCurrentDateTime`: now in UTC (Display Epoch In Seconds). Source: https://prismatic.io/docs/components/datetime.md |
| JSONata — `jsonata` | `transform` (Data, Expression): applies a JSONata expression, e.g. `$sum(example.value)`. Source: https://prismatic.io/docs/components/jsonata.md |
| Math — `math` | `add`, `subtract`, `multiply`, `divide`, `hypot` (Numbers); `min` / `max` (Dynamic Numbers, Numbers); `pow` (Base, Exponent); `log` (Exponent Base, Number); `random` / `randomInt` (Max, Min); `evaluate` (Expression, e.g. `2 * 3 + 7`). Unary functions (Number): `abs`, `ceil`, `floor`, `round`, `trunc`, `sqrt`, plus trig and others. Source: https://prismatic.io/docs/components/math.md |
| Text Manipulation — `text-manipulation` | `split` (Separator, Text); `splitLines`; `join` (Separator, Strings); `joinLines`; `replace` / `replaceMultipleSubstring` (find and replace); `slice` (Slice start, Slice stop, Text); `match` (Regex, Regex Flags, Text); `trim`, `lowerCase`, `upperCase`, `stringLength`, `htmlEncode` / `htmlDecode` (Text); `encodeBase64` (Text or file) / `decodeBase64`. Source: https://prismatic.io/docs/components/text-manipulation.md |
| Data Mapper — `data-mapper` | `valueListMapper`: maps each item of a list through a map (Input Value List, Value Map); `valueMapper`: maps one value (Input Value, Value Map). Source: https://prismatic.io/docs/components/data-mapper.md |
| Process Data — `process-data` | `deDuplicate` (Data, Key Field Names): takes a list sorted descending and returns only the items not processed in earlier executions. Source: https://prismatic.io/docs/components/process-data.md |
| Result Placeholder — `result-placeholder` | `actions`: Mock Result (Code). Returns the input as a string, or as an object if it is valid JSON. Use it as a stand-in for a step that isn't built yet. Source: https://prismatic.io/docs/components/result-placeholder.md |
| CSV — `csv` | `parse` (CSV Data, Delimiter, Ignore Headers); `generateFromObject` (Delimiter, Include Header?, Input Array of flat objects); `generate` (deprecated: Delimiter, Data). Source: https://prismatic.io/docs/components/csv.md |
| UUID — `uuid` | `generateUUID`: v4 (Lower / Upper Case UUID, Remove dashes?); `emptyUUID`: nil UUID. Source: https://prismatic.io/docs/components/uuid.md |
| Hash — `hash` | Trigger `hmacWebhookTrigger` validates an HMAC header (HMAC Hash Function, HMAC Header Name, Secret Key, and the same response inputs as the webhook). `computeHash` (Hash Function, Message); `computeHmac` (Hash Function, Message, Secret Key); `compute<alg>` (Message), with the algorithm in lowercase, e.g. `computesha256`, `computemd5` or `computesha3-256`. Source: https://prismatic.io/docs/components/hash.md |

---

## 4. Application connectors used by our integrations

FizzBuzz uses only code, loop and webhook-triggers. The application connectors below appear only in `netsuite-v1.yaml`.

### Oracle NetSuite — key `netsuite`
v19 observed (13 steps plus the connection).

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

### SendGrid — key `sendgrid`
v82 observed (1 step, in the Report Error flow).

Connection: `apiKey` (API Key). Its config var is "SendGrid Connection", and the connection's YAML input key wasn't checked.

Triggers:
- `eventWebhook`: creates and manages its webhook subscription.
- `pollChangesTrigger`: activity feed.
- `webhook`: manual setup.

Data sources: `sendGridListsDataSource`, `selectWebhook`.

| Action key | Label (one line) |
|---|---|
| `sendEmail` | **Used.** Send Email to one or more recipients. Inputs: Attachment Details, BCC, CC, Attachment Content, File Name, From Email, From Name, HTML, Multiple Attachments, Personalizations, Reply To Email, Reply To Name, Connection, Subject, Subscription Tracking, Text, To. To, CC and BCC take comma-separated addresses. From Email must be a verified sender. **YAML keys (observed, v82):** `sendGridConnection`, `to`, `cc`, `bcc`, `fromEmail`, `fromName`, `replyToEmail`, `replyToName`, `subject`, `text`, `html`, `personalizations` (`'[]'`), `subscriptionTracking`, `content`, `fileName`, `fileType`, `disposition`, `contentId`, `multipleAttachments`. v82 has separate `fileType`, `disposition` and `contentId` inputs, while the latest docs group them under "Attachment Details". |
| `sendEmailWithDynamicTemplate`, `sendMultipleEmails` | Send using a dynamic template, or send a separate email to each recipient. |
| `addOrUpdateContact`, `getContactsByEmails`, `initiateContactsImport`, `getImportStatus`, `createList`, `getAllLists`, `getListById`, `getAllFieldDefinitions` | Manage contacts, lists and custom fields. |
| `createWebhook`, `getWebhook`, `listWebhooks`, `updateWebhook`, `deleteWebhook`, `testWebhook`, `toggleSignatureVerification`; `rawRequest` | Manage Event Webhooks; send a raw HTTP request. |

Source: https://prismatic.io/docs/components/sendgrid.md

### Prismatic — key `prismatic`
v19 observed (1 step, in Integration Router).

Connection: `apiKey`, labelled "Prismatic Refresh Token" (Refresh Token from `prism me:token --type refresh`; optional Tenant ID). YAML input key (observed): `apiKey` (empty in the export).

Data sources: `selectCustomer`, `selectFlow`, `selectInstance`, `selectIntegration`.

| Action key | Label (one line) |
|---|---|
| `rawRequest` | **Used.** Raw GraphQL Request. Inputs: Connection, Query or Mutation, GraphQL Variables. **YAML keys (observed):** `connection`, `query` (we send an `executionResult(id:)` query), `variables` (complex, `name` = variable name, value = reference). |
| `getExecution`, `getCustomer`, `getInstance`, `getIntegration`, `getCurrentUser` | Get the named object. |
| `listCustomers`, `listInstances`, `listIntegrations`, `listFlows`, `listComponents` | List objects, with filters and cursor inputs. |
| `deployInstance`, `disableInstnce` (sic), `updateInstance` | Manage instances. |
| `importIntegration` (YAML Definition), `publishIntegration`, `updateIntegration`, `testFlow` | Manage integrations. These are **destructive**, so they need human approval per AGENTS.md. |

Source: https://prismatic.io/docs/components/prismatic.md

### dealhub-billing (private) — `isPublic: false`
v1. This is our own custom component, so it isn't in the Prismatic docs.
- Observed actions: `dealhubCallback` (`connectionInput`, `debugInput`, `entity`, `entityData`, `entityId`) and `getAccount` (`accountExtIdInput`, `connectionInput`, `debugInput`).
- Our steps use `errorConfig.errorHandlerType: ignore`.
- Connection config var: "Dealhub Billing Connection Stage".

---

## Discrepancies and open questions

1. **Branch `isNotEmpty`** shows up in our YAML, but the docs list only "is empty". The YAML ids of the other operators, of `or`, and of `branchOnValue` / `selectExecutedStepResult` are unverified.
2. **Cross Flow `data`** "must be a string" according to the docs, but our exports pass object references, apparently without problems. The shape of the result that `invokeFlow` returns when the sibling is synchronous is unverified (code-native returns `response.data`).
3. **Stop Execution response body.** The connector offers a Response Body input (`jsonBody`), but the sync-invocation article says a final Stop Execution gives the caller a `null` body. Test this before relying on the body. The docs also don't say whether a stopped run counts as success or failure.
4. **Version drift.** The docs describe the latest component versions, and our exports pin older ones:
   - NetSuite v19 has `debugInput`, `limitInput` and `offsetInput` instead of "Pagination".
   - SendGrid v82 has separate attachment inputs.
   - HTTP v108 has no Max Redirects key.

   Upgrading a component in the designer will probably change the input keys. Re-export after an upgrade.
5. **Inconsistent retry keys.** HTTP uses `retryOnAllErrors`, but NetSuite rawRequest uses `retryAllErrors`. This is one more reason never to guess keys.
6. **Schedule trigger.** The connector page lists no inputs, and the low-code YAML for a schedule (fixed, config var or Never) hasn't been seen.
7. **Persist Data.** "Flow" actions have `Instance` in their keys. `Initialize Items` saves `''` and then `appendInstanceValueToList` appends to it; the docs don't say how appending to a non-list value behaves. The default `null` behaviour of Get Value when no default is given comes from the article, not from the connector page.
8. **HTTP defaults.** The docs give examples (timeout 30000, retries 3, 5 redirects), not confirmed defaults. Behaviour of an empty `timeout: ''` is unverified.
9. **Tooling note.** `pdocs connector 'data mapper'` misses `valueMapper` and its "Value Map" input, because a code fence inside a table cell breaks the parser. Other connectors may have the same gap, so check with `pdocs show` when in doubt.
10. **Page URLs.** The dump's page headers mostly read "URL unknown". The `Source:` URLs are links found in the page text, except Loop's looping article and the Management Triggers article, whose URLs come from page headers.
