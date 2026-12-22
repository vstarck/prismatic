Config wizard, config variables, data sources and connections in Prismatic low-code integrations: what each holds, who sees it, where secrets live, and how it maps to the YAML export.

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

YAML keys below come only from `docs/prismatic/yaml-format.md` or from the exports
`examples/dacodes-stm/netsuite-v1.yaml` and `integrations/fizzbuzz/integration.yaml` (read with
`tools/iview`). Everything else is a UI label, or is marked `UNVERIFIED`.

## 1. Config wizard and config pages

- A customer configures an **instance** by walking through the config wizard: an ordered list of
  **config pages**. Each page has a name, an optional short description, and **elements**.
- Two delivery modes exist. With **hosted** configuration, Prismatic renders the wizard from your
  pages and variables. **Headless** configuration (Solis) is code-native only and out of scope here.
- The low-code tool is the **Config Wizard Designer**, part of the integration designer.

| Element (UI) | What it is | YAML `elements[].type` |
|---|---|---|
| Config variable | Any config var, connections included | `configVar` (`value` = var key) |
| Text/Image: heading H1–H6, paragraph | Helper text | `htmlElement` (raw HTML), presumably |
| Text/Image: image | Must be a public URL | `htmlElement`, presumably (UNVERIFIED) |
| Text/Image: Raw HTML | Arbitrary HTML | `htmlElement` (observed) |
| Text/Image: **Trigger Details** | Shows the instance's webhook URLs and API keys, for all flows or one flow | UNVERIFIED |

Rules and gotchas:
- **Connection config vars can only be on the first config page.** Later pages may use the
  connection to build data-source-driven variables.
- Observed page keys are `name`, `tagline`, `userLevelConfigured` and `elements`. In the NetSuite export
  the first page has no `tagline` and no `userLevelConfigured`, so both can be omitted.

Source: https://prismatic.io/docs/integrations/config-wizard/config-pages

## 2. Config variables

- A config var is named by its **key**, which is its display name. That key is how steps, code and
  pages reference it.
- **Use only letters, numbers and spaces in keys.** A `.` makes `configVars.MyApp.com Connection`
  ambiguous, and some components then throw `Cannot read properties of undefined (reading 'key')`.
- **Limit: 100 config vars per integration.** If you need more, group fields in a JSON Form var.
- **Renaming a var on import creates a new var and deletes the old one.** Instances lose the value,
  and OAuth connections must be re-authenticated. Add `renameAttributes.requiredConfigVars`
  (`oldName`/`newName`) to the YAML to avoid this.
- Config vars feed step inputs (YAML input `type: configVar`, `value: <key>`) and Branch conditions.

Source: https://prismatic.io/docs/integrations/config-wizard/config-variables ; rename: https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions

### 2.1 Data types (all documented types)

| Docs data type | Holds / UI | YAML `dataType` |
|---|---|---|
| **String** | Free text | `string` (observed) |
| **Date** | `mm/dd/yyyy`, calendar widget | UNVERIFIED |
| **Timestamp** | `mm/dd/yyy, HH:MM [AM/PM]` (sic), date and time widget | UNVERIFIED |
| **Picklist** | Dropdown of predefined options. **Each option is at most 64 characters.** | `picklist` (observed); options in `pickList: [..]` |
| **Code** | JSON, XML or other formatted text, with a **Code Language** setting for syntax highlighting | UNVERIFIED |
| **Boolean** | true/false toggle | UNVERIFIED (code-native uses `boolean`) |
| **Number** | Integer or decimal | UNVERIFIED |
| **Object Selection** | Pick zero or more objects. **Always backed by a data source.** | UNVERIFIED (data source type `objectSelection`) |
| **Object Field Map** | Map a series of fields. **Always backed by a data source.** | UNVERIFIED |
| **JSON Form** | A form built from JSON Schema and UI schema, returning an object of key/value pairs | `jsonForm` (observed) |
| **Connection** | A set of fields used to reach an external API (see §5) | `connection` (observed) |
| **Schedule** | Per-instance schedule for a schedule trigger. It includes a **Never** option, which turns scheduled runs off. | UNVERIFIED (code-native uses `schedule`) |

Schedule is not in the config-variables page's list, but the schedule-trigger page documents it.
A plain String var (for example, one filled by a Code Block String data source) can also hold a
cron expression, which is useful for staggering schedules per customer.

- **Actions receive every value as a string,** whatever the type. Booleans, numbers and JSON must be
  cast by the receiving component. YAML defaults are strings as well (`defaultValue: '100'`).
- There is an exception. A **list** var referenced by a step input reaches the action as a **JavaScript array**
  (see §2.2), and code steps read JSON Form values as parsed objects or arrays (see §3).

Sources: https://prismatic.io/docs/integrations/config-wizard/config-variables ; schedule: https://prismatic.io/docs/integrations/triggers/schedule

### 2.2 Collection types (single, list, key/value list)

The UI label is **Config Var Type**. It applies only to **string, date, timestamp, picklist, code
and boolean**.

| UI | Value seen by step | YAML `collectionType` |
|---|---|---|
| (single) | scalar string | key absent |
| **LIST** | array of strings, e.g. `["First Option","Third Option"]` | `valuelist` (observed) |
| **KEY/VALUE LIST** | `[{key, value}, …]` | `keyvaluelist` per code-native docs; not seen in a YAML export (UNVERIFIED) |

In the YAML, a `valuelist` default is a **JSON-encoded array inside a string**:
`defaultValue: '[]'`, `'["ops@example.com","billing@example.com"]'`. This was observed.

Source: https://prismatic.io/docs/integrations/config-wizard/config-variables

### 2.3 Defaults, visibility and permissions

**Permission and Visibility** dropdown (one value per var):

| UI value | Customer sees it in wizard | App can set it via embedded SDK | Notes | YAML (observed or inferred) |
|---|---|---|---|---|
| **Customer** (default) | yes, can edit | yes | | `orgOnly: false`, `meta.visibleToCustomerDeployer: true` |
| **Embedded** | no | **yes** | Use it for values your app sets for the user, such as an API key or a generated schedule | UNVERIFIED (probably `orgOnly: false` + `visibleToCustomerDeployer: false`) |
| **Organization** | no | **no** | **Needs a default**, or else an org member must set it per instance | `orgOnly: true`, `meta.visibleToCustomerDeployer: false` (observed together) |

- The **Visible to Organization** toggle hides a var from *org* members who open a customer's
  wizard, which avoids shoulder-surfing secrets. The value stays readable programmatically.
  Code-native calls it `visibleToOrgDeployer` (default `true`), and it maps to `meta.visibleToOrgDeployer`.
  The mapping is inferred from the matching name.
- Several observed vars have **no `meta` at all**: fizzbuzz `FizzBuzz Limit`, `Account Validation Field`
  and `Client Error Emails Recipients`. Presumably this means the defaults apply (customer, visible).
- **Defaults** are set per var (`defaultValue`). An Organization var is effectively a hidden constant
  that org members can override per instance.
- **Conditional visibility and validation:** none is documented for ordinary config vars. Conditional
  fields (`rule` with `SHOW`/`HIDE` effects) and validation (`required`, `pattern`, `format`,
  `minimum`, …) exist **only inside JSON Form vars** (§4.3).

Source: https://prismatic.io/docs/integrations/config-wizard/config-variables

### 2.4 User level configuration (ULC)

- **Opt-in. Support must enable it for the org.** With ULC, one instance per customer carries
  per-user config.
- There are two designers. The **Configuration Wizard** is completed by the customer *admin* who deploys the
  instance and sets customer-wide values. The **User Level Configuration Wizard** is completed by
  each customer user, for their own credentials and settings.
- **User connections may only go on ULC pages.** Ordinary pages accept every other connection type.
  This is enforced as a type error in code-native and is presumably enforced in low-code too.
- In YAML, a page belongs to the ULC wizard when `userLevelConfigured: true`. This is inferred from the
  key name. Only `false` has been observed.
- Endpoints: with **Instance and Flow Specific**, each user and flow gets its own URL. **Instance Specific** and
  **Shared** endpoints also route by External Customer User ID. That ID must belong to a customer user,
  not an org member.
- At runtime, most triggers expose the active user as `<trigger>.results.user`, with `id`, `email`
  (possibly a UUID), `name` and `externalId`.
- To test ULC, fill in both wizards in the designer's **Test Runner** drawer.

Source: https://prismatic.io/docs/integrations/config-wizard/user-level-configuration

## 3. Referencing config vars

| Where | How |
|---|---|
| Step input (YAML) | `{ type: configVar, value: <var key> }`. `value: ''` means not set (yaml-format.md). Connection inputs on steps use this too (`connection: {type: configVar, value: NetSuite Connection}`, observed). |
| Code step | `module.exports = async ({ logger, configVars }, stepResults) => …`, then `configVars["Var Name"]` |
| Code data source | `module.exports = async (context, { connection, contextValue }) => …`. The connection arrives as its own input, which references a connection var. |

In code, a connection value is an object:
- `configVars["X Connection"].fields.<inputKey>` holds the connection's field values. The export's data
  source uses `connection.fields.userName` and similar.
- `.token?.access_token` holds the OAuth 2.0 access token, which Prismatic keeps refreshed.
- JSON Form vars arrive in code as parsed values. The docs example calls
  `configVars["Salesforce Account Field Mapping"].reduce(...)` on a field-mapper array.

Sources: llms-full #229 Code Component Data Sources ; https://prismatic.io/docs/integrations/data-sources/field-mapping/salesforce-field-mapper ; llms-full #257 Code-Native Config Wizard (connection object shape)

## 4. Data sources

- A data source fills a config var dynamically from a third-party API, for example a Slack channel
  dropdown, Salesforce fields or Drive folders.
- **Prerequisite:** a connection var on **page 1**. The data-source-driven var goes on a later page.
  Adding a step for a connector auto-creates its connection var.
- In the designer, set **Data Source** on the var: choose a component and one of its data sources. Many built-in
  connectors ship data sources.

Source: https://prismatic.io/docs/integrations/data-sources

### 4.1 Code component data sources (low-code)

The Code connector (`code`) offers four data sources. Each takes the inputs **Code**, **Connection** and
**Context Value**.

| Key | Type produced | `result` shape returned by the code |
|---|---|---|
| `runCodePicklist` | `picklist` | `[{ label, key }, …]`. `label` is shown and `key` is stored. |
| `runCodeObjectSelection` | `objectSelection` | `[{ object: {key, label}, fields: [{key, label}, …] }, …]` |
| `runCodeJsonForm` | `jsonForm` | `{ schema, uiSchema, data? }` |
| `runCodeString` | `string` | a string, e.g. a cron expression |

- The code must return `{ result: … }`. The return shapes come from the custom-data-source docs.
  The Code connector page lists only keys and types.
- The low-code docs say nothing about Context Value. **Observed:** a config var reference there reaches the code as
  `contextValue`, as its value: a boolean var compared with `"false"` (DealHub's NetSuite export), and a string var (an
  API key) used as is (Rillet integration v21, DEV instance, 2026-12-03). One slot per data source.
- **A data source's inputs may only reference config vars on an earlier page.** `validate-yaml` refuses the same page:
  "Required Config Var 'X' has an input 'contextValue' that refers to another Required Config Var on the same or later
  Configuration page" (2026-12-08). So a computed var feeding another data source needs a page of its own between them.
- **What a data source's code sees (spike, DEV designer test configuration, 2026-12-11):** `context` has `configVars, configuration, customer, debug, instance, invokeFlow, logger, user, userConfiguration`. `context.configVars` holds **every** config var of the instance, including a scoped connection on no page ("Dealhub Billy Connection", with `fields.baseUrl`, `secretKey`, `tenantId`) and vars on earlier pages; the page-order rule above applies to inputs only. The `connection` input pointing at the same var carried the same fields. Spectral types it the same for custom components (`DataSourceContext` = `ActionContext` picked to `logger, customer, instance, user, configVars`).
- **But a custom component's data source did not get the scoped Billy connection from `context.configVars`** when no input pointed at it (rillet v27, DEV designer, 2026-12-11: the page fell back to "not set up"). Wiring a `type: "connection"` input to that config var fixed it (rillet v28: the DealHub dropdown appeared). Likely Prismatic only loads a scoped connection a page references; the spike's code data source had its `connection` input on it. Rule: reference every connection a data source needs through an input. A second connection input (besides the component's own) is accepted by import, validate-yaml and the wizard (same run).
- Saved rows win over the data source's `data`: a page with a saved value reopens with it, not with the pre-filled rows (rillet v28, same run).
- A JSON Forms `{ type: "Label", text }` element in the uiSchema shows text on the page; a schema `description` at the root did not show (same spike).
- Use a code data source when the source is one-off, simple, or not covered by a connector. Put it in a
  custom component when it is reused, complex or needs unit tests.
- Large data sources can freeze the UI. The code-native Slack example caps itself at 10,000 channels
  for that reason.

Observed YAML for a `jsonForm` var:
`dataSource: { component: { isPublic: true, key: code, version: 87 }, key: runCodeJsonForm }`
plus `inputs.code` (JS), `inputs.connection` (`type: configVar`) and `inputs.contextValue`.
Each input carries `meta` with `orgOnly: true` and both `visibleTo*: false`. The `connection`
input may point to a **scoped** connection var that sits on no page (`Dealhub Billing Connection Stage`).

Sources: https://prismatic.io/docs/components/code ; llms-full #229 Code Component Data Sources ; https://prismatic.io/docs/custom-connectors/data-sources

### 4.2 JSON Forms

- **Schema** is a JSON Schema that defines the data model. **UI schema** defines the layout and controls
  (`VerticalLayout`, `HorizontalLayout`, `Group`, `Categorization`/`Category` tabs, `Control` with `scope`).
- **Static** forms use the **JSONForms component** with a fixed `schema`/`uiSchema`. **Dynamic** forms
  use a data source (a code data source or a custom component). A data source may return `data` to prefill the form.
- The value stored is the form data, i.e. an object or array.
  `enum` gives a dropdown that returns the string. `oneOf: [{title, const}]` shows `title` and returns `const`.
  `const` values must be strings.
- Field types: string, number or integer (min/max), boolean, date, time and date-time (`format`), dropdowns, arrays.
  Arrays support sort buttons and an `Accordion` layout (`elementLabelProp`). Field mappers are arrays of
  `{source, destination}` objects.
- **Conditional fields:** `rule: { effect: SHOW|HIDE…, condition: { scope, schema } }`.
- **Validation:** `required`, `format` (email, uri, ipv4, date, time, date-time), `minimum`/`maximum`,
  `minLength`/`maxLength`, `pattern`, `formatMinimum`/`formatMaximum`. Custom validation works by
  passing the form data into a later data source. See the JSON Form Validation docs.
- **Autocomplete** on `oneOf` dropdowns: set `options.autocomplete: true`.
- **Observed (config wizard, 2026-12-09, rillet Subsidiary Mapping v23 vs v24):** the config var's name and a logs
  button head the form; Prismatic draws them outside the JSON form, so no schema, UI schema or designer setting removes
  them (maintainer tried in the designer). The logs button shows on the deployed instance's config page too.
  `label: false` on a root array Control (`scope: "#"`) changed nothing visible: the add button reads "Add to" with
  or without it. Column widths follow content: a long `oneOf` title widens its column and squeezes typed text
  columns; no documented option widens a column (`trim` only narrows). An `Accordion` with a `detail` layout (fields two
  per line) gives every field room; its panel header (`elementLabelProp`) shows a `oneOf` column's **title**, not the
  stored value (playground and wizard, rillet v25). Scopes with spaces (`#/properties/DealHub Entity`) work.
- **Observed (playground, 2026-12-22, add button text):** the array add button reads "Add to <label>", where the label
  is the root array Control's `label` (variant B: `label: "Subsidiaries"` → "Add to Subsidiaries", and "Subsidiaries"
  heads the rows on the left, the button on the right). Without a label it reads "Add to". The text isn't one of
  Prismatic's marketplace phrases (`prismatic-io/translations`, checked 2026-12-16 commit `0c42947`), so neither we nor
  the embedding app can change the "Add to" part. Other variants (schema `title`, `{ text, show: false }`, `i18n`) not
  reported (maintainer: "B is ok").
- **Observed (playground, 2026-12-14, custom fields variants):** on a root array Control, `options.disableAdd` and
  `disableRemove` are ignored: the "Add to …" button and per-row delete icons still show. `readOnly: true` on an item
  property is accepted. A `oneOf` dropdown offers **None** to clear it. A fixed set of rows without add/remove: an
  object schema with one property per row, laid out as `HorizontalLayout [Label, Control label: false]`; the Label sits
  a little higher than the dropdown (no documented option aligns them).
- **Observed (playground, 2026-12-18, standard fields):** a root array of `{ two oneOf columns }` renders as a table
  with full-width dropdowns, a **None** option in each, and a delete icon per row; a 24-option list with titles up to
  30 characters reads fine. The `Accordion` variant heads each panel with the `oneOf` **title** of `elementLabelProp`
  (an empty row: just its number); a new row opens expanded, the others stay collapsed. A string Control with
  `options: { multi: true }` inside the Accordion's `detail` renders as a multi-line text box.
- **Observed (designer, 2026-12-14, rillet v29–v31):** changing a jsonForm's schema **type** (array → object) leaves the
  stored value (an array) invalid against the new schema, and the wizard's **Finish** stays disabled with no message
  (the error is on the root, and no Control renders `#`); changing rows doesn't help. Clearing the value by API
  (`updateInstanceConfigVariables`, value `""`) fixed it. The form meanwhile showed neither the stored value nor the
  data source's `data` converted from it, so how Prismatic picks the initial data is still unknown. Changing a form's
  shape therefore needs a new config var key (or a cleared value). The saved object leaves untouched rows out (none
  stored as `""` or `null`).
- **Observed (instance wizard, 2026-12-14, rillet v31/v32, Firefox only):** a `VerticalLayout` renders as a MUI Grid
  column container with `flex-flow: column wrap`, and each child is a `grid-xs-true` item, which has `flex-grow: 1`.
  In Firefox the container came out taller than its rows: rows with filled `oneOf` dropdowns measured 151px for 107px
  of content, which left empty gaps between rows. Turning off the select's `white-space: nowrap` in devtools removed
  the gaps. Chrome shows no gap, so we left it alone (maintainer). On v31 a fourth row was also missing from view. That
  fits the column wrapping into a hidden second column, but it wasn't checked (UNVERIFIED).
- **Data Source Reset** controls what happens on reconfigure when the data source inputs change.
  **Never** (default) keeps the customer's previous data. **Prompt** offers a reset to the data source's `data`.
  **Always** overwrites with it. The YAML key is UNVERIFIED.
- For full details, see the JSON Forms reference (schema, UI schema, renderers, rules, options):
  https://prismatic.io/docs/integrations/data-sources/json-forms/reference

Sources: https://prismatic.io/docs/integrations/data-sources/json-forms ; https://prismatic.io/docs/integrations/data-sources/json-forms/using-json-forms

## 5. Connections

A connection is a config var of type Connection. It holds the fields a component needs to reach a
service: username and password, API key, OAuth 2.0 client ID and secret, URLs, scopes, host, version, and so on.
Each component defines one or more connection kinds, each with a **key**. The Code connector, for example, has
`apiKey`, `apiKeySecret`, `authorizationCode`, `basic`, `clientCredentials` and `privateKey`.

Source: https://prismatic.io/docs/integrations/connections ; https://prismatic.io/docs/components/code

### 5.1 Connection types

| Type (UI: "whose credentials?") | Who enters values | Scope | Customer sees in wizard | Defined where |
|---|---|---|---|---|
| **Customer** ("Customer-Specific Credentials" → "My customer will authenticate themselves") | Customer (OAuth Connect button or pasted key) | Per customer. Saved credentials can be reused across integrations and instances. | Yes. They may pick a previously saved connection. | Centrally, on the component's **Connections** tab |
| **Organization (Customer)** ("…→ I will authenticate on my customer's behalf") | Org, per customer (Customers → customer → Connections, or the GraphQL `createCustomerConfigVariable`) | Per customer | **Nothing** | Centrally |
| **Organization (Global)** ("Your Organization's Credentials") | Org, once | All customers share one credential | **Nothing** | Centrally |
| **User** ("User-Specific Credentials", "User" label, `userActivatedConnection` in code) | Each customer user | Per user. Users cannot see each other's connections, in the UI or the API. | In the ULC wizard only | Centrally. Requires ULC. |
| **Integration-scoped** ("classic") | Customer, or prefilled by the org | One integration | Yes | Inside the integration, with field values in the integration definition |

- Prefer the four centrally managed types, even for a single integration.
- Integration-scoped is **required** for the **on-prem agent** and for **setting connection values
  programmatically through the embedded SDK** at deploy time. It is no longer needed for per-user connections.
- In the designer, a step's connection can be switched one step at a time. To switch every step that uses a
  connection, edit the connection in the config wizard designer.
- **Multi-tenant or multi-region:** give a centrally managed connection the **same Stable Key** in every
  tenant. Synced integrations then bind to the right connection automatically.
- **Build-only connections** are Prismatic-owned OAuth apps for development only. They are not usable in production.
- **Connection templates** (integration-scoped only) prefill some inputs, typically the OAuth client ID
  and secret. The integration's builders then see only the remaining inputs, and customers using the
  workflow builder cannot read the template's values.
  **Template values are frozen once any integration version that uses it is published.** To change
  them, create a new template and point the next version at it. A template **keeps the secrets out of the
  exported YAML**, according to the docs. The YAML reference key for a template is UNVERIFIED.

Sources: https://prismatic.io/docs/integrations/connections ; https://prismatic.io/docs/integrations/connections/integration-agnostic-connections/customer-activated ; https://prismatic.io/docs/integrations/connections/integration-agnostic-connections/org-activated-customer ; https://prismatic.io/docs/integrations/connections/integration-agnostic-connections/org-activated-global ; https://prismatic.io/docs/integrations/connections/integration-agnostic-connections/user ; https://prismatic.io/docs/integrations/connections/integration-specific

### 5.2 How each type appears in the YAML (observed)

| Kind | YAML shape |
|---|---|
| Integration-scoped | `dataType: connection`, `connection: { component: {isPublic, key, version}, key: <connection key> }`, `inputs: { <field>: { type: value, value, meta } }`, `onPremiseConnectionConfig: disallowed`, `orgOnly`, `meta` |
| Centrally managed (customer, org or user) | `dataType: connection`, `key`, `meta` (both `visibleTo*: false` in the sample), `useScopedConfigVar: <uuid>`. There is no `connection`, `inputs` or `orgOnly`, and the var is **on no config page**. |

**List every connection input.** A connection input missing from `inputs` doesn't show in the instance's config wizard or in
the designer's Test Runner Credentials. Observed 2026-11-26 on the Rillet integration: rillet v11 added `webhookToken`,
the YAML listed only `apiKey` and `environment`, and the field was missing from both. Inferred from that, not documented
by Prismatic (UNVERIFIED). An empty `value: ""` keeps the secret out of the YAML.

The two scoped vars in the sample (`SendGrid Connection`, `Dealhub Billing Connection Stage`)
are not shown to customers. They are therefore Organization (Customer) or Organization (Global)
connections, but the YAML does not say which. That `useScopedConfigVar` holds the connection's
Stable Key is a guess (UNVERIFIED).

Source: `examples/dacodes-stm/netsuite-v1.yaml` L3538-3617, L4403-4423

### 5.3 Where secrets live

- **Integration-scoped:** field values, client secrets and private keys included, are stored **in the
  integration definition and exported in YAML** (`inputs.*.value`). Treat every export as secret-bearing.
- **Connection template:** secrets stay in the template, and the YAML only references it.
- **Customer, Org (Customer), Org (Global) and User:** values live on the central connection or on the
  customer or user record, not in the integration. The YAML holds only `useScopedConfigVar`.
- **Customer-entered values and OAuth tokens** are stored on the instance config var, or on the
  user-level config var for ULC. Disconnecting deletes the access and refresh tokens from Prismatic's DB.
- **Write Only** (gear icon on a connection input) means the value can be written but never read back.
  Reconfiguring shows a masked placeholder and the API does not return the value.
  **This setting cannot be turned off once the integration is saved.** The YAML key is UNVERIFIED.
  Each connection input in the YAML has its own `meta` (`orgOnly`, `visibleToCustomerDeployer`, `visibleToOrgDeployer`).
- **Test credentials:** each connection has a **Test Runner Connection** credential set that the designer uses.
  Changing it takes effect immediately for designer test runs.

Sources: https://prismatic.io/docs/integrations/config-wizard/config-variables ; https://prismatic.io/docs/integrations/connections/managing ; https://prismatic.io/docs/integrations/connections/integration-specific

### 5.4 OAuth 2.0

| Grant | Prismatic behaviour |
|---|---|
| **Authorization Code** (most common) | The customer clicks **Connect**, goes through the provider's consent screen, and returns to Prismatic's callback. Prismatic exchanges the code for tokens and **periodically refreshes** the access token. |
| **Client Credentials** (M2M) | The customer enters their own Client ID and Secret and clicks Connect. Prismatic exchanges them at the Token URL. There is no consent screen and usually no third-party app review. Refresh behaviour is not documented (UNVERIFIED). |
| **Password** (deprecated) | **Prismatic does NOT exchange it.** The component must swap the username and password for a token on every run. |

Authorization Code details:
- Prismatic builds the authorize URL from `client_id`, `redirect_uri`, `scope` and `state`.
  **`state` is the Prismatic config var ID**, which the callback uses to find the var to update.
- Callback URLs: US `https://oauth2.prismatic.io/callback`; US GovCloud `oauth2.us-gov-west-1`;
  EU `oauth2.eu-west-1` / `oauth2.eu-west-2`; Canada `oauth2.ca-central-1`; Sydney `oauth2.ap-southeast-2`;
  Cape Town `oauth2.af-south-1` (each `https://<host>.prismatic.io/callback`). A custom domain uses
  `https://oauth2.<domain>/callback`.
- **Token exchange tries 6 "flavors" in order** and stops at the first that succeeds:
  1. Basic auth header (URL-encoded, then base64), form body
  2. Basic auth header (URL-encoded, then base64), JSON body
  3. Credentials in the body, form-encoded
  4. Credentials in the body, JSON
  5. Basic auth header (base64 without URL-encoding), form body
  6. Basic auth header (base64 without URL-encoding), JSON body
- **Refresh fails later when `offline_access` is missing,** on providers that require it for refresh tokens.
- **Disconnect** stops the refresh, deletes the access and refresh tokens (steps can no longer use them),
  and calls the revocation endpoint if the connection defines one (Quickbooks, for example).
- Status icons on the var: green means used successfully, yellow means configured but unused, red means a
  connection error was thrown. Connection logs are available from the var.
- **Custom OAuth Redirects** (toggle on the connection) take a success URI and a failure URI. Prismatic appends
  instance, integration and config var IDs and names as query parameters.
- Plan for third-party **app review**, which can take weeks.
- Typical OAuth connections hold mostly *global* values (auth URL, client ID, scopes), while API-key
  connections hold mostly *per-customer* values.

Sources: https://prismatic.io/docs/integrations/connections/oauth2 ; https://prismatic.io/docs/integrations/connections/oauth2/authorization-code-grant-type ; https://prismatic.io/docs/integrations/connections/oauth2/client-credentials-grant-type ; https://prismatic.io/docs/integrations/connections/oauth2/password-grant-type ; https://prismatic.io/docs/integrations/connections/oauth2/custom-redirects ; llms-full #221 Troubleshooting OAuth 2.0 Connections

## Discrepancies and open questions

1. **`dataSource` shape.** yaml-format.md abbreviates it as `dataSource: { component: code/runCodeJsonForm }`.
   The export actually has `dataSource: { component: { isPublic, key: code, version }, key: runCodeJsonForm }`.
   The action key sits beside `component`, as it does in step `action` blocks.
2. **`tagline`** is a config page key: `''` in both exports, and the docs mention a page "short description".
   yaml-format.md does not list it. The NetSuite export's first page omits `tagline` and `userLevelConfigured`.
3. **`orgOnly` and `meta.visibleTo*`.** In the sample, `orgOnly: true` always comes with
   `visibleToCustomerDeployer: false`. How **Embedded** visibility is encoded is unknown. Whether
   `orgOnly` and `visibleToCustomerDeployer` can be set independently, and what import does if
   they conflict, is also unknown.
4. **`useScopedConfigVar`** (not explained in yaml-format.md) seems to reference a centrally managed connection.
   Is its value the connection's Stable Key or an internal ID? Does import into another tenant resolve it?
   The docs' advice to keep Stable Keys identical across tenants suggests it does, but this is UNVERIFIED.
   Scoped vars have no `orgOnly` and no config page.
5. **`userLevelConfigured: true`** presumably marks a ULC page. Only `false` has been observed.
6. **`collectionType: keyvaluelist`** is documented for code-native only. The YAML value is UNVERIFIED.
   `valuelist` defaults are JSON strings, so the docs' "list" type is still a string in the YAML.
7. **Unobserved `dataType` values:** date, timestamp, code, boolean, number, object selection,
   object field map, schedule. Code-native uses `boolean`, `schedule` and `string`, and the data source types are
   `objectSelection`, `picklist`, `jsonForm` and `string`. YAML spellings are UNVERIFIED for any type not seen in an export.
8. **"All values are strings" is contradicted within the docs.** List vars reach actions as arrays, and JSON
   Form vars reach code steps as objects or arrays.
9. **YAML keys still unknown** for: Write Only, Data Source Reset, Code Language, connection template
   reference, Trigger Details and image elements, on-prem settings other than
   `onPremiseConnectionConfig: disallowed`, and custom OAuth redirects.
10. **Data source input `meta`** (`orgOnly: true`, both `visibleTo*: false` on `code`, `connection` and
    `contextValue`) is not documented. It presumably hides the data source plumbing from everyone.
11. **Client Credentials token refresh** is not described anywhere in the docs. For Authorization Code, the
    refresh schedule is visible only through API fields (`refreshAt`, `lastSuccessfulRefreshAt`).
12. **ULC page restriction in low-code.** The "user connections only on ULC pages" rule is stated for code-native.
    Low-code enforcement is UNVERIFIED.
