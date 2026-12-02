# Low-code steps and data: references, branching, looping, code steps, error handling, raw requests

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

YAML keys below come from `docs/prismatic/yaml-format.md` or from the sandbox export
`examples/dacodes-stm/netsuite-v1.yaml` (read via `tools/iview`). Everything else is a **UI label**.
Anything marked `UNVERIFIED` has not been seen in an export.

## 1. Step anatomy

- A flow is a **trigger step** followed by steps that run **serially, top to bottom**. Control flow comes
  only from **branch** and **loop** steps.
- **If a step throws, the execution stops**, unless that step's error handling says otherwise (§7).
- Each step invokes one **component action**. The component version is **pinned per step** (YAML
  `action.component.version`). In the UI, "Component Versions" lets you run the latest version or any older one.
- **Default step name** is the action's name. Duplicates get a numeric suffix. The export has `Stop Execution`,
  `Stop Execution 2`, `Stop Execution 4`, and ids such as `createAccount2`. Rename steps to describe what they do,
  but renaming changes the reference id (§2).
- UI operations: Duplicate (copies the configured inputs), Change Step Action (you re-enter the inputs),
  drag to reorder, and a Details tab for name and description.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/steps

## 2. Step results and the step id

**Result shapes** (what a later step receives):

| Shape | Notes |
|---|---|
| Primitive | string, boolean, number, or an array of primitives |
| Object | Address sub-values with `.dot` or `["bracket"]` notation, e.g. `results.key2[1]` |
| Binary file | `{ data: Buffer, contentType: "image/png" }` |
| Mixed | A JSON object whose properties are `{data, contentType}` objects, so JSON plus files |

**Step id (reference name).** The docs say only that "alphanumeric characters of step names are converted to
camelCase" (`Download JSON from API` → `downloadJsonFromApi`). The more precise rule in yaml-format.md
(split on non-alphanumerics, lowercase each word, inner capitals are not boundaries) is consistent with that
example. Step names must be unique **within a flow**. The export reuses names across flows, for example
`Loop Over Items` in two flows, both with id `loopOverItems`.

**Reference paths** (the YAML `reference` value, also the code-step `stepResults` path):

| What | Path |
|---|---|
| Action result | `<stepId>.results[.path]`, e.g. `getNsAccount.results.data.items[0].id` (bracket index seen in the export) |
| Webhook trigger body | `<triggerId>.results.body.data[...]` (export: `trigger.results.body.data.id`) |
| Trigger headers | `<triggerId>.results.headers.<header-name>` |
| Sibling flow URLs | `<triggerId>.results.webhookUrls.<Flow Name>` |
| Loop current item / index | `<loopId>.currentItem[...]`, `<loopId>.index` (no `.results`) |
| Loop output (after the loop) | `<loopId>.results` |
| Cross-flow payload | the invoked flow's `<triggerId>.results.body.data` |

Components rarely return serialized JSON, so `JSON.parse` is rarely needed.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/passing-data-between-steps ;
https://prismatic.io/docs/integrations/low-code-integration-designer/code-step ;
https://prismatic.io/docs/integrations/triggers/cross-flow

## 3. Step inputs

Each input is one of four forms. The YAML `type` column comes from yaml-format.md and the export.

| UI form | YAML `type` | Meaning |
|---|---|---|
| Value | `value` | Static string, the same for every customer. Booleans and numbers are strings too (`'false'`, `'0'`). |
| Reference | `reference` | The result of a previous step (paths in §2) |
| Config variable | `configVar` | A config var by key/name, set per customer |
| Template | `template` | A string that mixes static text, config vars and step references |
| (collections / conditions) | `complex` | A list of `{ name?, type, value }` items |

- **Required** inputs show `*` in the UI.
- **Multi-line values:** the docs recommend the Text Manipulation **Join Lines** action rather than literal newlines.
- **Template syntax** (verified in a real export, `generic-router-export.yml`; the docs show it only in screenshots):
  `{{$<stepId>.results.<path>}}`, either as the whole value or embedded in text, including multi-line text such as a GraphQL
  query. Example: URL = `{{$getWebhookUrl.results.data.data.instance.flowConfigs.nodes.0.webhookUrl}}`.
  - `{{#<inputKey>}}` is a different syntax, used in **connection** template inputs (connector authoring).
  - Config-var placeholder syntax inside a template: **UNVERIFIED**.
  - Raw request docs warn that building query strings by template concatenation has URL-encoding problems.
    Use the action's Query Parameters input instead.
- **Action input types** (what you will meet as a low-code user): `string`, `text` (textarea), `password`
  (obscured), `boolean`, `code` (an editor, possibly with a language), `conditional` (the branch condition
  builder), `date`, `timestamp`, `number` (integer), `float`, `connection`, plus dropdowns (a fixed `model`
  list). Collections:
  - `valuelist`: the action receives `string[]`. YAML shape UNVERIFIED (probably a `complex` list without `name`).
  - `keyvaluelist`: the action receives `[{key, value}]`. In YAML it is a `complex` list whose items carry
    `name` as an input. From the export:
    `{type: complex, value: [{name: {type: value, value: Content-Type}, type: value, value: application/json}]}`.
    An empty collection is `{type: complex, value: []}`.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/passing-data-between-steps ;
llms-full #148 Step Inputs ; llms-full #402 OpenAI Connector ; llms-full #141 Custom Connections

## 4. Branching (component `branch`)

| Action (UI) | Key | Inputs (UI labels) | Use |
|---|---|---|---|
| If Condition is Met | `branchOnExpression` | Condition | if / else-if / else on comparisons |
| If Value Equals | `branchOnValue` | Branch Value Mapping, Input Value | switch/case on one value (a config var or a step result) |
| Select Executed Step Result | `selectExecutedStepResult` | Step Result | after branches converge, returns the first non-null result among the listed steps |

**Semantics**
- Branches are evaluated **in order**, and the first match wins (the fuel example uses `<50`, then `<100`, then Else).
- An **Else** branch always exists. It runs when nothing matches. For `branchOnValue`, use Else to
  log an error or stop on an unknown value.
- Branches **always converge**. Execution continues after the branch step. Steps inside a branch that did
  not run have no result, so after convergence use **Select Executed Step Result** instead of referencing
  branch-internal steps directly.
- Conditions combine with **And** / **Or** groups, e.g. `(foo > 500 and bar <= 20) or ("b" in [...])`.
- One Invoke Flow step targets one fixed flow. To pick a flow dynamically, branch to several Invoke Flow steps.

**YAML shape (`branchOnExpression`, observed).** `inputs.conditions` is a `complex` list with one
`{name: <branch name>, type: complex, value: <expr>}` per branch. Expressions are prefix arrays. Each operand is
`{name: '', type: reference|value|configVar, value}`:

```yaml
value: [and, [greaterThan, {name: '', type: reference, value: getNsAccount.results.data.totalResults},
                           {name: '', type: value, value: '0'}]]
```
The step's `branches:` list holds `{name, steps}` for each condition plus `Else`.
The YAML for `branchOnValue` is UNVERIFIED.

**Operators** (YAML key where it was observed in the export, otherwise UNVERIFIED):

| UI operator | YAML | Semantics / gotchas |
|---|---|---|
| equals / does not equal | UNVERIFIED | **Loose**: `"5.2"` == `5.2`, `false` == `0`, and arrays/objects compare deeply. Case-sensitive strings. |
| exactly matches / does not exactly match | UNVERIFIED | Strict, type-aware: `"5"` ≠ `5` |
| is greater than (or equal to) | `greaterThan` (`>=`: UNVERIFIED) | JS `>`. Strings are cast to numbers when compared with numbers. Otherwise strings compare by ASCII (`"hello" > "World"`). `true` > `false`. |
| is less than (or equal to) | UNVERIFIED | Same casting rules |
| contained in / not contained in | UNVERIFIED | Right side must be a string or an array. Case-sensitive. Type-strict for arrays (`"2"` is not in `[1,2,3]`). |
| is empty | UNVERIFIED | `""` or `[]` |
| is not empty | `isNotEmpty` | Seen in the export. Not listed in the docs' operator list. |
| starts / does not start the string | UNVERIFIED | The right field starts with the left field. Both must be strings. Case-sensitive. |
| ends / does not end the string | UNVERIFIED | The right field ends with the left field |
| is after / is before / is the same (date/time) | UNVERIFIED | Accepts ISO strings, epoch **milliseconds**, or JS `Date` |
| is true / is false | `isTrue` | Truthy: `true`, `"true"`, `"True"`, `"Yes"`, `"yes"`, `"Y"`, `"y"`, any non-empty string, any non-zero number, any array or object (even `[]`/`{}`). Falsy: `false`, `"false"`, `"False"`, `"No"`, `"no"`, `"N"`, `"n"`, `0`, `null`, `undefined`, `NaN`, `""`. |
| exists / does not exist | `exists` | "does not exist" is true for `undefined`, `null`, **`0`**, `NaN`, **`false`**, `""`. So `exists` is false for `0` and `false`. |
| And / Or | `and` (`or`: UNVERIFIED) | Group combinators |

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/branching ;
https://prismatic.io/docs/components/branch

## 5. Looping (component `loop`)

| Action (UI) | Key | Input | Notes |
|---|---|---|---|
| Repeat for Each | `loopOverItems` | Items (`inputs.items`) | Must be an **Array or Object**, usually a reference. All items should be of the same type. |
| Repeat X Times | `loopNTimes` | Number of Iterations (docs example `1000`) | Runs N times or until Break Loop. YAML input key UNVERIFIED. |
| Break Loop | `breakLoop` | none | Exits the **containing** loop. Execution resumes after it. |

- Inside the loop body (the YAML `steps:` of the loop step), use `<loopId>.currentItem` and `<loopId>.index`
  (0-based). In a code step: `async ({ logger }, { loopOverUsers: { currentItem, index } }) => ...`.
- **Loop result:** after the loop, `<loopId>.results` is an array of the **last body step's result**, one
  element per iteration.
- **Memory gotcha:** that array lives in memory. A 50 KB last result × 10,000 iterations is 500 MB. End
  large loops with a no-op code step returning `{ data: null }`.
- Avoid logging inside loops that run thousands of times, because the logger buffers in memory.
- A loop runs inside one execution, so the 15-minute limit applies (§9). For big data sets, see `patterns.md`.
- Nested loops are allowed (the paginated-API pattern uses Repeat X Times around Repeat for Each). For an
  accumulator across iterations, use Persist Data **Execution** actions, e.g. `appendExecutionValueToList`,
  `saveExecutionValue`, `getExecutionValue`.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/looping ;
https://prismatic.io/docs/components/loop ; https://prismatic.io/docs/integrations/memory-management

## 6. Code step (component `code`, action `runCode`, YAML `inputs.code.value`)

Use a code step for short, integration-specific, dependency-free logic. Write a custom connector instead
when the code needs libraries, unit tests, reuse, or credential handling.

**Signature** (the default stub):
```js
module.exports = async ({ logger, configVars }, stepResults) => {
  return { data: null };
};
```
It must export an **async** function. The first argument is `context`, the second is `stepResults`.

**`context` properties**

| Property | Content |
|---|---|
| `logger` | `debug`, `info`, `warn`, `error`. Lines are **truncated after 4096 chars**. |
| `debug` | Debug-mode helpers (timing and memory, e.g. `debug.memoryUsage`) |
| `configVars` | All config vars **by display name**: `configVars["Acme ERP Base URL"]`. Connections are objects: `configVars["Acme ERP Connection"].fields.apiKey` (OAuth tokens: see the connections docs). |
| `executionState`, `instanceState` (= **flow** state), `crossFlowState`, `integrationState` | Persisted state (below) |
| `stepId`, `executionId` | IDs of the current step and execution |
| `webhookUrls`, `webhookApiKeys` | Sibling flows' URLs and API keys, keyed by flow name |
| `invokeUrl` | The URL used to invoke the integration |
| `customer` | `{ id, name, externalId }` |
| `user` | `{ id, name, email, externalId }`. Only with user-level configuration. |
| `integration` | `{ id, name, versionSequenceId }` |
| `instance`, `flow` | `{ id, name }` |

**`stepResults`** is an object with every previous step by id: `stepResults.fetchUsersList.results`,
`stepResults.<trigger>.results.body.data`, `stepResults.<loop>.currentItem`.

**Return shape**
- `{ data: <any> }`. The type is preserved for the next step, which references `<codeStepId>.results`.
- Binary: `{ data: Buffer, contentType: "application/pdf" }`. Convert a `Uint8Array` with `Buffer.from(...)`.
- State writes: add `executionState | instanceState | crossFlowState | integrationState: { key: value }` to the
  return object, or mutate `context.crossFlowState["k"] = v`. A `null` value **deletes** the key.

**Runtime**
- Node.js **22**, with **`fetch`** built in. Built-in Node modules (`crypto`, `path`, …) work through `require`.
- `spectral` (`@prismatic-io/spectral`) is a global, e.g. `spectral.util.types.toBool(x)`.
- **npm modules:** `require("pkg@version/path/file.js")` is fetched at runtime from **UNPKG, with jsDelivr as fallback**.
  The file must be a single self-contained bundle with no further `require`. Pin versions; without a version
  you get the latest. If both CDNs are down the step fails, and every execution re-downloads the module.
  Docs advise custom connectors for production dependencies.
- No code-step-specific time or memory limit is documented. Runner limits apply (§9).

**Persisted state levels**

| Level | `context` key | Scope / lifetime |
|---|---|---|
| Execution | `executionState` | This execution only. Starts as `{}`. Temporary variables and accumulators. |
| Flow | `instanceState` | One flow of one instance, across executions |
| Cross-flow | `crossFlowState` | All flows of one instance |
| Integration | `integrationState` | All flows of **all instances** (all customers) |

- Flow, cross-flow and integration state are **loaded at start and written at the end of a successful execution**,
  whole (not key by key) and only if they changed. Consequences:
  - Concurrent executions: the last writer wins.
  - A cross-flow callee does **not** see state that its caller has not yet committed. Pass data in the Invoke Flow payload instead.
  - A failed execution persists **nothing**.
- Combined flow, cross-flow and integration state is limited to **64 MB** of JSON. Beyond that the execution fails:
  `persisted state exceeded maximum limit of 67108864 bytes`. Use S3, a database or a KV store for large data,
  and a FIFO queue for ordered work.
- Persist Data actions observed in the export: `persist-data/saveInstanceValue` (inputs `keyInput`,
  `valueInput`, `dynamicValues`) and `getInstanceValue` (`keyInput`, `defaultValueInput`). **Get Value** returns
  `null` (or the default) when the key is unset. Action keys follow the pattern
  `{save|get|remove|increment|decrement}{Execution|Instance|CrossFlow|Integration}Value`,
  `append…ValueToList`, `append…ValuesToList`, `add…ValueToSet`, `save…CurrentTime`, `list…Keys`, and `getUsage`.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/code-step ;
https://prismatic.io/docs/integrations/persist-data ; https://prismatic.io/docs/components/persist-data ;
https://prismatic.io/docs/integrations/integration-runner-environment-limits

## 7. Error handling

**Step level** (step → Error Handling tab):

| UI "Error Handler Type" | Behavior |
|---|---|
| Fail (default behavior) | Stop the flow and throw |
| Ignore | Continue the flow. The step's result carries an **`error`** property. |
| Retry | Wait **Seconds Between Attempts**, retry up to **Max Attempts**. **Exponential Backoff** doubles the wait each time. When the last attempt fails: **Ignore Final Error** true → ignore (as above), false → fail. |

- YAML: `errorConfig: { errorHandlerType, delaySeconds, maxAttempts, usesExponentialBackoff, ignoreFinalError }`
  (yaml-format.md). Only `errorHandlerType: ignore` (with the other keys `null`) has been observed. The values
  `fail` and `retry`, and the mapping of UI labels to keys, are inferred from names: **UNVERIFIED**.
- The docs give **no numeric bounds** for step-level Max Attempts or Seconds Between Attempts.
- Pattern: Ignore (or Retry + Ignore Final Error), then branch on `<stepId>.results.error` with
  **exists**, and route to a dead-letter destination or a notification.
- **Observed shape** (DealHub DEV, Rillet designer run, 2026-12-02, `dealhub-billy` Dealhub Callback with Ignore): the
  step's results are `{ error: { message, data, status, headers } }`: an object, not a string, holding the HTTP
  answer's body (`data`) and headers. So read `error.message` only; never log or forward the whole object (it can
  carry response bodies). Whether other components' errors arrive with the same keys is UNVERIFIED.
- Many connectors' HTTP and raw-request actions also have their **own** retry inputs (see §8). They are
  separate from step-level `errorConfig`.

**Flow level** (trigger → Flow retry). This is for **asynchronously** invoked flows only. The whole flow
re-runs from the first step with the same payload, so make the flow idempotent.
- **Retry Attempts**: up to **10**. **Minutes Between Attempts** has minute precision. **Exponential Backoff**
  doubles the wait (3, 6, 12, … minutes), capped at **24 h** per delay.
- **Retry Cancellation**: a **Unique Cancellation ID** taken from the trigger payload (header or body field).
  A newer invocation with the same ID cancels pending retries.
- Alert monitors fire after the final failure.
- **Stop Execution** (`stop-execution/stopExecution`, inputs `statusCode`, `contentType`, `headers`,
  `jsonBody` in the export) ends the run on purpose. For synchronous flows it sets the HTTP response.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/error-handling ;
https://prismatic.io/docs/monitor-instances/retry-and-replay/automatic-retry ;
https://prismatic.io/docs/components/stop-execution

## 8. Raw request actions

Most built-in connectors have a **Raw Request** action (HTTP), and some have a **Generic GraphQL Request**.
These use the connector's **already-authenticated** client, so you can call endpoints the connector has no action for.

- **URL:** the path is relative to the connector's base URL (the input's help text gives the base). A
  **fully qualified URL overrides** the base URL.
- **Data:** a JS **object** is serialized to JSON and gets `content-type: application/json` automatically. A JSON
  **string** needs a manual `Content-Type` header. For XML or CSV, serialize first (Change Data Format)
  and set the content type.
- **Form Data** (`application/x-www-form-urlencoded` / multipart): clear Data first, because the two can't be combined.
  Values must be strings (serialize objects). Files go in File Data, with names in **File Data File Names**.
- **Query Parameters:** use this instead of templating the query into the URL, because it URI-encodes values.
- **Headers:** key/value list.
- **Response Type:** `json` (the default), `text`, or `arraybuffer` for binary (the UI may label it "Binary").
- **Debug:** logs the full request and response. Turn it off for production. Postman Echo
  (`https://postman-echo.com/post`) is useful for checking what you send.
- **GraphQL:** inputs Query or Mutation, Variables (key/value), and Variables Object (JSON). The two variable inputs are merged.

**Observed YAML input keys** (export). `netsuite/rawRequest`: `connection`, `url`, `method`, `data`,
`formData`, `fileData`, `fileDataFileNames`, `queryParams`, `headers`, `responseType`, `timeout`, `debugRequest`,
`maxRetries`, `retryDelayMS`, `useExponentialBackoff`, `retryAllErrors`, plus the connector-specific `serviceType`.
`http/httpPost`: the same core keys plus `includeFullResponse` and `ignoreSslErrors`, but it uses
**`retryOnAllErrors`** (not `retryAllErrors`). `prismatic/rawRequest` (GraphQL): `connection`, `query`,
`variables`. Input keys differ between connectors, so check an export of the same connector version.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/raw-request-actions

## 9. Limits that shape step design

| Limit | Value |
|---|---|
| Execution time | **15 min** per execution |
| Memory | **1 GB** default. Instance profiles allow up to **10 GB**. |
| Webhook payload | **6 MB** |
| Synchronous webhook / synchronous cross-flow | **30 s** |
| Step result size | **500 MB** max |
| Persisted state (flow + cross-flow + integration) | **64 MB** |
| Log line | **4096 chars** |
| Flow retry | ≤ **10** attempts, ≤ **24 h** per delay |
| Concurrency | Per pricing plan. Over the limit returns **429**. |
| Runtime | Node.js 22, isolated container per instance |

Source: https://prismatic.io/docs/integrations/integration-runner-environment-limits

## Discrepancies and open questions

- **Template placeholder syntax** is still not defined in prose for low-code inputs. The best evidence is
  `{{$stepId.results.path}}` (OpenAI connector page), and it is UNVERIFIED in a YAML `template` value. That page
  also writes `{{$trigger.body.question}}` without `.results`, which looks inconsistent. Config-var
  placeholders are undocumented. A real export with a filled template is needed.
- **Step id rule:** the docs say only "alphanumeric characters … converted to camelCase". This is consistent with
  yaml-format.md and does not confirm the inner-capitals detail. New: names are unique **per flow**, not per
  integration (the same name and id appear in several flows). Duplicate default names get numeric suffixes
  (`Stop Execution 2` → presumably `stopExecution2`).
- **Branch operator keys:** the export uses `isNotEmpty`, which the docs' operator list does not mention.
  Other keys (`equals`, `or`, …) are UNVERIFIED. The binary-operator shape is `[op, left, right]`, and each operand
  has `name: ''`.
- **`branchOnValue`, `loopNTimes`, `breakLoop` YAML inputs** are not seen in any export.
- **Loop `Items` accepts an Object** (component docs). What `currentItem` is for an object (an entry or a value?)
  is undocumented.
- **Loop result when the last body step is a branch** (the export's two loops both end in a branch) is
  undocumented. It is unclear what each iteration contributes.
- **Paginated-API tutorial** checks "`currentItem` has `isLast=true`". It is unclear whether the loop exposes an
  `isLast` flag or the API record did. Only `currentItem` and `index` are documented.
- **Cross Flow Invoke Flow `Data`** is documented as "Must be a string", but the export passes references to
  code-step object results (`buildInvoiceNotExistErrorPayload.results`). Objects appear to work in practice.
- **Code step return:** a docs example (`spectral.util`) returns a bare string instead of `{ data }`. Treat
  `{ data }` as the contract.
- **errorConfig enum values** other than `ignore`, and any bounds on Max Attempts or Seconds, are UNVERIFIED.
- **Retry input naming differs per connector** (`retryAllErrors` vs `retryOnAllErrors`). Don't copy inputs
  between connectors blindly.
