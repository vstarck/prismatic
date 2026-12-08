# Integration YAML format

> **Status:** partial. Prismatic does not publish a full schema for the integration YAML.
> This page separates what is **documented**, what we have **observed** in real exports, and what is
> still **unknown**. Arc `0002-yaml-tooling` exists to fill the gaps from real exports.

## How YAML is produced and consumed

- Export: `prism integrations:export <INTEGRATION_ID> > file.yaml`
- Import: `prism integrations:import --path ./file.yaml`
- See [cli.md](cli.md) for flags and caveats.

## Documented (official docs example)

Source: <https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions>

Top-level keys seen in the docs example:

| Key | Notes |
|---|---|
| `definitionVersion` | `7` in the docs example. Not explained. Do not assume it is stable. |
| `name` | Integration name. |
| `endpointType` | Webhook endpoint configuration. Values UNVERIFIED. |
| `flows` | List of flows. Each has `name`, `description`, `isSynchronous`, `endpointSecurityType` and `steps`. |
| `configPages` | List of pages. Each has `name`, `userLevelConfigured` and `elements` (`type: configVar`, `value`). |
| `requiredConfigVars` | List. Each has `key`, `description`, `dataType`, `orgOnly` and `defaultValue`. |
| `renameAttributes` | `oldName`/`newName` pairs for `flows` and `requiredConfigVars`. These let an import match renamed items to existing ones instead of recreating them. **Observed 2026-12-03** (Rillet DEV, `prism integrations import --replace`): a renamed flow keeps its `stableId` and webhook URL even when the same import adds a new flow with the old name (that one gets a new `stableId`); `renameAttributes` is import-only, not in a re-export. |

Notes from the same page:
- Exports pin component **versions**. Use `--latest-components` on export when the YAML
  will be imported into another region/stack, where the pinned versions may not exist.

## Observed in real exports

Sources (sandbox exports, explore them with `tools/iview` rather than reading them whole):
- `examples/dacodes-stm/netsuite-v1.yaml` (2026-10-29: 4,424 lines, 7 flows, 137 steps, 18 config vars)
- `examples/dacodes-stm/generic-router-export.yml` (2026-10-30: 819 lines, 1 flow, 23 steps, nested branches in a loop,
  Prismatic API steps, a filled-in `template` input). Designer screenshot: `generic-router-export.png`.

Findings confirmed by both exports are marked as such. Others are "seen once".

### Top level
`category`, `configPages`, `defaultInstanceProfile`, `definitionVersion` (7), `description`,
`documentation`, `endpointType` (`flow_specific`), `flows`, `name`, `requiredConfigVars`.
`renameAttributes` was **absent** from this export. It seems to be something you add for imports, not
something exports produce (UNVERIFIED).

**Every mapping's keys are sorted alphabetically.** That is why, for example, `branches` comes before
`inputs` and `name` inside a step. It suggests exports are deterministic, so a normalizer may be
unnecessary (confirm with a re-export diff).

### Flows
Keys: `name`, `description`, `endpointSecurityType` (`customer_optional`), `isAgentFlow`,
`isSynchronous`, `steps`.

### Steps
```yaml
- action:
    component: { isPublic: true, key: netsuite, version: 19 }   # component pinned per step
    key: getRecord                                               # action key
  description: ''
  inputs: { <inputName>: <input>, ... }
  name: Get Invoice
  isTrigger: true          # only on the first step of a flow
  errorConfig: { errorHandlerType: ignore, delaySeconds, maxAttempts, usesExponentialBackoff, ignoreFinalError }  # optional
  branches: [ { name, steps: [...] } ]   # branch steps only
  steps: [...]                           # loop steps only (loop body)
```
- **Per-component YAML** (action keys, input keys seen in exports, examples, result paths, behavior) lives in
  the **[component cards](components/README.md)**, generated from our exports by `npm run cards`. This file keeps only
  the format that is common to every step.
- Containers: branch steps hold `branches: [{ name, steps }]` (conditions in `inputs.conditions`, see the branch card);
  loop steps hold their body in `steps`. The first step of a flow has `isTrigger: true`.
- Private (custom) components have `isPublic: false`.

### Inputs
Every input is `{ type, value }`:

| type | value | Notes |
|---|---|---|
| `value` | literal string | Booleans and numbers are strings too (`'false'`, `'0'`) |
| `reference` | `<stepId>.results[.path]` | `stepId` is derived from the step **name** (rule below) |
| `configVar` | config var key | `''` means not set (an optional input) |
| `complex` | list | Items are `{ name?, type, value }`. `name` can itself be an input (e.g. headers) |
| `template` | string | Static text with `{{$<stepId>.results.<path>}}` placeholders (see below) |

**Template inputs** (verified in `generic-router-export.yml`): the value is a string (a block scalar for multi-line
text) with placeholders `{{$<stepId>.results.<path>}}`. They can replace a whole value or sit inside text:
```yaml
url:   { type: template, value: '{{$getWebhookUrl.results.data.data.instance.flowConfigs.nodes.0.webhookUrl}}' }
query: { type: template, value: "query {\n  instance(id: \"{{$getInstance.results.data.data.instance.id}}\") { … } }" }
```
The syntax for config vars inside templates is still UNVERIFIED.

**Array indexes in reference paths:** both forms appear: `.0` (`listCustomers.results.data.data.customers.nodes.0.id`,
also inside templates) and `[0]` (`getNsAccount.results.data.items[0].id` in netsuite-v1).

**Branch names** are free text chosen in the designer (`Yes`, `True`, `Success`, `Exist`…). The fallback branch is
always named `Else` and has no condition.

**Step id rule**, observed in the samples and verified against every `reference` input in **both** exports
(e.g. `Get WEBHOOKS Instance URL` → `getWebhooksInstanceUrl`, `Build WebhookUrl Query` → `buildWebhookurlQuery`): split the name on
non-alphanumeric characters, lowercase each word, capitalize every word except the first, join.
Capitals inside a word are *not* boundaries, so this is not lodash `camelCase`:
`Get TaxCode From QueryResult` → `getTaxcodeFromQueryresult`, `Build Credit Memo URL` → `buildCreditMemoUrl`.
Consequence: **renaming a step breaks every reference to it** unless the references are updated too.

### Config vars (`requiredConfigVars`)
- `dataType` values seen: `connection`, `string`, `jsonForm`, `picklist`.
- Common keys: `key`, `dataType`, `orgOnly`, `defaultValue`, `description`, `meta`
  (`visibleToCustomerDeployer`, `visibleToOrgDeployer`), `collectionType` (`valuelist`),
  `useScopedConfigVar`, `pickList`.
- `connection` vars: `connection: { component, key }` (e.g. `netsuite` / `oauthClientCredentials`),
  `onPremiseConnectionConfig`, and `inputs` with **actual field values** (`clientId`, `privateKey`, …),
  each with its own `meta`. ⚠️ **Exports carry connection values.** In this sample they are placeholders,
  but a real org export would contain real credentials.
- `jsonForm` vars: `dataSource: { component: { isPublic, key: code, version }, key: runCodeJsonForm }`
  (component `code`, action `runCodeJsonForm`) with `inputs.code` (JS), `inputs.connection` (configVar)
  and `inputs.contextValue`.
  - The code runs at configuration time (`async (context, { connection, contextValue })`) and returns
    `{ schema, uiSchema, data }`: a JSON Schema form the wizard renders (rows: `type: array` of objects). A dropdown with
    labels is `oneOf: [{ title, const }]`. The `inputs.*` carry `meta: { orgOnly: true, visibleTo*: false }`.
  - The connection can be the ERP's: QuickBooks' "Invoice Dynamic Mapper" (`quick-books-export.yml`) calls the
    QuickBooks API with `connection.token` at configuration time and offers the results as `oneOf`. Most DealHub
    mappings instead read field names from DealHub's `/prismatic/schema` (Billy connection). 77 `jsonForm` vars in
    DealHub's exports (2026-12-02).
  - Code steps read the saved rows as an array: `configVars["Subsidiary Field Mapping"] || []` (Xero, NetSuite;
    inferred from their code, not seen in a run).
  - Observed (Rillet DEV instance, 2026-12-02): the wizard renders a `type: array` schema as a table with "Add" and
    per-row delete; `oneOf` as a dropdown (plus "None"); `required` errors block Finish. A property without `title` gets
    a header split from its name ("DealHub Entity" → "Deal Hub Entity"). The saved value, read through the GraphQL API,
    is JSON text.
- **Scoped connections** (customer, organization or user connections managed outside the integration) appear as
  a `connection` var with **no inputs**, `meta.visibleTo*: false` and `useScopedConfigVar: <uuid>`. They
  are on no config page by design, so the secret stays out of the YAML. Integration-scoped connections (with
  `inputs` values) do carry their values in the export
  ([connections](https://prismatic.io/docs/integrations/connections), see
  `low-code/config-and-connections.md`).

### Config pages
`{ name, tagline, userLevelConfigured, elements: [{ type: configVar | htmlElement, value }] }`.
`htmlElement` values are raw HTML.

## Curated docs

Behavior, limits and UI concepts (not YAML keys) are condensed in [`low-code/`](low-code/README.md).
The docs give UI **labels**, never YAML keys, so this file stays the authority for keys.

### YAML version (verified)
Prismatic parses **YAML 1.1**: an unquoted `Yes`, `No`, `On` or `Off` becomes a boolean. A branch named `Yes` written bare
failed `validate-yaml` with `name: 'True' is not a str`. Exports quote such names (`name: "True"`). Generators using the
`yaml` package must pass `version: '1.1'` (its default 1.2 leaves `Yes` bare). Source: `integrations/rillet/build-yaml.mjs`,
`validate-yaml` against DealHub DEV, 2026-11-17.

## Unknown / open questions

- Config var placeholders inside `template` inputs.
- **Code step results when the return value has no `data` key** (e.g. `return { dataPayload, account }` or
  `return { error: "…" }`, used in both exports, with later steps reading `<step>.results`). The docs only define
  `{ data }`. Check an execution log to see what `<step>.results` holds in that case.
- Whether imports accept a different `definitionVersion`.
- Whether `isAgentFlow`, `defaultInstanceProfile` and `documentation` change import behavior.
- Which fields are server-generated, and whether export → import → export is byte-identical.
- Whether exports from a production org include real connection secrets (assume yes).

- **Data source inputs get their defaults on import** (2026-12-08, rillet `subsidiaryMapping`): an input the YAML omits but
  the component declares with a default (`keyDescription`) is written into the definition with that default and no
  `meta`, so the re-export differs. Set such inputs explicitly to keep the round trip exact.
