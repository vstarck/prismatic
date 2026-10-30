# Component cards

<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->

One card per Prismatic component we use, or plan to use. Use them as the **YAML-authoring reference**:
action keys, **YAML input keys seen in real exports** (✅) versus docs labels only (❓ UNVERIFIED), result
paths, an example step copied from an export, and hand-written notes.

Regenerate after adding or refreshing an export: `npm run cards` (CI-style check: `npm run cards -- --check`).
Behavior docs: `../low-code/`. Evidence data for `iview check`: `_observed.json`.

| Card | Versions | Actions used | Status |
|---|---|---|---|
| [Branch (`branch`)](branch.md) | v37 | `branchOnExpression` | used |
| [Code (`code`)](code.md) | v87 | `runCode` | used |
| [Cross Flow (`cross-flow`)](cross-flow.md) | v2 | `crossFlow`, `invokeFlow` | used |
| [dealhub-billing (`dealhub-billing`)](dealhub-billing.md) | v1 | `dealhubCallback`, `getAccount` | used (private) |
| [HTTP (`http`)](http.md) | v108 | `httpPost` | used |
| [Log (`log`)](log.md) | v24 | `writeLog` | used |
| [Loop (`loop`)](loop.md) | v21 | `loopOverItems` | used |
| [Management Trigger (`management-triggers`)](management-triggers.md) | — | — | planned (docs only) |
| [Oracle NetSuite (`netsuite`)](netsuite.md) | v19 | `createRecord`, `getRecord`, `rawRequest`, `suiteQLQuery` | used |
| [Persist Data (`persist-data`)](persist-data.md) | v33 | `appendInstanceValueToList`, `getInstanceValue`, `saveInstanceValue` | used |
| [Prismatic (`prismatic`)](prismatic.md) | v19 | `getInstance`, `listCustomers`, `rawRequest` | used |
| [Recursive Flow (`recursive-flow`)](recursive-flow.md) | — | — | planned (docs only) |
| [Schedule Trigger (`schedule-triggers`)](schedule-triggers.md) | — | — | planned (docs only) |
| [SendGrid (`sendgrid`)](sendgrid.md) | v82 | `sendEmail` | used |
| [Sleep (`sleep`)](sleep.md) | v7 | `sleep` | used |
| [Stop Execution (`stop-execution`)](stop-execution.md) | v23 | `stopExecution` | used |
| [Universal Webhook (`webhook-triggers`)](webhook-triggers.md) | v13 | `webhook` | used |

**Not used as evidence** (their keys don't count as observed):

- `integrations/fizzbuzz/integration.yaml`: hand-authored, not yet round-tripped through Prismatic (remove from this list once imported and re-exported)

<!-- GENERATED:END -->
