# Flows and triggers (low-code)

How low-code integrations are structured into flows, what each trigger type does and outputs, how webhooks are invoked (sync/async, endpoint configuration, security), concurrency, limits and testing.

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

YAML keys below come only from `docs/prismatic/yaml-format.md` or the exports (`examples/dacodes-stm/netsuite-v1.yaml`, explored with `tools/iview`). Anything else is a **UI label** (bold) or marked `UNVERIFIED`.

## Integration structure, versions, publishing

- An integration is one or more **flows**. Each flow has exactly one trigger (its first step, `isTrigger: true`) followed by steps that run top to bottom. Branches and loops nest steps. If a step throws, the execution stops (unless step error handling says otherwise).
- **Config variables are integration-scoped.** Every flow sees the same config vars. Each flow has its own trigger and, by default, its own webhook URL.
- Flow names must be unique within an integration. They matter at runtime: Invoke Flow, endpoint routing and `webhookUrls` all address flows **by name**. Renaming a flow breaks those string references (use `renameAttributes` on import, see yaml-format.md).
- The designer stores the integration as a YAML definition (**Integration details → View YAML**). The YAML shown is for the currently displayed version. Older versions are under **Version history**. The docs suggest diffing YAML between versions.
- **Integration metadata** (JSON, max 4,096 chars, API-only) is **not** included in the YAML.
- **Publishing**: unpublished edits form an **Unpublished Draft**. **Save & Publish** (with a note) creates a new version. Each version can be toggled **Available/Unavailable**. Unavailable versions cannot be deployed as new instances. Customers' instances can sit on different versions.
- **Component versions are pinned** per integration (**Component Versions** panel). Exports pin them per step (`action.component.version`). When exporting for another region, use "latest component versions".
- **Templates**: a published integration can be marked **Available as Template**.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer , https://prismatic.io/docs/integrations/low-code-integration-designer/flows , https://prismatic.io/docs/integrations/low-code-integration-designer/steps

## Trigger catalog

| Trigger | Component key / trigger key | Runs when | Notes |
|---|---|---|---|
| Universal Webhook | `webhook-triggers` / `webhook` (seen in exports) | HTTP request to the flow URL | Default trigger. Optional custom response (inputs below). |
| Schedule | `schedule-triggers` / `schedule` | Interval or cron (UTC) | Can be driven by a Schedule config var. |
| App event (webhook) | connector-specific | 3rd-party pushes to the flow URL | Some auto-register/unregister webhooks on deploy/delete. |
| App event (polling) | connector-specific | Polls on a schedule and runs if changes are found | Keeps a cursor. Use singleton executions. |
| Management | `management-triggers` / `instanceDeploy`, `instanceRemove`, `userLevelConfigDeploy`, `userLevelConfigRemove` | Instance lifecycle | Full flow executions. |
| Cross-flow | `cross-flow` / `crossFlow` (seen in exports) | Invoked by a sibling flow's Invoke Flow (`cross-flow` / `invokeFlow`) | Also has a webhook URL. |
| HMAC Webhook | `hash` / `hmacWebhookTrigger` | Webhook whose body HMAC matches a header | Throws if the hash mismatches. |

Only `webhook-triggers/webhook` and `cross-flow/crossFlow` have been seen in an export. The other component/trigger keys come from the docs' connector pages (`pdocs connector`). The YAML `component.key` and `key` should match, but this is UNVERIFIED until an export shows them.

Source: https://prismatic.io/docs/integrations/triggers , llms-full #522 Management Trigger Connector, #523 Schedule Trigger Connector, #524 Universal Webhook Connector, #516 Cross Flow Connector, #496 Hash Connector

## What a trigger outputs (`<triggerStepId>.results`)

Steps reference the trigger by its **step id**, which comes from the trigger step's *name*, not the flow name. The export has `trigger.results…` (step named "Trigger") and `invoiceCreationTrigger.results…` in a flow called "Invoice Created". In code steps, use `stepResults.<id>.results…`. In inputs, use a `reference` with the value `<id>.results…`.

Full payload shape (documented example of a webhook-style trigger's returned data):

| Field | Content |
|---|---|
| `headers` | Request headers, `results.headers.<name>`. Header-name casing from callers varies. Docs recommend lowercase header keys. |
| `queryParameters` | Parsed query string, `results.queryParameters.<name>` |
| `rawBody.data` | Unparsed body. Use it for XML or other non-JSON content and for HMAC checks. |
| `body.data` | Parsed body (JSON). Also `body.contentType`. Binary posts land here too. |
| `pathFragment` | Path after the trigger URL (`/my/custom/path` → `my/custom/path`) |
| `webhookUrls` | `{ "<Flow Name>": url }` for **every** flow of the instance |
| `webhookApiKeys` | `{ "<Flow Name>": [keys] }` (array, e.g. `results.webhookApiKeys.MY FLOW.0`) |
| `invokeUrl` | The URL that was invoked. For a shared endpoint, this is the shared URL. |
| `executionId`, `startedAt`, `globalDebug` | Execution metadata |
| `customer` `{id,name,externalId}`, `instance` `{id,name}`, `user` `{id,email,name,externalId}`, `integration` `{name,id,versionSequenceId,externalVersion}`, `flow` `{name,id}` | Context. `user` is set for user-level config. |

- Multipart: each part is under `body.data.<part>`. A JSON part is under `body.data.<part>.data` (e.g. `results.body.data.person.data.firstname`).
- Cross-flow: the Invoke Flow **Data** arrives at `results.body.data` (confirmed in the export: `dealhubCallbackTrigger.results.body.data.entity`).
- The export's router flow uses `integrationRouterTrigger.results.webhookUrls[eventType]` to pick a sibling flow's URL by flow name.

Source: llms-full #459 Airtable Connector ("Complete webhook payload structure"), https://prismatic.io/docs/integrations/triggers/webhook/sending-data.md , llms-full #277 User Level Configuration

## Universal webhook trigger and sending data

- Accepted verbs: **POST, PUT, PATCH, DELETE, GET**. GET carries no body. It exists for apps that verify the endpoint with a GET.
- Request: `curl https://hooks.prismatic.io/trigger/<id> -H 'content-type: application/json' -d '{...}'`. Add the `Api-Key: <key>` header if the endpoint is secured.
- Binary: send any `Content-Type` (e.g. `image/png`) with `--data-binary`. Multipart: `multipart/form-data`.
- **Default async response**: HTTP 200 `{"executionId":"..."}`. The trigger's inputs can override the response (**Response Status Code**, **Response Body**, **Response Content Type**, **Additional Response Headers**). YAML input keys seen in the export are `statusCode`, `body`, `contentType` (`value`) and `headers` (`complex`), all empty by default.
- Other responses:
  - **303** redirect to S3 for synchronous results. Clients must follow redirects (`curl -L`). Do **not** combine `-L` with `-X POST`, because curl will POST to S3 and get `SignatureDoesNotMatch`. Same issue in Postman with "Follow original HTTP method".
  - **400**: malformed JSON (`{"error":"Received malformed JSON payload."}`), or a sync execution that threw (body is `{"error":"<message>"}`).
  - **429**: more than 50 requests/second to one endpoint URL, or the org/customer concurrent-execution limit was reached.
- Use the universal trigger when the caller sends JSON or form data and accepts a generic 200. Use a connector-specific or HMAC trigger when the caller needs a challenge response, signs payloads, or sends XML/YAML that must be parsed first. Custom triggers require a custom connector (out of scope).
- Webhook-style triggers: the endpoint is the instance's flow URL. Webhooks in third-party apps are registered on deploy (by trigger lifecycle handlers or an Instance Deploy flow) and should be removed on delete.

Source: https://prismatic.io/docs/integrations/triggers/webhook/sending-data.md , https://prismatic.io/docs/integrations/triggers/universal-webhook , https://prismatic.io/docs/integrations/triggers/webhook

## Synchronous vs asynchronous invocation

| | Async (default) | Sync |
|---|---|---|
| Caller gets | 200 + `executionId` immediately | Last step's result (or Stop Execution response) |
| Max run time | 15 min (execution limit) | ~30 s (API Gateway; see discrepancies) |
| Response size | n/a | Step results up to 500 MB, delivered via 303 to S3 |
| Flow concurrency/FIFO | allowed | **not allowed** |

- Set per flow with the trigger's **Response Type** (Synchronous/Asynchronous). In YAML this is flow-level `isSynchronous` (the export has `true` on a webhook flow and on a sync cross-flow flow). The UI-to-key mapping is inferred.
- Callers can override per request with the `prismatic-synchronous: true|false` header. `prismatic-prefer-redirect-sync-response: true` forces the 303-to-S3 response regardless of size.
- Shaping the sync response:
  - The last step's result `data` becomes the body. Add `contentType`, `statusCode` and `headers` keys to a code step's return value to set them (e.g. `{ data: "...", statusCode: 303, headers: { Location: "https://..." } }`).
  - **Stop Execution** (`stop-execution/stopExecution`) sets the status, headers, content type and body of the sync response. Export input keys: `statusCode`, `contentType`, `headers` (complex), `jsonBody` (the UI label is "Response Body"). The export ends its sync flows with it, e.g. `jsonBody` → `createAccount.results.data.id`, `statusCode` `'200'`.
  - If the final step is Stop Execution, or anything else that returns `statusCode`, there is **no S3 redirect** (see discrepancies about the body).
- Errors thrown in a sync execution return **400** with the error message.
- For calls that run long or return large payloads, invoke async and fetch the results later via the API using `executionId`.
- **Quickstart** instance profiles keep runners warm to cut cold-start latency for sync flows (may need enabling by the account manager).

Source: https://prismatic.io/docs/integrations/triggers/webhook/synchronous-and-asynchronous.md , https://prismatic.io/docs/components/stop-execution.md , https://prismatic.io/docs/integrations/integration-runner-environment-limits.md

## Endpoint configuration

Integration-level setting (**Endpoint Configuration → Endpoint Type**). YAML key: top-level `endpointType`.

| UI option | Value (code-native SDK; `flow_specific` also seen in YAML) | URL granularity | Routing needed |
|---|---|---|---|
| Instance and Flow Specific (default) | `flow_specific` | one URL per flow per instance | none |
| Instance Specific | `instance_specific` | one URL per instance; flows share it | flow name |
| Shared | `shared_instance` | one URL for all instances of the integration | external customer ID + flow name |

Routing without a preprocess flow:
- **Flow Name** (and for Shared, **External Customer ID**) are input-like fields that reference the request's `results`, e.g. `results.body.data.myFlowName` or `results.headers.myflowname`. Header and body can be mixed.
- On Shared, a single-flow integration needs only the customer external ID.

Routing with a **Preprocess Flow**:
- Any flow of the integration can be designated as the preprocess flow. It runs **synchronously** on each request, and its **last step's result** is what Flow Name / External Customer ID reference (e.g. `results.flowName`, `results.customerExternalId`). Unknown flow names produce an error in the logs.
- **Shared-endpoint preprocess flows run as a "system" instance and cannot use config variables or connections.**
- Instance-specific preprocess plus target flow are shown as **one execution**.
- Concurrency/FIFO is not available on preprocess flows.

Gotchas:
- **Shared endpoint and versions**: the endpoint config used is the one from the **latest version currently deployed to any customer**. Deploying a newer version to a single instance switches routing for everyone.
- Bulk multi-customer payloads (Slack, Dropbox, HubSpot style) don't fit Shared. Build a separate **router integration**: each instance registers its account ID and `webhookUrls` with the router on deploy, and the router forwards events to them.
- In the designer, endpoint tests (globe icon next to **Run**, payload under **Test Configuration → Endpoint payload**) always go to the test customer, whatever external ID is sent.

YAML storage of the preprocess flow / Flow Name / External Customer ID settings: UNVERIFIED (not seen in exports).

Source: https://prismatic.io/docs/integrations/triggers/endpoint-configuration , llms-full #301 Using Shared Webhooks and Preprocess Flows, https://prismatic.io/docs/integrations/triggers/single-endpoint-webhook-integrations

## Endpoint security (API keys)

Per-flow **Security Type**. YAML key: flow-level `endpointSecurityType`.

| UI | Value (code-native SDK) | Behavior |
|---|---|---|
| No API Keys | `unsecured` | Open. Secure another way, e.g. HMAC. |
| Secured by Customer (optional) | `customer_optional` (seen on every flow in the export, including cross-flow flows) | Customer may set keys at deploy (auto-generated or their own). Appears on the first config wizard page. |
| Secured by Customer, **Required** | `customer_required` | Customer must supply at least one key. |
| Secured by Organization | `organization` (+ `organizationApiKeys: [..]` in the SDK). **Observed** in low-code YAML (`examples/dealhub-dev/dev-rillet-export.yml` L30); the keys themselves were not in the export | Org-wide keys for all instances. |

- Callers send the `Api-Key: <key>` header. A flow can have several keys, so `webhookApiKeys` values are arrays.
- A **Trigger Details** config-wizard element can show URLs and keys to customers.
- Whether the YAML uses the same strings for the non-observed values, and the YAML key for org API keys: UNVERIFIED.

Source: https://prismatic.io/docs/integrations/triggers/endpoint-configuration

## HMAC

- **HMAC Webhook Trigger** (`hash` component): it hashes the **request body** with a string **Secret Key** and the chosen **HMAC Hash Function**, then compares the result to the header named in **HMAC Header Name** (e.g. `x-hmac-sha256`). On mismatch it throws and the flow does not run. Its response inputs are the same as the universal webhook's.
- It doesn't cover schemes that hash more than the body (e.g. Slack: `v0:{timestamp}:{body}` plus a challenge response). Those need a connector-specific trigger or a custom trigger.
- When sending multipart with HMAC, hash the whole raw body (buffer) including the boundary.
- Docs recommend HMAC over API keys for webhook security.

Source: https://prismatic.io/docs/integrations/triggers/webhook/what-is-hmac , https://prismatic.io/docs/integrations/triggers/webhook/custom-hmac-trigger , https://prismatic.io/docs/components/hash.md#hmacwebhooktrigger

## Schedule triggers

- **Schedule** input: every X minutes/hours/days/weeks, or **Custom** cron (**UTC**), e.g. `*/5 8-16 * * 1-5`.
- Per-customer schedule: create a config var of type **Schedule** and reference it from the trigger. Selecting **Never** disables the schedule (the flow then runs only manually).
- **Staggering**: use a string config var filled by a code data source (marked embedded) that returns a random-offset cron, e.g. `` `${n}-59/5 * * * *` ``.
- **Default overlap**: if a run outlasts the interval, a second run starts anyway. **Flow control → Enable Singleton Executions** skips a tick while the previous run is still going.
- YAML keys for schedule, schedule config var binding and singleton: UNVERIFIED (none in exports). The code-native equivalent is `queueConfig.singletonExecutions`.

Source: https://prismatic.io/docs/integrations/triggers/schedule

## App event triggers

- **Webhook-based**: some register and remove the third-party webhook automatically on deploy/delete. Others need an Instance Deploy flow that registers sibling flows' `webhookUrls`. Where the app can't be configured programmatically, show the URLs in the config wizard for manual setup.
- **Polling**: polls on a schedule and keeps a cursor (last ID or timestamp). The cursor, like other persisted data, is **loaded at execution start and saved at execution end**. Overlapping runs therefore double-process data, so enable **singleton executions**.
- An execution is recorded on every poll. If nothing changed, it stops right after the trigger (filter: "Exclude executions without trigger-detected changes").
- For high webhook volume, use flow concurrency (below).

Source: https://prismatic.io/docs/integrations/triggers/app-events

## Management (lifecycle) triggers

- **Instance Deploy** runs on **every** deploy: first deploy, config change and redeploy, and version bump. Steps must be idempotent (e.g. "create or update" webhooks).
- **Instance Remove** runs on instance delete. Use it for cleanup.
- **User Level Config Deploy / Remove** fire when a user-level config is completed or removed.
- These are full flow executions, so the 15-minute limit applies. They are not subject to the 30 s limit that applies to `onInstanceDeploy` lifecycle code in triggers/code-native. Use them for long setup such as an initial sync.
- Concurrency/FIFO is not available on management flows.

Source: https://prismatic.io/docs/integrations/triggers/management , https://prismatic.io/docs/components/management-triggers.md , https://prismatic.io/docs/get-started/build-integrations/lifecycle-events

## Cross-flow

- The callee flow starts with **Cross Flow Trigger**. The caller uses **Invoke Flow** with the inputs **Flow Name** (one fixed flow per step) and **Data**. YAML keys: `flowName` (`value` = literal flow name) and `data` (`reference`). Data arrives at the callee as `results.body.data`.
- To pick the callee dynamically, put a Branch with one Invoke Flow per branch. Alternatively, POST to `webhookUrls["<Flow>"]` with an HTTP step. That is also the only way for a flow to call itself, because Invoke Flow blocks self-calls.
- The callee's **Response Type**:
  - **Synchronous**: the callee must finish within **30 s**, and the caller waits.
  - **Asynchronous**: the callee gets up to **15 min**, and the caller continues without waiting.
- Cross-flow triggers also have a webhook URL. Invoking through Invoke Flow **links the executions** (`lineage`, "View linked executions").
- Uses: parallel processing (chunk records and fan out), modular or reusable subflows.
- Observed (export, not runtime-verified): a caller reads a sync callee's output as `stepResults.<invokeFlowStepId>.results`. The callee ends with Stop Execution `jsonBody: getLookUps.results`, and the caller treats `.results` as that array.

Source: https://prismatic.io/docs/integrations/triggers/cross-flow , https://prismatic.io/docs/components/cross-flow.md

## Flow concurrency, FIFO, dedup

Configured on the trigger's **Flow control** tab. Available only for **webhook-based app-event and universal webhook triggers**. Not available for management, preprocess, schedule or polling triggers (those use singleton executions). Not available for **sync flows** either: FIFO flows must be async.

| Mode | Behavior |
|---|---|
| **Parallel** (default) | Unlimited per flow (bounded by org/customer concurrency limits) |
| **Throttled** | Concurrency limit of **2–15**. Excess requests queue. |
| **Sequential (FIFO)** | Concurrency 1, processed in arrival order |

- **Deduplication ID**: a request field, e.g. a header such as `x-acme-webhook-id`. A repeat within **10 minutes** is dropped. The code-native syntax for the field path is `body.data.<field>` / `headers.<name>`. Designer wording (DealHub DEV, 2026-11-23): "Deduplication ID · Configure Reference · Prevents duplicate delivery. Messages with the same deduplication ID within 10 minutes are acknowledged but not delivered. Leave blank to disable deduplication."
- Queue facts:
  - No hard limit on queue length.
  - Pausing an instance stops new queueing, and existing items resume when it is re-enabled.
  - Deleting the instance **permanently drops** the queue.
  - With flow retry enabled, retries happen in order and **block the queue** until they succeed or finally fail.
  - Queued executions appear among executions, with log lines like `Queuing Execution… Total Queued Executions: N`.
- Queues can be managed via GraphQL (`fifoQueueStats`, `clearAllFifoData`, `removeFifoQueueItems` 1–100, `clearFifoWorkingSet`). The instance must be disabled before clearing.
- YAML keys (verified, export of "DEV – Rillet Webhook Capture", 2026-11-23): flow-level `queueConfig: { singletonExecutions: false, usesFifoQueue: true }` for Sequential (FIFO) with no deduplication ID. Throttled's and the dedup field's keys: not seen yet (code-native names: `concurrencyLimit`, `dedupeIdField`).
- **Not enforced in the designer's test instance** (observed, DealHub DEV, 2026-11-23): with FIFO set and a 10 s wait step, 3 parallel POSTs to the flow's test URL ran concurrently (same start, same end). The docs page doesn't mention test instances.
- **Enforced on a deployed instance** (observed, DealHub DEV, instance "Rillet" v9, 2026-11-26): two parallel webhook
  deliveries started two Invoke Flow calls 0.45 s apart; each logged "Queuing Execution", the first resumed after ~4 s and
  ended at 23.830, the second resumed at 24.464 (after it) and found nothing left to do. The executions list's **Started**
  column is the creation time, not when the queued run resumed: there, the second looked as if it overlapped the first.
  Even the first run of an idle queue waited ~4 s before resuming (queue latency).

Source: https://prismatic.io/docs/integrations/triggers/fifo-queue.md

## Testing in the designer

- The designer is a sandbox: tests run against a **test instance** (test customer), never against customer instances.
- **Test Configuration → Test-instance configuration** fills the config wizard with test values. Config-var defaults are pre-filled. Use sandbox credentials.
- Each flow is tested separately (select the flow, then **Run**). **Trigger payload** sets the test body and headers, and shows the flow's **test webhook URL** for external callers.
- **Replay** re-runs a previous test with the same payload. The **Steps** column shows each step's outputs, and **Logs** can be toggled on.
- **Listening mode** (trigger → **Test** tab) works for webhook app-event and universal triggers. It creates the third-party webhook temporarily (via the trigger's lifecycle handler, if it has one) and captures requests. **The rest of the flow does not run** while listening.
- Captured requests can be saved as **Saved Payloads** and replayed, or copied as `curl` commands. **Advanced Testing → Create Webhook / Teardown Webhook** keeps live webhooks running normal test executions. **Test Deploy** runs deploy lifecycle handlers.

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/testing.md , https://prismatic.io/docs/integrations/triggers/listening-mode

## Flow invocation schemas (agentic / MCP flows)

- A flow becomes an AI tool when it has an **invoke schema** (JSON Schema of the request body, set on the trigger's **Schemas** tab; a **result** schema is optional) **and** is marked **Tool-enabled** (MCP icon in the designer).
- The agent POSTs a body that matches the schema to the flow's webhook URL. The universal webhook trigger supports this.
- **The flow must be synchronous** and finish in 30 s, because the last step's result is returned to the agent.
- The GraphQL `ai { agentFlows { webhookUrl apiKeys invokeSchema resultSchema } }` query lists test instances for org users and the customer's own instances for embedded users.
- The export has a flow-level `isAgentFlow` (all `false`). Code-native docs say `isAgentFlow: true` marks a flow tool-enabled, so the YAML key likely maps to **Tool-enabled** (UNVERIFIED). YAML keys for the schemas: UNVERIFIED.

Source: https://prismatic.io/docs/ai/flow-invocation-schema.md , https://prismatic.io/docs/ai/agentic-flows/low-code

## Limits summary

| Limit | Value |
|---|---|
| Execution duration | 15 min |
| Sync webhook / sync cross-flow / agentic flow | ~30 s (29 s API Gateway per one page) |
| Webhook request payload | **6 MB** (larger files go to external storage; send metadata) |
| Step result / sync response | 500 MB max; sync results are delivered via 303 to S3 |
| Per-endpoint request rate | 50 req/s, then 429 |
| Concurrent executions | Per pricing plan, then 429. Alert at 80%. Enterprise: per-customer limits |
| Throttled concurrency | 2–15 |
| Dedup window | 10 min |
| Memory | 1 GB default, up to 10 GB via instance profile. Node.js 22 |
| Integration metadata | 4,096 chars, not in YAML |

Source: https://prismatic.io/docs/integrations/integration-runner-environment-limits.md , https://prismatic.io/docs/integrations/triggers/webhook/sending-data.md

## Discrepancies and open questions

1. **Sync timeout: 29 s or 30 s.** The sync/async page says API Gateway times out at **29 s**. The limits, cross-flow and invocation-schema pages say **30 s**. Design for under 29 s.
2. **Sync S3 redirect threshold.** The sync/async page says results **over 5 MB** go to S3 via 303, and that `prismatic-prefer-redirect-sync-response` forces the redirect. The limits page and the sending-data page say Prismatic **always** writes the sync response to S3 and returns a 303. Clients should always follow redirects.
3. **Stop Execution body in sync flows.** The sync/async page says that when the last step is Stop Execution (or returns `statusCode`), "the caller receives a `null` response body". The Stop Execution connector page says **Response Body** is returned in sync responses. The export's sync flows end with Stop Execution and a `jsonBody`, which suggests the body is returned. Needs a live test.
4. **Invoke Flow `data` type.** The connector page says Data "Must be a string". The export passes an object reference (`buildInvoiceAlreadyExistError.results`), and the callee reads object fields from `results.body.data`. Objects evidently work. The doc note looks stale.
5. **Sync cross-flow result shape.** The export implies `<invokeFlowStep>.results` equals the callee's response body. Inferred from code, not runtime-verified.
6. **Extends yaml-format.md:**
   - Universal webhook trigger input keys are `body`, `contentType`, `headers` (complex) and `statusCode`.
   - Stop Execution input keys are `contentType`, `headers`, `jsonBody` and `statusCode`. Note that `jsonBody` differs from its UI label "Response Body".
   - `endpointType` value set (code-native docs): `flow_specific` | `instance_specific` | `shared_instance`. yaml-format.md calls the values UNVERIFIED, and only `flow_specific` has been observed.
   - `endpointSecurityType` value set (code-native docs): `unsecured` | `customer_optional` | `customer_required` | `organization`. `customer_optional` (also on cross-flow flows) and `organization` have been observed.
   - Cross-flow sync uses the same flow-level `isSynchronous` (observed `true` on the cross-flow-triggered "Get Look Up Entities").
7. **No YAML keys known** for:
   - schedule / Schedule config-var binding / singleton
   - Flow control (throttle, FIFO, dedup)
   - preprocess flow, Flow Name and External Customer ID routing
   - org API keys
   - invoke/result schemas
   - Response Type (assumed to be `isSynchronous`)
   - `isAgentFlow` ↔ Tool-enabled (assumed).

   A sample export using these features is needed.
8. **Header casing.** The docs' example payload shows mixed-case header keys (`Content-Type`) and recommend that callers send lowercase. Whether Prismatic normalizes header case in `results.headers` is not stated. Code that reads headers should handle both cases.
9. **Universal Webhook connector page** says it runs "via an HTTP POST request". Other pages list POST/PUT/PATCH/DELETE/GET. The latter is more specific.
10. **Shared endpoint versioning.** Routing follows the latest *deployed* version, not each instance's version. A breaking change to endpoint config affects every customer as soon as one instance is deployed on the new version.
