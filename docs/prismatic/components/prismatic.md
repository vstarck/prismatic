<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Prismatic (`prismatic`)

| | |
|---|---|
| Component key | `prismatic` |
| Versions in our exports | v19 (1 step) |
| Used in | dacodes-stm/netsuite-v1.yaml |
| Docs | https://prismatic.io/docs/components/prismatic · `pdocs show '#409'` |
| Connections seen | apiKey (config var "Prismatic Connection") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `rawRequest` ("Raw GraphQL Request"): used in 1 step

> Send raw GraphQL request to Prismatic

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `connection` | Connection | configVar | `cv:"Prismatic Connection"` |
| ⚠️ | `query` | — | value | `<text 14 lines, 202 chars>` |
| ⚠️ | `variables` | — | complex | `[id: ref:callFlow.results.executionId]` |
| ❓ | UNVERIFIED | Query or Mutation | — | `See Example` |
| ❓ | UNVERIFIED | GraphQL Variables | — | — |

<details><summary>Example from <code>examples/dacodes-stm/netsuite-v1.yaml</code> L3238–3274</summary>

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
      type: value
      value: |-
        query exampleQuery($id: ID!) {
          executionResult(id: $id) {
            error
            endedAt
            stepResults {
              nodes {
                hasError
                endedAt
                resultsUrl
                stepName
              }
            }
          }
        }
    variables:
      type: complex
      value:
        - name:
            type: value
            value: id
          type: reference
          value: callFlow.results.executionId
  name: Get Execution Result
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
- `getInstance` "Get Instance": inputs Connection, Instance Id
- `getIntegration` "Get Integration": inputs Connection, Integration Id
- `importIntegration` "Import Integration": inputs Connection, YAML Definition, Integration Id
- `listComponents` "List Components": inputs Connection
- `listCustomers` "List Customers": inputs After, Before, Connection, Description Contains, External Id, Label Contains, Last, Name, Name Contains, Name Starts With, Offset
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
