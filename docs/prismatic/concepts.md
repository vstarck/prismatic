# Prismatic concepts

Glossary of the Prismatic domain model, as used in this repo. Keep entries short and link to
the official docs for details. Prismatic has renamed some things over time (e.g. "components" are
now often called "connectors" in docs); both names are listed where relevant.

## Building blocks

- **Integration**: the thing we build and version. It holds one or more *flows* and a
  *config wizard*. Integrations are published as numbered versions, and customers get deployed
  instances of one version.
- **Flow**: one *trigger* plus the logic that runs when it fires. One integration can have many flows.
  - Low-code: an ordered list of *steps* edited in the designer.
  - Code-native: a TypeScript function (`onExecution`) written with the Spectral SDK.
- **Trigger**: what starts a flow, e.g. a webhook, a schedule, or an app event.
- **Step** (low-code): one unit in a flow. Usually it invokes a component *action*. There are also
  control-flow steps (branch, loop) and a *code step* (inline JS).
- **Component / Connector**: a package of *actions*, *triggers*, *connections* and *data sources*,
  for example for one third-party API. Prismatic provides public ones, and custom ones are built with Spectral.
- **Action**: a single operation exposed by a component, such as "List records" or "HTTP GET".
- **Connection**: credentials and auth config for a component (API key, OAuth 2.0, …). It is
  configured per instance.
- **Data source**: a component function that fills config wizard fields, such as a dropdown of
  the customer's channels.

## Configuration

- **Config variable**: a per-instance setting declared by the integration
  (`requiredConfigVars` in YAML). It has a key, a data type, and an optional default.
- **Config page / Config wizard**: the UI shown when an instance is deployed. It is made of config pages,
  and each page holds config variable elements. A page can be org-only or customer-facing
  (`userLevelConfigured` in YAML; UNVERIFIED semantics).

## Runtime

- **Customer**: a tenant in your Prismatic org.
- **Instance**: one integration version deployed to one customer, together with its config values.
- **Execution**: one run of a flow on an instance. It records logs and, for low-code, the result of each step.
- **Embedded marketplace**: the UI, embedded in your own product, where customers find and enable
  integrations themselves.

## Low-code vs code-native

| | Low-code | Code-native |
|---|---|---|
| Authoring | Visual designer | TypeScript + Spectral |
| Flow shape | Ordered steps | Single function per flow |
| Version control | Through YAML export/import | Native (source code) |
| Local testing | Not supported by Prismatic | `invokeFlow` from `@prismatic-io/spectral/dist/testing` |
| Per-step results | Captured by the platform | Opaque (one step), so you rely on your own logging |

Conversion is **one-way**, from low-code to code-native, using `prism integrations:convert`.
Source: <https://prismatic.io/docs/integrations/low-code-vs-code-native/>,
<https://prismatic.io/docs/integrations/code-native/get-started/convert-low-code-code-native.md>
