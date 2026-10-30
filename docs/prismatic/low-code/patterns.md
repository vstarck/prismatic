# Low-code integration patterns: queues, large data, files, pagination, parallel and recursive flows

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

Component and action keys are given as `component/action`. They come from the component docs and, where
marked, from the sandbox export `examples/dacodes-stm/netsuite-v1.yaml`. Input names are **UI labels**
unless yaml-format.md or an export confirms the YAML key. For reference syntax, loops and branches, see
`steps-and-data.md`.

## Limits that drive these patterns

| Limit | Value | Pattern it forces |
|---|---|---|
| Execution time | 15 min | Recursive flows, parallel cross-flow, batching |
| Memory | 1 GB default (up to 10 GB via instance profile) | Avoid big in-memory files. Use no-op loop tails. |
| Webhook payload | ~6 MB | Pass file *references*, keep chunks small |
| Synchronous webhook / cross-flow | 30 s | Asynchronous for anything long |
| Concurrent executions | Plan-dependent, then 429 | Throttle or FIFO, size parallel fan-out |
| Persisted state | 64 MB total | Not a database or queue |

Source: https://prismatic.io/docs/integrations/integration-runner-environment-limits

## Integration types (choosing a pattern)

| Type | What it does |
|---|---|
| Data sync | Keeps records in sync both ways, with an initial backfill and ongoing updates. Use *Large data sync* for volume. |
| Event-driven | Webhooks in, one event per execution |
| Alerting / notifications | Slack, email or SMS when something happens in your app |
| File import / export | SFTP or cloud storage ↔ your app |
| AI agent | Flows exposed as tools that an agent invokes |

Source: llms-full #265 Integration Types

## In-order processing: FIFO and throttling

**Native (preferred).** Trigger → **Flow control** tab:
- **Parallel** (the default): no per-flow limit.
- **Throttled**: concurrency **2–15**. Extra requests queue.
- **Sequential (FIFO)**: one at a time, in arrival order. This equals Throttled with 1.
- **Deduplication ID**: a value from the request, e.g. the `x-acme-webhook-id` header. A duplicate arriving
  within **10 min** is ignored.
- Constraints: only for **webhook** and webhook-based app-event triggers. Not for management triggers or
  pre-process flows. FIFO flows **must be asynchronous**.
- Scheduled and polling flows instead have **singleton executions** (at most one running at a time).
- YAML representation: **UNVERIFIED**. Code-native names it `queueConfig { concurrencyLimit, usesFifoQueue,
  dedupeIdField, singletonExecutions }`, but there is no evidence for the low-code YAML key.

**DIY with Amazon SQS** (for granular control). It uses four flows:
1. **Setup**: an Instance Deploy trigger runs `aws-sqs` Create Queue, which is idempotent. The queue name is the
   instance ID.
2. **Write**: a webhook trigger gets the queue URL by name and sends the payload. The message group ID is the
   instance ID. Write executions can run in parallel.
3. **Read**: a schedule (as often as every minute) loops: receive one message, exit if the queue is empty,
   otherwise process it and delete it. SQS hides further messages from other readers while one is in flight
   (visibility timeout), so overlapping reads stay ordered. For near-real-time, the write flow can call the
   read flow's webhook.
4. **Cleanup**: an Instance Remove trigger gets the queue URL and deletes the queue.
- Content-based dedup: identical messages within **5 min** are dropped. Otherwise set a Message Deduplication ID.
- Credentials: either the customer's AWS connection, or yours, marked organization-only (hidden from customers).
- Example YAML: https://github.com/prismatic-io/examples/blob/main/integrations/amazon-sqs-fifo-queue.yml

Do **not** build queues on persisted state. It is written whole at the end of a run, so the last writer wins,
and a failed run writes nothing.

Source: https://prismatic.io/docs/integrations/common-patterns/fifo-queue ;
https://prismatic.io/docs/integrations/triggers/fifo-queue (llms-full #295 Flow Concurrency & FIFO) ;
https://prismatic.io/docs/integrations/persist-data

## Large data sync (batching)

- The docs' canonical answer is `batchFlowTrigger`, which is **code-native**. In **low-code** you get the same
  behavior only from a **trigger that supports batching**: some built-in connector polling triggers
  (Salesforce, HubSpot, PostgreSQL are cited), or a custom connector trigger.
- How it works: the trigger fetches **one page** and returns a pagination cursor. Prismatic re-invokes it
  until the cursor is `null`, and splits the records into batches of **batchSize**. Each batch runs the
  flow's steps as its own **batch execution**, with its own memory and 15-minute limit. Up to
  **concurrentBatchLimit** batches run in parallel. A deploy-time variant backfills when an instance is deployed.
- Whether a trigger batches can be opt-in. The flow builder can override batchSize and concurrentBatchLimit.
  The low-code UI labels and YAML keys for these are **UNVERIFIED**.
- Limits: at most **1000** pagination iterations per run (fetch several pages per call if you need more). The
  test runner stops after **2** iterations, so test a full backfill on a deployed instance.
- Inside the flow, records arrive at `<trigger>.results.body.data` as an **array**, whether they came from the
  backfill or a live event (as documented for code-native. The low-code trigger result path is UNVERIFIED).
- Migration example (low-code YAML, recursive flow → batch polling trigger):
  https://github.com/prismatic-io/examples/blob/main/integrations/migrate-salesforce-recursive-flow-to-batch-polling-trigger-export.yml

Source: https://prismatic.io/docs/integrations/common-patterns/large-data-sync ;
https://prismatic.io/docs/custom-connectors/triggers#large-data-syncs

## Large files

The constraints are the 6 MB webhook body, the 30 s synchronous limit, 15 min per execution and 1 GB RAM.
Parsing costs a lot of memory: an 80 MB CSV took about 160 MB to download, plus 80 MB to persist the step
result, plus about 12× (≈960 MB) to deserialize.

| Strategy | How |
|---|---|
| Presigned upload (S3) | Synchronous trigger, with `aws-s3` **Generate Presigned URL** as the **last step**. The caller gets the URL in the response and `PUT`s the file directly. |
| Temporary upload link (Dropbox) | Same idea with Dropbox **Generate Temporary Upload Link**. The caller `POST`s with `content-type: application/octet-stream`. |
| Third-party pull | Dropbox **Save from URL** makes Dropbox fetch a public URL itself. |
| Pass a reference | The webhook carries a URL or ID, and the flow downloads with HTTP GET, SFTP, etc. This only helps if the file fits in memory. |
| Use instance credentials outside Prismatic | Query the Prismatic API for the instance's connection config var values (OAuth tokens are in `meta`) and upload directly from your app |
| Streaming | Requires a **custom connector** action with Node streams. There is no low-code streaming. |

- Synchronous responses: the flow returns the **last step's** result. Prismatic stores it in S3 and replies
  with **303** to it. A step result can be at most **500 MB**.

Source: https://prismatic.io/docs/integrations/common-patterns/large-files ;
https://prismatic.io/docs/integrations/memory-management

## Loop over files

The example is a scheduled flow (every 5 min) over a storage folder. It uses a GCP bucket, but the same applies to S3, SFTP, Dropbox and Azure.

1. List Files (Google Cloud Storage). Bucket comes from a data-source config var (Select Bucket), and the
   `unprocessed/` and `processed/` folders from string config vars.
2. **Repeat for Each** (`loop/loopOverItems`), Items = the List Files step's `results`.
3. Inside the loop:
   1. Download File, File Name = `<loop>.currentItem`.
   2. Change Data Format **Deserialize XML**.
   3. Collection Tools **Create Object** (`collection-tools/createObject`) to map fields.
   4. HTTP **POST** with Data = the Create Object step's results.
   5. Text Manipulation **Find & Replace** `unprocessed` → `processed` on `currentItem`.
   6. Move File.
- Moving files after success makes reruns idempotent. Add step-level Ignore on a step and branch on
  `results.error` if one bad file should not stop the batch.
- Example YAML: https://github.com/prismatic-io/examples/blob/main/integrations/example-with-loop.yaml

Source: https://prismatic.io/docs/integrations/common-patterns/loop-over-files

## Loop over a paginated API (single execution)

```
Repeat X Times (loop/loopNTimes, N = safety cap, e.g. 20)
├─ Persist Data: Get Execution Value  (key "Latest Post ID", default 0)   persist-data/getExecutionValue
├─ HTTP GET  ?_limit=25&_start=<value>          (Query Parameters input, not a template)
├─ If Condition is Met: results is empty → Break Loop (loop/breakLoop)
└─ Repeat for Each over page results (loop/loopOverItems)
   ├─ process currentItem
   └─ If last item → Persist Data: Save Execution Value (currentItem.id)   persist-data/saveExecutionValue
```
- Execution state is the cursor between outer iterations. Adapt the stop test to the API, e.g. a next-cursor
  field or an "is last page" flag.
- The N cap guards against infinite loops that would hammer the vendor's API.
- Everything runs in **one** execution, so the 15-minute limit applies. Beyond that, use a recursive flow or
  batching.

Source: https://prismatic.io/docs/integrations/common-patterns/loop-over-paginated-api

## Parallel processing (fan-out via cross-flow)

1. Fetch the data set.
2. Collection Tools **Chunks** (`collection-tools/chunks`) splits it into lists of N. The remainder goes into the
   last chunk (108 / 25 → 4×25 + 8).
3. **Repeat for Each** over the chunks → **Invoke Flow** (`cross-flow/invokeFlow`, YAML inputs `flowName` = the
   literal flow name and `data`) with Data = `<loop>.currentItem`.
4. The sibling flow starts with a **Cross-Flow Trigger** (`cross-flow/crossFlow`) and reads the chunk at
   `<trigger>.results.body.data`.
- It runs in parallel because invocations are **asynchronous** by default, so the parent doesn't wait. A
  synchronous cross-flow trigger makes the parent wait, and the child must finish in **30 s**.
- **Aggregating results (optional):** the loop's result is the list of child execution IDs. For each one, poll
  up to N times (Repeat X Times + Sleep `sleep/sleep`, YAML input `ms` in the export): use Prismatic
  **Raw GraphQL Request** `executionResult(id){ endedAt stepResults(displayStepName:…){ nodes{ resultsUrl } } }`.
  When `endedAt` is set, HTTP GET `resultsUrl` with Response Type **Binary**, then **MessagePack Decompress**
  (results are msgpack in S3), then Break Loop. Collect with Persist Data `appendExecutionValueToList`, then
  Get Value and Collection Tools **Flatten**.
- Watch for: the org concurrency cap (**429**), 15 min per child, a ~6 MB payload per chunk, and the
  third-party rate limits. Use Throttled flow control or serial approaches if rate-limited.
- Executions invoked through Invoke Flow are **linked** (lineage, "View linked executions"). Invoking the
  sibling's webhook URL directly is not linked.
- A flow cannot Invoke Flow itself. To self-call, use HTTP to `<trigger>.results.webhookUrls.<Flow Name>`, or the
  recursive-flow component.
- Example YAML: https://github.com/prismatic-io/examples/blob/main/integrations/split-payload-example.yml

Source: https://prismatic.io/docs/integrations/common-patterns/processing-data-in-parallel ;
https://prismatic.io/docs/integrations/triggers/cross-flow ; https://prismatic.io/docs/components/cross-flow

## Recursive flows (serial chunks across executions)

Each execution processes as much as safely fits in 15 min, then re-invokes itself with a cursor.
An example size: 100k records at 10 records/s ≈ 3 h, so at least 12 executions.

Component `recursive-flow`:

| Element | Key | Notes |
|---|---|---|
| Recursive Trigger | `recursiveTrigger` | Payload `{"cursor": "…"}` goes to execution state. Inputs: **Default Cursor Value** (e.g. `0` or `1970-01-01T00:00:00Z`, also used for schedule or empty-body invocations) and **Run on Deploy?** |
| Get Recursive Cursor | `getCursor` | Reads the cursor, typically at the top of the page loop |
| Set Recursive Cursor | `setCursor` | Input Cursor |
| Invoke Recursive Trigger | `invokeRecursive` | Starts the next execution with the current cursor |

- Typical body: get the cursor → loop K pages (fetch, process, Set Cursor) → if more data remains, Invoke
  Recursive Trigger. Otherwise end. **A path must lead away from Invoke** when there is no more data.
- **Run on Deploy** fires on **every** deploy, including redeploys after reconfiguration. Make it idempotent,
  e.g. set a flow-state "initial import done" flag and short-circuit when it is set.
- Manual start: POST `{"cursor":"…"}` to the flow's webhook URL. This lets another flow compute the start cursor.
- **Kill switch:** in the designer, add Stop Execution at the top and save. In production, disable the instance briefly.
- The docs now recommend migrating backfills to batch polling triggers (see *Large data sync*).
- Example YAML (four flows: JSONPlaceholder, PostgreSQL, Salesforce, Prismatic API):
  https://github.com/prismatic-io/examples/blob/main/integrations/recursive-flow-examples.yml

Source: https://prismatic.io/docs/integrations/common-patterns/processing-data-recursive-flows ;
https://prismatic.io/docs/components/recursive-flow

## Customer-level fan-out router (our "Generic Router")

**Problem:** one external system (DealHub) sends every event to **one** URL, but each customer can have several
integrations deployed (ERP, notification "Webhooks" instance, …) that may each need the event.

**As built** (`examples/dacodes-stm/generic-router-export.yml`, low-code, 23 steps):
1. Universal webhook receives `{CustomerExternalId, EventType, Id, Entity, Payload}`.
2. `prismatic/listCustomers` filters by `externalId`, then `prismatic/rawRequest` (GraphQL) runs `instances(customer, enabled: true)`.
3. A code step normalizes the payload (parses the JSON strings inside `Payload`).
4. Optional side channel: POST `{payload, event}` to the "Notify Event" flow of the instance named "Webhooks".
5. Loop over instances. Skip the router's own instance. Look up the flow named "Integration Router" through GraphQL
   (`flowConfigs(flow_Name: …)`), then `http/httpPost` the payload to its `webhookUrl`.
6. Stop Execution 200.

**Compared with the built-in options**

| Option | Fits when | Trade-offs |
|---|---|---|
| **Shared endpoint** (Endpoint Type = Shared, route by external customer ID + flow name) | Events go to **one** integration | No router integration needed and no API key. Can't fan out to several integrations. Routing follows the latest version deployed to any customer |
| **Router integration with registration** (docs' recommendation for multi-target payloads) | Many integrations or instances per customer | Each instance registers its `webhookUrls` with the router on deploy (deploy trigger + persisted state). No Prismatic API calls per event, and no org API key |
| **Router integration with API discovery** (ours) | Same, and no instance changes are wanted | Every event costs 2 or more GraphQL calls plus 1 per instance. Needs an **org-wide Prismatic API key** in a config var. Couples to instance and flow **names** |

**Rules if you keep this pattern**
- Fail loudly when the customer isn't found: no `errorConfig: ignore` on the lookup, and branch on an empty result.
- Never fall back to "the first flow" of an instance. Skip it and log instead.
- Throw from code steps on invalid payloads (`throw new Error(…)`) instead of returning `{ error }`, so the
  execution is marked failed and alerting/retry apply.
- Forwarding is serial inside one execution (15-minute limit, 60 s HTTP timeout each). For many instances, prefer
  fire-and-forget (async webhooks) and keep `debugRequest` off.

Source: `examples/dacodes-stm/generic-router-export.yml`; https://prismatic.io/docs/integrations/triggers/endpoint-configuration ;
llms-full #301 Using Shared Webhooks and Preprocess Flows

## Discrepancies and open questions

- **Flow control (Throttled/FIFO/dedup), flow retry and batching settings** have no known YAML representation.
  Presumably they live on the flow or trigger step in exports, but none has been seen. All UNVERIFIED.
- **Large data sync in low-code** depends on trigger support. Which built-in triggers batch, and how their
  results look in a low-code flow, needs checking against a real connector and export.
- **Invoke Flow `Data`** is documented as "must be a string", but the export passes object references.
  yaml-format.md's description (`inputs.flowName` literal, `inputs.data`) holds.
- **Parallel-aggregation** text says the loop returns execution IDs "from the HTTP POST action" while describing
  Invoke Flow. The example seems to have used HTTP POST to the sibling's webhook. Check the result shape of
  `cross-flow/invokeFlow` (an execution ID?) before relying on it.
- **Paginated-API tutorial** relies on an `isLast` flag on `currentItem`. The loop component documents only
  `currentItem` and `index`, so derive "last" from `index` and the page length if needed.
- The export has a single `sleep/sleep` with `ms: '40000'` (40 s). The docs give no maximum for Sleep. It counts
  toward the 15-minute limit.
