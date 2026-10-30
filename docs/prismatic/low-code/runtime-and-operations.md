Runtime limits, instance lifecycle, persisted state, executions/logs, retry/replay, alerting and multi-region moves for Prismatic low-code integrations.

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

Page ids (`#NNN`) refer to `node tools/pdocs/pdocs.mjs show '#NNN'`. Code-native, custom connector authoring,
embedded marketplace UI and the GraphQL API are out of scope (pointers only).

## Limits

| Limit | Value | Notes | Source |
|---|---|---|---|
| Node.js version | 22 | Each instance runs in its own isolated container (own filesystem and memory) | [runner limits](https://prismatic.io/docs/integrations/integration-runner-environment-limits) |
| Memory, default | 1 GB (1024 MB) | Error when exceeded: `Execution has exceeded the maximum allowed memory` | runner limits; [memory mgmt](https://prismatic.io/docs/integrations/memory-management) |
| Memory, maximum | 10 GB (10240 MB) | Via an instance profile. May cost extra and need the account manager to enable it | runner limits |
| CPU | not documented | No CPU figure anywhere in the dump | — |
| Execution duration | 15 min | Per execution. Applies to management-trigger flows and async cross-flow calls too | runner limits; [cross-flow](https://prismatic.io/docs/integrations/triggers/cross-flow) |
| Synchronous webhook timeout | 30 s (runner page) / 29 s (AWS API Gateway, sync page) | See discrepancies | runner limits; [sync/async](https://prismatic.io/docs/integrations/triggers/webhook/synchronous-and-asynchronous) |
| Synchronous cross-flow call | 30 s | The sibling must finish within this time | cross-flow |
| Instance deploy (lifecycle functions) | 30 s | Applies to the whole deploy mutation, including `onInstanceDeploy` and webhook `create` | [lifecycle](https://prismatic.io/docs/integrations/lifecycle) |
| Webhook request payload | 6 MB ("approximately 6MB" elsewhere) | Larger files go to S3/Dropbox and you send metadata instead | runner limits |
| Step result size | 500 MB | Also the maximum synchronous response size | runner limits; sync/async |
| Practical step-result ceiling for buffers | ~128 MB | Error `P10001 Result too large to serialize` (JS Buffer limit) | [troubleshooting](https://prismatic.io/docs/integrations/troubleshooting) |
| Sync response inline vs. S3 redirect | > 5 MB means HTTP 303 to S3 | Header `prismatic-prefer-redirect-sync-response: true` forces the 303 | sync/async |
| Persisted state (flow + cross-flow + integration combined) | 64 MB = 67108864 bytes, serialized as JSON | Error `Unable to complete execution, persisted state exceeded maximum limit of 67108864 bytes.` An empty state is 2 bytes (`{}`) | [persist data](https://prismatic.io/docs/integrations/persist-data); [Persist Data connector](https://prismatic.io/docs/components/persist-data) |
| Log + step result retention | 14 days | Then deleted automatically. Can be disabled per org/instance for compliance | [logging](https://prismatic.io/docs/monitor-instances/logging) |
| Log line length | 4096 characters | Longer lines are truncated | [code step](https://prismatic.io/docs/integrations/low-code-integration-designer/code-step) (#280) |
| Org concurrent executions | set by pricing plan | Above it, callers get HTTP 429. The first log line of each execution shows the current running count | runner limits |
| Concurrency alert threshold | 80% of the org (or customer) limit | "Concurrency Threshold Warning" / "Customer Concurrency Threshold Warning" monitors | runner limits |
| Per-customer concurrency | any number, or Unrestricted (default) | Enterprise only. Returns 429. Sum of customer limits may exceed the org cap, but the org cap still applies | [managing customers](https://prismatic.io/docs/customers/managing-customers) |
| Throttled flow concurrency | 2–15 concurrent | FIFO = 1. Queue length has no hard limit | [flow concurrency/FIFO](https://prismatic.io/docs/integrations/triggers/fifo-queue) |
| FIFO deduplication window | 10 min | Same **Deduplication ID** inside the window means the request is dropped | FIFO |
| Flow retry attempts | up to 10 | **Retry Attempts** | [automatic retry](https://prismatic.io/docs/monitor-instances/retry-and-replay/automatic-retry) |
| Flow retry granularity / max delay | 1 min / 24 h | Exponential backoff factor is 2 and is capped at 24 h | automatic retry |
| Step retry backoff | factor 2 | **Seconds Between Attempts**, **Max Attempts** (no maximum documented) | [error handling](https://prismatic.io/docs/integrations/low-code-integration-designer/error-handling) |
| Billing unit | GB-seconds | seconds run × allocated GB, per instance per month. Paused instances are not billed | llms-full #255 Staying Within Usage Limits; [instances](https://prismatic.io/docs/instances) |

Source: pages cited per row (#249, #250, #251, #252, #254, #255, #280, #156, #182, #197, #203, #283, #293, #295, #305, #506).

## Runner environment

- Every execution and every designer test run is an isolated Node 22 container. Two instances of the same integration
  never share memory or a filesystem.
- **Instance profiles** (Settings → Instance Profiles) set: allocated memory (1–10 GB), step result retention on/off,
  log retention on/off, and **Quickstart** (keeps runners warm to cut cold starts; useful for synchronous flows).
  You assign one per integration (**Default Instance Profile** in Integration Details) and can override it per instance
  (**Profile** on the instance). The YAML has a top-level `defaultInstanceProfile: Default Instance Profile`
  (verified in `integrations/fizzbuzz/integration.yaml` and `examples/dacodes-stm/netsuite-v1.yaml`).
- Memory traps in low-code flows (#251):
  - Large files multiply in memory: an 80 MB CSV costs about 160 MB to download, about 80 MB to persist as a step result,
    and about 12× its size to parse into objects (about 960 MB).
  - **A loop's result is an array of its last step's result for every iteration**: 50 KB × 10,000 iterations = 500 MB.
    End the loop body with a no-op code step that returns `{ data: null }`.
  - Thousands of log lines in a loop inflate the async logger's memory. Log per batch instead.
- Cost levers (#255): prefer webhooks over polling (a 5-minute poll is 8,640 runs a month); poll diffs with a cursor in flow
  state; enable singleton executions; use bulk APIs (5,000 × 200 ms calls is about 17 min, which exceeds the limit);
  don't use Sleep to wait. A sleeping execution is billed like a working one. Use a callback webhook, a scheduled
  status check, or flow concurrency instead. Raising memory raises the cost of the whole run, not just the step
  that needs it.

Source: https://prismatic.io/docs/integrations/integration-runner-environment-limits ; https://prismatic.io/docs/integrations/memory-management ; llms-full #255 Staying Within Usage Limits

## Invocation modes and concurrency controls (trigger settings)

- **Response Type** (trigger): asynchronous (default; the caller gets `{"executionId": ...}`) or synchronous (the caller
  waits and gets the last step's result). The YAML flow key `isSynchronous` is verified (yaml-format.md). Callers can
  override per request with the header `prismatic-synchronous: true|false`. Synchronous callers must follow 303 redirects.
  A final **Stop Execution** step (or a result with `statusCode`) sets the HTTP status code, but the response body is then `null`.
- **Flow control** tab on webhook / app-event webhook triggers: **Parallel** (default), **Throttled** (2–15),
  **Sequential (FIFO)**, plus an optional **Deduplication ID**. It is not available for management or preprocess flows,
  and FIFO flows must be async. Queued executions show in the Executions tab. When an instance is paused, nothing new is
  queued and existing queue items resume when it is re-enabled. When an instance is deleted, its queue is lost.
  With flow retry enabled, retries keep FIFO order and block the queue until they finish.
- **Enable Singleton Executions** (Flow control tab on schedule and polling triggers): skips a scheduled run while the
  previous one is still running.
- Schedules: every X minutes/hours/days/weeks, or a custom cron string (in **UTC**). A schedule can come from a
  **Schedule**-type config var. **Never** disables the schedule.
- YAML keys for flow control, singleton and schedule settings: **UNVERIFIED** (not present in our exports).

Source: https://prismatic.io/docs/integrations/triggers/webhook/synchronous-and-asynchronous ; https://prismatic.io/docs/integrations/triggers/fifo-queue ; https://prismatic.io/docs/integrations/triggers/schedule

## Instances: deploy, versions, pause, delete

- An **instance** is one integration version configured for one customer (config wizard: connections plus config vars).
  On deploy, Prismatic creates a webhook URL per flow and registers schedule triggers.
- **Deploy order** (each deploy, *including re-deploys after config edits*):
  1. Trigger `onInstanceDeploy` functions run one after another (in no guaranteed order).
  2. Flows whose trigger is the **Instance Deployed** management trigger start in parallel as normal async executions
     (15-min limit). Nothing waits for them.
  3. Trigger `webhookLifecycleHandlers.create` functions run one after another (these also run when you enter listening
     mode in the designer).
  The whole deploy must finish in 30 s, so put long setup (such as an initial sync) in an Instance Deployed flow and
  **make it idempotent**: it also fires on version upgrades (#68).
- **Delete** runs `onInstanceDelete` and `webhookLifecycleHandlers.delete` (the latter also runs when you leave listening mode),
  and flows with the **Instance Remove** management trigger. Deleting removes the instance and its associated data,
  including queued FIFO items. Prefer disabling.
  User-level-config integrations also have **User Level Config Deploy/Remove** triggers.
- **Enable/pause**: the instance **Summary** tab → **Status** (Enabled ⇄ Paused). A paused instance runs no schedules and
  answers no webhooks, and it is not billed.
- **Unconfigured instance** (**Skip configuration**): not deployed until the customer configures it. It does not count
  toward the monthly instance count.
- **Versions**: each publish (**Version history** → **Save & Publish** with a note) creates a new integration version.
  Versions can be toggled **Available/Unavailable**; Unavailable versions cannot be deployed. Instances are **pinned** to a
  version. When a newer one exists the instance shows **New Version Available**, and you upgrade with **Reconfigure** →
  **Integration Version**. Rolling back works the same way (pick an older version). Different customers can run
  different versions.
- The marketplace shows one chosen version, set via **Marketplace configuration** or the publish drawer. Removing an
  integration from the marketplace does **not** remove existing instances.
- Testing: the instance **Test** tab, or `prism instances:flow-configs:test <flowConfigId>`.

Source: https://prismatic.io/docs/instances ; https://prismatic.io/docs/instances/deploying ; https://prismatic.io/docs/instances/managing ; https://prismatic.io/docs/integrations/lifecycle ; https://prismatic.io/docs/integrations/triggers/management ; https://prismatic.io/docs/integrations/low-code-integration-designer ; https://prismatic.io/docs/integrations/preparing-for-marketplace ; llms-full #186 Testing Instances

## YAML import → instances (what changes for running customers)

- Import (designer **Integration details** → **Import**, or `prism integrations:import --path f.yaml`) changes the
  integration definition only. Customers are affected only after you **publish** (`prism integrations:publish <id>
  --comment ...`) **and** each instance is upgraded (Reconfigure, or the `updateInstance` mutation with the new version ID).
- Flows and config vars are matched **by name**. If you rename one without a `renameAttributes` block
  (`renameAttributes.flows[]` / `renameAttributes.requiredConfigVars[]`, each `{oldName, newName}`, documented in #132),
  the old one is deleted and a new one created:
  - renamed flow: **new webhook URL** once an instance upgrades, which breaks third-party webhooks pointed at the old URL;
  - renamed config var: customers must re-enter it on upgrade, **including re-authenticating OAuth connections**.
- Step renames break `reference` inputs (see `../yaml-format.md`). That is a separate problem from the one above.

Source: https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions

## Persisted state

| Level | Scope | Persist Data actions (prefix → key stem) | `context` property (code step) |
|---|---|---|---|
| Execution | one execution, in memory, starts as `{}` | `Execution -` → `*Execution*` | `executionState` |
| Flow | one flow of one instance | `Flow -` → `*Instance*` (historical name) | `instanceState` |
| Cross-flow | all flows of one instance | `Cross Flow -` → `*CrossFlow*` | `crossFlowState` |
| Integration | all flows of **all instances** (all customers) | `Integration -` → `*Integration*` | `integrationState` |

- Each level has the same actions: Save Value (inputs **Key**, **Value**, **Key/Values**), Get Value (**Key**,
  **Default Value**; returns `null` if the key is unset and no default is given), Save Current Time (UTC), Append Value To
  List, Append Multiple Values To a List, Add Value To Set, Remove Value From List/Set, Increment/Decrement Value
  (**Amount**), Remove Value (**Key**, **Multiple Keys**), List Keys, Clear All State. **Get Persist Data Usage Metrics**
  (`getUsage`) returns the byte sizes of the flow, cross-flow and integration state. The action keys come from the
  connector page. The YAML input keys are UNVERIFIED (those are labels).
- **Lifecycle**: flow, cross-flow and integration state are loaded at execution start and written back **only if the
  execution succeeds** and only for the levels that changed. Each changed level is written **whole** (not per key).
- Consequences:
  - Concurrent executions: the last one to finish wins, and keys written by the other are lost.
  - A flow that calls a sibling through the cross-flow trigger cannot pass data through state, because the sibling loads
    state before the caller has written it. Pass the data in the cross-flow **Data** input instead (the sibling reads it
    at `results.body.data`).
  - A failed run discards all of its state changes, so already-processed items get processed again next time.
  For ordering or exactly-once processing, use FIFO. Persisted state is not a database: store cursors and IDs, not
  documents. Use S3 or Drive for files, DynamoDB or Firebase for thousands of keys.
- In a code step, read `context.crossFlowState["k"]`. To write, either mutate `context.<level>State` or return
  `{ data, crossFlowState: { k: v } }`. A key set to `null` is deleted.
- `webhookLifecycleHandlers` cannot see flow state. Use cross-flow state with keys that are unique per flow (#22).

Source: https://prismatic.io/docs/integrations/persist-data ; https://prismatic.io/docs/components/persist-data

## Executions and logs

- An execution is one run of one flow. The same flow can run concurrently. A flow calling a sibling's webhook creates a
  separate execution.
- Where to look: the instance **Executions** tab (step results, the invocation payload of failed runs) and **Logs** tab;
  the global **Executions** / **Logs** sidebar entries; or a customer's tabs. Log filters: **Log Type** (execution,
  connection, data source, trigger), time range, **Log Severity**, **Flow**.
- Logs specific to where they run: connection logs (log icon next to the connection); data source logs and trigger
  lifecycle logs (`onInstanceDeploy`/`onInstanceDelete`) are in the designer's **Test Configuration** drawer → **Logs**.
- Log levels: `debug`, `info`, `warn`, `error` (and `metric` in log streams, level 99). Standard lines: Instance Start/End
  (info), Step Started (info), Step Failed (error). Code steps log with `context.logger.{debug,info,warn,error}`, and
  `logger.metric({...})` is for external streams.
- Retention is 14 days for logs and step results. Orgs with custom retention get a per-instance toggle to disable storage.
- Step results are serialized with **MessagePack**. Functions are not serializable (`P10002`), and other unsupported
  types cause `P10003`. The API returns them via `executionResult` (out of scope here).
- **Statuses**: the docs show no enum values. The API has `status: ExecutionStatus`, `error`, `retryCount`,
  `retryNextAt`, `replayForExecution`, `queuedAt`/`resumedAt`, `isLre` (Long Running Execution) and `spendMbSecs`
  (#93, API reference).
- External log streaming (Settings → **Log Streams**) depends on your plan.

Source: https://prismatic.io/docs/monitor-instances/executions ; https://prismatic.io/docs/monitor-instances/logging

## Error handling, retry and replay

- **Step-level** (step → **Error Handling** tab → **Error Handler Type**):
  - **Fail**: stops the flow.
  - **Ignore**: continues. The step result carries an `error` property, which you can branch on with **exists**.
  - **Retry**: **Seconds Between Attempts**, **Max Attempts**, **Exponential Backoff** (×2), **Ignore Final Error**.
  YAML (verified): `errorConfig: { errorHandlerType, delaySeconds, maxAttempts, usesExponentialBackoff, ignoreFinalError }`.
  Only `ignore` has been seen as a value; `fail`/`retry` spellings are UNVERIFIED.
- **Flow-level automatic retry** (trigger → **Flow retry**). Only for **asynchronously** invoked flows. The flow reruns
  from step 1 with the original payload, so it must be idempotent.
  - **Retry Attempts**: up to 10.
  - **Minutes Between Attempts**: precise to the minute (a 4-minute retry after a failure at 10:24 can run at 10:28 or 10:29).
  - **Exponential Backoff**: 3 → 6, 12, 24, 48 min…, capped at 24 h.
  - **Unique Cancellation ID**: a reference such as `results.body.data.productId` or a header. A newer invocation with
    the same ID cancels pending retries of older ones.
  - Once the attempts are exhausted, the execution is marked failed and **Execution Failed** monitors fire.
    **Execution Failed, Retry Pending** fires for intermediate failures.
  - YAML keys: UNVERIFIED.
- **Replay** (manual): select executions → **Replay**. It reruns the whole flow with the same original webhook payload.
  Replays are linked to the original (`replayForExecution`), so you can find failures that have no successful replay.
  Use it after a long outage or after fixing a bug. Bulk replay uses the API (`executionResults` with
  `error_Isnull: false, replayForExecution_Isnull: true`, then `replayExecution`; pages are capped at 100 results).

Source: https://prismatic.io/docs/integrations/low-code-integration-designer/error-handling ; https://prismatic.io/docs/monitor-instances/retry-and-replay ; https://prismatic.io/docs/monitor-instances/retry-and-replay/automatic-retry ; https://prismatic.io/docs/monitor-instances/retry-and-replay/replaying-failed-executions

## Alerting

- Model: an **alert monitor** (attached to **one instance**) = one or more **triggers** + recipients (alert groups,
  users, webhooks). Each time a trigger fires it creates an **alert event**, and failures keep firing until they are
  resolved. Monitors cannot be attached to preprocess flows (shared endpoint).
- Instance monitor triggers: **Execution Completed**, **Execution Duration Matched or Exceeded** (threshold),
  **Execution Failed**, **Execution Failed, Retry Pending**, **Execution Overdue** (no run within an interval; good for
  schedules), **Execution Started**, **Instance Disabled**, **Instance Enabled**, **Instance Removed**,
  **Log Level Matched or Exceeded**, **Connection Threw an Exception** (expired or revoked credentials, failed OAuth
  refresh). Status triggers are instance-wide, and execution triggers can be flow-specific.
  Org/customer-level: **Concurrency Threshold Warning**, **Customer Concurrency Threshold Warning** (both at 80%).
- **Alert groups** (Settings → Alert Groups): org users and/or customer users plus webhooks. Use one group per internal
  team and one per customer.
- **Alert webhooks** (Settings → Alert Webhooks): URL, optional headers (auth), and a **Payload Template** with `$SUBJECT`
  (always "Prismatic.io Alert"), `$NAME`, `$INSTANCE`, `$INSTANCE_ID`, `$EXECUTION_ID`, `$CUSTOMER`, `$CUSTOMER_EXTERNAL_ID`,
  `$FLOW`, `$TRIGGER`, `$STEP`, `$URL`. Common targets are Slack, PagerDuty and OpsGenie.
- CLI: `prism alerts:{groups,monitors,webhooks,triggers}:*`. Monitors are instance-level config, not part of the
  integration YAML (inferred from the model; UNVERIFIED).

Source: https://prismatic.io/docs/monitor-instances/alerting ; https://prismatic.io/docs/monitor-instances/alerting/alert-groups ; https://prismatic.io/docs/monitor-instances/alerting/alert-monitors ; llms-full #191 Alert Webhooks

## Multiple regions

- Each region is a separate stack with its own tenants, component versions and logins. Hosts seen in the docs:
  `app.prismatic.io` (US commercial, default), `app.eu-west-1`, `app.eu-west-2`, `app.ca-central-1`,
  `app.ap-southeast-2`, `app.af-south-1`, `app.us-gov-west-1` (`*.prismatic.io`). Point `prism` at a region with
  `PRISMATIC_URL` plus a per-region `PRISM_REFRESH_TOKEN`, or with `--profile`.
- To move an integration, export it (**Save to file**, or `prism integrations:export <id>`) and import it in the target region.
  - Component versions are numbered independently per region (v50 in the US can be v2 in the EU). Export with
    **Save to file with latest component versions** / `--latest-components` so the import uses the latest versions in
    the target region.
  - Custom components must be published to each region **first** (`prism components:publish` per region). Import errors
    usually mean a missing or old custom component.
- Pipeline order: publish components → `integrations:import` → `integrations:publish` → `updateInstance` per instance.
- Instances, customers, config values, persisted state, logs and monitors do not move with the YAML (inferred: the YAML
  holds only the definition). Customers re-deploy in the target region and get new webhook URLs.

Source: https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions

## Troubleshooting checklist

1. Open the failed execution and find the first **Step Failed** log and the invocation payload. Check step results
   (kept 14 days).
2. Is the failure transient (5xx, timeout)? Add a step-level Retry or a flow-level retry. Is it bad data? Use **Ignore**
   plus a branch on `error` to a dead-letter path. After fixing it, publish, upgrade the instance and **Replay**.
3. Out of memory? Enable **Debug Mode** (instance **Summary** tab, or the designer test drawer). It logs `duration` (ms)
   and `memoryUsage.rss` (MB) after each step, and the trigger exposes `globalDebug` for branching. Code steps can use
   `context.debug.enabled`, `context.debug.timeElapsed.mark/measure`, `context.debug.memoryUsage`. Turn debug off
   afterwards because it slows runs. Fixes: null-out loop results, stream large files, raise memory via an instance profile.
4. Timeouts: over 15 min, chunk the work (large data sync, recursive or parallel flows). Sync over 29–30 s, switch
   to async. Deploy over 30 s, move the work to an Instance Deployed flow.
5. HTTP 429 from webhooks: the org or customer concurrency cap was hit. Use Throttled/FIFO or stagger schedules, and add
   a Concurrency Threshold monitor.
6. Duplicate or missed records: concurrent state writes, overlapping schedules (enable singleton), or upstream
   at-least-once delivery (FIFO Deduplication ID).
7. Webhook URL changed after an upgrade: a flow was renamed without `renameAttributes`.
8. Errors `P10001` (> ~128 MB result), `P10002` (functions in the result; fix with `JSON.parse(JSON.stringify(x))`),
   `P10003` (a type that MessagePack cannot serialize).

Source: https://prismatic.io/docs/integrations/troubleshooting ; https://prismatic.io/docs/integrations/memory-management

## Discrepancies and open questions

- **Sync timeout**: 30 s (runner limits, cross-flow) vs 29 s (API Gateway, sync/async page). Design for < 29 s.
- **Sync response delivery**: the runner page says the response is *always* written to S3 with a 303. The sync/async page
  says only when it is > 5 MB, or when `prismatic-prefer-redirect-sync-response: true` is sent. Always follow redirects.
- **Step result max**: 500 MB documented, but `P10001` fires on Buffers > 128 MB. The practical ceiling for file results is lower.
- **Webhook payload**: "6MB" (runner limits) vs "approximately 6MB" (large files, parallel processing pages).
- **Memory above 1 GB**: the runner page says instance profiles allow up to 10 GB. The memory page says to contact the
  account manager for a proposal. Probably both: the feature exists but is gated or paid.
- **Persist Data connector intro** says "three ways" (execution, flow, cross-flow), but the connector has
  `Integration -` actions and #252 lists four levels. Treat it as four.
- **Long Running Executions**: the API exposes `isLre`, a plan flag and "maximum concurrent long running executions",
  but no guide explains them. They might be a way past the 15-min limit. UNVERIFIED.
- **Execution status values** (`ExecutionStatus` enum) are not listed in the dump.
- Not documented: CPU allocation, a maximum for step-level **Max Attempts** / **Seconds Between Attempts**, the size limit
  of execution state, log volume limits other than the 4096-char line truncation, and what a webhook caller receives
  when the instance is paused.
- Does flow-level retry apply to scheduled triggers? The page says "asynchronously-invoked instances", which presumably
  includes schedules. UNVERIFIED.
- Replay presumably runs on the instance's *current* integration version (the docs imply this with "fix a bug, then
  replay") but never say so explicitly.
- YAML keys for flow retry, flow control (throttle/FIFO/dedupe/singleton) and schedules are UNVERIFIED. The code-native
  `queueConfig` names (`concurrencyLimit`, `usesFifoQueue`, `dedupeIdField`, `singletonExecutions`) may hint at them, but
  they are not proof.
- The #132 header URL (`/configure-prismatic/deployment-regions`) is wrong for this content. Other pages link
  `deployment-regions` for *logging in* to regions, so two pages probably exist, and the region list page is not in the dump.
