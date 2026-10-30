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
| `renameAttributes` | `oldName`/`newName` pairs for `flows` and `requiredConfigVars`. These let an import match renamed items to existing ones instead of recreating them. |

Notes from the same page:
- Exports pin component **versions**. Use `--latest-components` on export when the YAML
  will be imported into another region/stack, where the pinned versions may not exist.

## Observed in real exports

Source: `examples/dacodes-stm/netsuite-v1.yaml` (sandbox export, 2026-10-29: 4,424 lines,
7 flows, 137 steps, 18 config vars). Explore it with `tools/iview` rather than reading it whole.
One export is a small sample, so treat each finding as "seen once" until more exports confirm it.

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
- **Triggers** seen: `webhook-triggers/webhook`, and `cross-flow/crossFlow` for flows that only other flows call.
- **Branch**: `branch/branchOnExpression`. `inputs.conditions` is a `complex` list with one entry per
  branch: `{ name: <branch name>, type: complex, value: <expression> }`. Expressions are prefix
  arrays, e.g. `[and, [exists, {type: reference, value: getInvoice.results.data}]]`. The `Else`
  branch appears in `branches` but has no condition.
- **Loop**: `loop/loopOverItems` with `inputs.items` (a reference). The body is under `steps`, and the current
  item is referenced as `<loopStepId>.currentItem` (plus `<loopStepId>.index`, 0-based). After the loop,
  `<loopStepId>.results` is the array of the **last body step's** results, one per iteration
  ([looping docs](https://prismatic.io/docs/integrations/low-code-integration-designer/looping/)).
  The loop component also has `loopNTimes` ("Repeat X Times") and `breakLoop`
  ([component docs](https://prismatic.io/docs/components/loop/)). The YAML input key for
  `loopNTimes`'s "Number of Iterations" is UNVERIFIED (not documented, not yet seen in an export).
- **Code step**: `code/runCode`. `inputs.code.value` holds the JS source (a block scalar in the export):
  `module.exports = async ({ logger, configVars }, stepResults) => { ... }`.
- **Cross-flow call**: `cross-flow/invokeFlow` with `inputs.flowName` (literal flow name) and `inputs.data`.
- **Stop Execution**: `stop-execution/stopExecution` with `inputs.statusCode`, `inputs.contentType`,
  `inputs.headers` and `inputs.jsonBody` (UI label "Response Body"). This is how synchronous flows shape their HTTP response.
- Private (custom) components have `isPublic: false`.

### Inputs
Every input is `{ type, value }`:

| type | value | Notes |
|---|---|---|
| `value` | literal string | Booleans and numbers are strings too (`'false'`, `'0'`) |
| `reference` | `<stepId>.results[.path]` | `stepId` is derived from the step **name** (rule below) |
| `configVar` | config var key | `''` means not set (an optional input) |
| `complex` | list | Items are `{ name?, type, value }`. `name` can itself be an input (e.g. headers) |
| `template` | string | Seen once, empty. Placeholder syntax UNVERIFIED |

**Step id rule**, observed in the sample and verified against every `reference` input in it: split the name on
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

## Unknown / open questions

- Template input placeholder syntax.
- Whether imports accept a different `definitionVersion`.
- Whether `isAgentFlow`, `defaultInstanceProfile` and `documentation` change import behavior.
- Which fields are server-generated, and whether export → import → export is byte-identical.
- Whether exports from a production org include real connection secrets (assume yes).
