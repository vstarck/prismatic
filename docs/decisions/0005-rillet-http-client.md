# 0005. Rillet HTTP client: `fetch` in code steps, ReadMe's `@api` SDK in the connector

- Status: accepted
- Date: 2026-11-09
- Arc: 0005-rillet-integration

## Context
Rillet publishes an OpenAPI 3.1 spec (`docs/apps/rillet/openapi.json`), and its docs (hosted on ReadMe) show Node
samples built with ReadMe's `api` package. `npx api install <spec>` generates a typed `@api/<name>` client in
`.api/apis/<name>/`: one method per `operationId` (all 189 Rillet operations have one), a thin wrapper over
`fetch`. It throws `FetchError` on 4xx/5xx, and has no retries, rate-limit handling or pagination
([usage](https://api.readme.dev/docs/usage), [how it works](https://api.readme.dev/docs/how-it-works),
[making requests](https://api.readme.dev/docs/making-requests)).

The integration is built in two stages: low-code code steps first (mocked payloads, one call per step), then a custom
connector (connection, retries, pagination). Code steps can only `require` built-in Node modules or a single
self-contained file pinned from a CDN (`docs/prismatic/low-code/steps-and-data.md`), so a generated local package can't
be loaded there.

## Decision
- **Code steps** (the current, mock-driven stage): plain `fetch`, with the base URL and version from "Validate Rillet
  Settings" and the key from `configVars`. No dependencies.
- **Custom connector** (later): the client is ReadMe's generated `@api/rillet` SDK, generated from
  `docs/apps/rillet/openapi.json` and bundled with the connector. Our retry, rate-limit (429), pagination and error
  mapping (PRD typed reasons) code wraps it in one place.

## Alternatives considered
- `prism components:init --open-api-path` (Prismatic's generator: one action per endpoint). It gives a
  connector skeleton, not a client, and would also need hand fixes for the version header. Not chosen. It can still
  scaffold the connector around the SDK.
- Hand-written `fetch` client in the connector too. No dependencies, but untyped, and every endpoint is written by hand.

## Consequences
- **To verify before relying on the SDK:** `X-Rillet-API-Version` is not declared on any operation, only in the
  spec's `x-readme.headers` extension. Check that the generated SDK sends it (inspect one request). If it doesn't, add
  it in our wrapper on every call. Without it, Rillet answers with its unclear default version.
- The SDK is regenerated when the spec changes, so the spec in `docs/apps/rillet/openapi.json` stays the single input;
  refresh it as in `docs/apps/rillet/README.md`.
- Code-step logic written now (mapping, typed reasons) should move into the connector unchanged; only the `fetch`
  calls are replaced by SDK calls.
