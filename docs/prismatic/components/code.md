<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Code (`code`)

| | |
|---|---|
| Component key | `code` |
| Versions in our exports | v8 (189 steps), v10 (115 steps), v11 (27 steps), v87 (66 steps) |
| Used in | dacodes-stm/generic-router-export.yml, dacodes-stm/netsuite-v1.yaml, dealhub-dev/dev-rillet-export.yml, dealhub-dev/dev-rillet-smoke-test-export.yml, dealhub-dev/generic-router-export.yml, dealhub-dev/netsuite-v-1-export.yml, dealhub-dev/sage-native-export.yml, dealhub-dev/subskribe-generic-router-export.yml, dealhub-dev/xero-export.yml, rillet-webhook-capture/rillet-webhook-capture-export.yml, rillet/rillet-export.yml |
| Docs | https://prismatic.io/docs/components/code · `pdocs show '#501'` |
| Data sources seen | runCodeJsonForm (config var "Account Field Mapping"); runCodeJsonForm (config var "Account Look Ups"); runCodeJsonForm (config var "Address Mapping (Optional)"); runCodeJsonForm (config var "Address Mapping"); runCodeJsonForm (config var "Credit Memo Field Mapping"); runCodeJsonForm (config var "Customer Field Mapping"); runCodeJsonForm (config var "Invoice Billing Address Mapping"); runCodeJsonForm (config var "Invoice Custom Fields Mapping"); runCodeJsonForm (config var "Invoice Field Mapping"); runCodeJsonForm (config var "Invoice Lines Custom Fields Mapping"); runCodeJsonForm (config var "Invoice Lines Custom Mapping"); runCodeJsonForm (config var "Invoice Lines Look Up Fields"); runCodeJsonForm (config var "Invoice Lines Look Ups"); runCodeJsonForm (config var "Invoice Lines Mapping"); runCodeJsonForm (config var "Invoice Look Up Fields"); runCodeJsonForm (config var "Invoice Shipping Address Mapping"); runCodeJsonForm (config var "Multi-Account Mode") |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `runCode` ("Code Block"): used in 397 steps

> Author and run your own code

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `code` | Code | value | `<js code>` |

**Results read by other steps as:** `<step>.results`, `<step>.results.Address Line 1`, `<step>.results.Address Line 2`, `<step>.results.City`, `<step>.results.ContactID`, `<step>.results.Country`, `<step>.results.Customer Name`, `<step>.results.First Name`, `<step>.results.Last Name`, `<step>.results.Primary Email Address`, …

<details><summary>Example from <code>examples/dealhub-dev/dev-rillet-export.yml</code> L685–696</summary>

```yaml
- action:
    component:
      isPublic: true
      key: code
      version: 10
    key: runCode
  description: ''
  inputs:
    code:
      type: value
      value: "module.exports = async ({ logger, configVars }, stepResults) => {\n\tconst isValid = true;\n\n\treturn {\n\t\tdata: {\n\t\t\tisValid,\n\t\t}\n\t};\n};\n"
  name: Validate Entity
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `apiKey` "API Key": inputs API Key
- `apiKeySecret` "API Key Secret": inputs API Key, API Secret
- `authorizationCode` "OAuth 2.0 Authorization Code": inputs Authorize URL, Client ID, Client Secret, Headers, Scopes, Token URL
- `basic` "Basic Username/Password": inputs Password, Username
- `clientCredentials` "OAuth 2.0 Client Credentials": inputs Client ID, Client Secret, Headers, Scopes, Token URL
- `privateKey` "Private Key": inputs Private Key, Username
- `runCodeTrigger` "Code Block Trigger": inputs Code
- `runCodeJsonForm` "Code Block JSON Form": inputs Code, Connection, Context Value
- `runCodeObjectSelection` "Code Block Object Selection": inputs Code, Connection, Context Value
- `runCodePicklist` "Code Block Picklist": inputs Code, Connection, Context Value
- `runCodeString` "Code Block String": inputs Code, Connection, Context Value

<!-- GENERATED:END -->

## Notes

_Hand-maintained (migrated from `low-code/connectors.md` on 2026-10-30). Behavior and gotchas only; YAML keys and versions live in the generated block above._

| Action key | Label | Inputs (labels) | Notes |
|---|---|---|---|
| `runCode` | Code Block | Code. | `module.exports = async (context, stepResults) => ({ data })`. See below. |
| `runCodeTrigger` (trigger) | Code Block Trigger | Code | Custom trigger logic. |
| `runCodeJsonForm` / `runCodePicklist` / `runCodeString` / `runCodeObjectSelection` (data sources) | Code Block JSON Form / Picklist / String / Object Selection | Code; Connection; Context Value. **YAML keys (observed, jsonForm): `code`, `connection`, `contextValue`** | Used as `dataSource` on config vars. `contextValue` was seen as `type: template`. |

Connection types: `apiKey`, `apiKeySecret`, `basic`, `authorizationCode`, `clientCredentials`, `privateKey`.

**Context:** `context` provides:
- `logger`, `debug`, `configVars` (connections are under `.fields`)
- persisted state: `instanceState` (flow), `crossFlowState`, `integrationState`, `executionState`
- `stepId`, `executionId`, `webhookUrls`, `webhookApiKeys`, `invokeUrl`
- `customer`, `user`, `integration`, `instance`, `flow`

**Results:** `stepResults.<stepId>.results` holds earlier steps' output. Return `{ data }`; types are kept. A step can also return:
- `contentType` (with a Buffer, for binary data)
- `statusCode` and `headers` (for synchronous responses)
- `crossFlowState`, etc. (a `null` value deletes the key)

**Limits:**
- `require("pkg@ver/file")` loads packages from the unpkg CDN, falling back to jsDelivr. Pin a version, and use a self-contained file.
- Node built-ins load locally, without the CDN.
- `spectral` is in scope automatically.
- Log lines are truncated at 4096 chars.

Source: https://prismatic.io/docs/components/code.md ; https://prismatic.io/docs/integrations/low-code-integration-designer/code-step.md
