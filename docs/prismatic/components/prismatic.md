<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Prismatic (`prismatic`)

| | |
|---|---|
| Component key | `prismatic` |
| Versions in our exports | v4 (17 steps), v5 (3 steps), v19 (7 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/generic-router-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml |
| Docs | https://prismatic.io/docs/components/prismatic · `pdocs show '#409'` |
| Connections seen | apiKey (config var "Prismatic Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `rawRequest` ("Raw GraphQL Request"): used in 21 steps

> Send raw GraphQL request to Prismatic

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Prismatic Connection"` |
| ✅ | `query` | ≈ Query or Mutation | reference, template, value | `<text 36 lines, 653 chars>` |
| ✅ | `variables` | ≈ GraphQL Variables | complex | `[customer: ref:listCustomers.results.data.data.customers.nodes.0.id, enabled: "true"]` |

**Results read by other steps as:** `<step>.results.data.data.instance.flowConfigs.nodes`, `<step>.results.data.data.instance.flowConfigs.nodes.0.webhookUrl`, `<step>.results.data.data.instance.flowConfigs.nodes.0.webhookUrl}}`, `<step>.results.data.data.instances.nodes`, `<step>.results.data.data.integrations.nodes.0.id`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L472–489</summary>

```yaml
- action:
    component:
      isPublic: true
      key: prismatic
      version: 19
    key: rawRequest
  description: ''
  inputs:
    connection:
      type: configVar
      value: Prismatic Connection
    query:
      type: reference
      value: buildWebhookurlQuery.results
    variables:
      type: complex
      value: []
  name: Get Webhook URL
```

</details>

## `getInstance` ("Get Instance"): used in 3 steps

> Get the information and metadata of an existing instance

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Prismatic Connection"` |
| ✅ | `instanceId` | Instance Id | reference | `ref:processInstances.currentItem.id` |

**Results read by other steps as:** `<step>.results.data.data.instance.id}}`, `<step>.results.data.data.instance.name`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L384–398</summary>

```yaml
- action:
    component:
      isPublic: true
      key: prismatic
      version: 19
    key: getInstance
  description: ''
  inputs:
    connection:
      type: configVar
      value: Prismatic Connection
    instanceId:
      type: reference
      value: processInstances.currentItem.id
  name: Get Instance
```

</details>

## `listCustomers` ("List Customers"): used in 3 steps

> List all customers in an organization

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `after` | After | value | — |
| ✅ | `before` | Before | value | — |
| ✅ | `connection` | Connection | configVar | `cv:"Prismatic Connection"` |
| ✅ | `descriptionContains` | Description Contains | value | — |
| ✅ | `externalId` | External Id | reference | `ref:generalRouterProcessor.results.body.data.CustomerExternalId` |
| ✅ | `labelContains` | Label Contains | value | — |
| ✅ | `last` | Last | value | — |
| ✅ | `name` | Name | value | — |
| ✅ | `nameContains` | Name Contains | value | — |
| ✅ | `nameStartsWith` | Name Starts With | value | — |
| ✅ | `offset` | Offset | value | — |

**Results read by other steps as:** `<step>.results.data.data.customers.nodes`, `<step>.results.data.data.customers.nodes.0.id`

<details><summary>Example from <code>examples/dacodes-stm/generic-router-export.yml</code> L41–82</summary>

```yaml
- action:
    component:
      isPublic: true
      key: prismatic
      version: 19
    key: listCustomers
  description: ''
  inputs:
    after:
      type: value
      value: ''
    before:
      type: value
      value: ''
    connection:
      type: configVar
      value: Prismatic Connection
    descriptionContains:
      type: value
      value: ''
    externalId:
      type: reference
      value: generalRouterProcessor.results.body.data.CustomerExternalId
    labelContains:
      type: value
      value: ''
    last:
      type: value
      value: ''
    name:
      type: value
      value: ''
    nameContains:
      type: value
      value: ''
    nameStartsWith:
      type: value
      value: ''
    offset:
      type: value
      value: ''
  name: List Customers
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `apiKey` "Prismatic Refresh Token": inputs Refresh Token, Tenant ID
- `selectCustomer` "Select Customer": inputs Connection
- `selectFlow` "Select Flow": inputs Connection, Integration Id
- `selectInstance` "Select Instance": inputs Connection
- `selectIntegration` "Select Integration": inputs Connection
- `deployInstance` "Deploy Instance": inputs Connection, Instance Id
- `disableInstnce` "Disable Instance": inputs Connection, Instance Id
- `getCurrentUser` "Get Current User": inputs Connection
- `getCustomer` "Get Customer": inputs Connection, Customer
- `getExecution` "Get Execution": inputs Connection, Execution Id
- `getIntegration` "Get Integration": inputs Connection, Integration Id
- `importIntegration` "Import Integration": inputs Connection, YAML Definition, Integration Id
- `listComponents` "List Components": inputs Connection
- `listFlows` "List Flows": inputs Connection, Integration Id
- `listInstances` "List Instances": inputs After, Before, Compatibility, Connection, Customer External Id, Customer, Description, Description Contains, Enabled, First, Integration, Label Contains, Last, Name, Name Contains, Needs Deploy, Offset
- `listIntegrations` "List Integrations": inputs After, All Versions, Before, Category, Category Contains, Connection, Description, Description Contains, First, Has Instances, Has Unpublished Changes, Label Contains, Last, Marketplace, Marketplace Config, Name, Name Contains, Offset, Version Is Available, Version Number, Version Sequence Id
- `publishIntegration` "Publish Integration Version": inputs Comments, Connection, Integration Id
- `testFlow` "Test Flow": inputs Connection, Content Type, Flow Id, Payload
- `updateInstance` "Update Instance": inputs Connection, Description, Instance Id, Name
- `updateIntegration` "Update Integration": inputs Connection, Description, Integration Id, Name

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

Connection: `apiKey`, labelled "Prismatic Refresh Token" (Refresh Token from `prism me:token --type refresh`; optional Tenant ID). YAML input key (observed): `apiKey` (empty in the export).

Data sources: `selectCustomer`, `selectFlow`, `selectInstance`, `selectIntegration`.

| Action key | Label (one line) |
|---|---|
| `rawRequest` | **Used.** Raw GraphQL Request. Inputs: Connection, Query or Mutation, GraphQL Variables. `connection`, `query` (we send an `executionResult(id:)` query), `variables` (complex, `name` = variable name, value = reference). |
| `getExecution`, `getCustomer`, `getInstance`, `getIntegration`, `getCurrentUser` | Get the named object. |
| `listCustomers`, `listInstances`, `listIntegrations`, `listFlows`, `listComponents` | List objects, with filters and cursor inputs. |
| `deployInstance`, `disableInstnce` (sic), `updateInstance` | Manage instances. |
| `importIntegration` (YAML Definition), `publishIntegration`, `updateIntegration`, `testFlow` | Manage integrations. These are **destructive**, so they need human approval per AGENTS.md. |

Source: https://prismatic.io/docs/components/prismatic.md

### From `generic-router-export.yml` (2026-10-30)
- **Designer labels:** `rawRequest` = "Prismatic - Raw GraphQL Request", `listCustomers` = "Prismatic - List Customers",
  `getInstance` = "Prismatic - Get Instance".
- **Result shape is double-wrapped:** GraphQL results are read as `<step>.results.data.data.<field>` (the HTTP body's
  `data`, then GraphQL's `data`). The same holds for `listCustomers` and `getInstance`
  (`listCustomers.results.data.data.customers.nodes.0.id`, `getInstance.results.data.data.instance.name`).
- **`rawRequest` inputs:** `query` (value, reference or **template**) and `variables` (complex list of `name: value`,
  e.g. `customer` ← reference, `enabled` ← `"true"`). Prefer `variables` over templating ids into the query text.
- **Queries used** (Prismatic GraphQL API):
  - `instances(customer: $customer, enabled: $enabled, sortBy: {direction: ASC, field: CREATED_AT})` returns
    nodes with `id name enabled flowConfigs { edges { node { flow { name } webhookUrl } } } customer { externalId }`
  - `instance(id: "…") { flowConfigs(flow_Name: "Integration Router") { nodes { webhookUrl } } }`: filter flow configs by flow name
- **Connection:** `prismatic/apiKey`. The config var holds a Prismatic **API key in plain text** in the export, and it
  grants org-wide API access. Keep it org-only and placeholder it in committed YAML (`iview check` flags it as `possible-secret`).
- `listCustomers` has paging/filter inputs (`externalId`, `name`, `nameContains`, `after`, `offset`, …). Filtering by
  `externalId` is how the router maps a payload to a Prismatic customer.
