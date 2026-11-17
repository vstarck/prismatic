# Component cards

<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->

One card per Prismatic component we use, or plan to use. Use them as the **YAML-authoring reference**:
action keys, **YAML input keys seen in real exports** (✅) versus docs labels only (❓ UNVERIFIED), result
paths, an example step copied from an export, and hand-written notes.

Regenerate after adding or refreshing an export: `npm run cards` (CI-style check: `npm run cards -- --check`).
Behavior docs: `../low-code/`. Evidence data for `iview check`: `_observed.json`.

| Card | Versions | Actions used | Status |
|---|---|---|---|
| [Branch (`branch`)](branch.md) | v3, v5, v7, v37 | `branchOnExpression` | used |
| [Code (`code`)](code.md) | v8, v10, v87 | `runCode` | used |
| [Collection Tools (`collection-tools`)](collection-tools.md) | v10 | `flatten` | used |
| [Cross Flow (`cross-flow`)](cross-flow.md) | v2, v3 | `crossFlow`, `invokeFlow` | used |
| [dealhub-billing (`dealhub-billing`)](dealhub-billing.md) | v1, v15, v16, v21 | `createPayment`, `dealhubCallback`, `getAccount` | used (private) |
| [dealhub-billy (`dealhub-billy`)](dealhub-billy.md) | v5 | `dealhubCallback` | used (private) |
| [HTTP (`http`)](http.md) | v10, v108 | `httpPost` | used |
| [Log (`log`)](log.md) | v3, v5, v24 | `writeLog` | used |
| [Loop (`loop`)](loop.md) | v3, v4, v6, v21 | `breakLoop`, `loopNTimes`, `loopOverItems` | used |
| [Management Trigger (`management-triggers`)](management-triggers.md) | v5 | `instanceDeploy` | used |
| [Oracle NetSuite (`netsuite`)](netsuite.md) | v19, v23 | `createRecord`, `deleteRecord`, `getRecord`, `rawRequest`, `suiteQLQuery`, `updateRecord` | used |
| [Persist Data (`persist-data`)](persist-data.md) | v9, v11, v33 | `appendInstanceValueToList`, `getInstanceValue`, `saveInstanceValue` | used |
| [Prismatic (`prismatic`)](prismatic.md) | v4, v5, v19 | `getInstance`, `listCustomers`, `rawRequest` | used |
| [Recursive Flow (`recursive-flow`)](recursive-flow.md) | — | — | planned (docs only) |
| [Sage Intacct (`sage-intacct`)](sage-intacct.md) | v15 | `createCustomer`, `getARAdjustment`, `getCustomer`, `getInvoice`, `queryAndList`, `rawRequest` | used |
| [Schedule Trigger (`schedule-triggers`)](schedule-triggers.md) | v6 | `schedule` | used |
| [SendGrid (`sendgrid`)](sendgrid.md) | v7, v15, v19, v82 | `sendEmail` | used |
| [Sleep (`sleep`)](sleep.md) | v2, v7 | `sleep` | used |
| [Stop Execution (`stop-execution`)](stop-execution.md) | v3, v5, v23 | `stopExecution` | used |
| [Universal Webhook (`webhook-triggers`)](webhook-triggers.md) | v6, v8, v13 | `webhook` | used |
| [Xero (`xero`)](xero.md) | v10 | `getContact`, `getInvoice`, `getPayment`, `listAccounts`, `listConnections`, `rawRequest` | used |

**Not used as evidence** (their keys don't count as observed):

- `integrations/fizzbuzz/integration.yaml`: hand-authored, not yet round-tripped through Prismatic (remove from this list once imported and re-exported)

<!-- GENERATED:END -->
