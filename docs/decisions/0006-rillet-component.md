# 0006. Rillet custom component: target-agnostic, built locally, moved to DealHub's repo

- Status: accepted (location clause superseded by 0007)
- Date: 2026-11-12
- Arc: 0005-rillet-integration

## Context
ADR 0005 plans a Rillet connector after the code-step stage. The PRD asks for things a connector gives most cleanly:
"Connection. Environment, API key, Test connection", mapping dropdowns of Rillet values, and "API version. Pinned
in the connector … never per tenant" (Story 1 and the non-functional story). It says nothing about the
component's name, logo, source location or publishing.

DealHub keeps its own component source in Bitbucket `dealhubio/prismatic` (`dealhub-billing/`, key `dealhub-billy`):
a self-contained folder with its own `package.json`, webpack, Jest and `.env_example` (`docs/apps/dealhub-billy.md`).
On the ERP side, their integrations use Prismatic's public connectors (`netsuite`, `xero`, `sage-intacct`), which
know nothing about DealHub. All DealHub ↔ ERP logic lives in the integrations' code steps and config vars.

Publishing writes into a Prismatic org, keys are org-wide, and every publish adds a version
(`docs/prismatic/low-code/connectors.md`, "Custom components").

## Decision
- **Target-agnostic, as far as practical.** The component is a Rillet API connector with no DealHub or Subskribe
  knowledge, like the public NetSuite and Xero connectors. Test for each action: would a Rillet user integrating
  something else use it unchanged? If it mentions a DealHub field, status or message, it belongs in the
  integration.
  - **In the component:**
    - the connection: environment picklist, API key, and the API version pinned in code;
    - a test-connection check;
    - one client: auth, `X-Rillet-API-Version`, backoff on 429/5xx, pagination, errors typed by Rillet's response;
    - actions named in Rillet's terms, only the ones the flows need, plus a raw request escape hatch;
    - one-sided data sources: Rillet subsidiaries, products, bank accounts, tax rates and field values.
  - **In the integration:**
    - DealHub payloads and mappings;
    - the PRD typed reasons and user-facing messages;
    - idempotency key choice (the component only accepts a key);
    - callbacks and the `{id, tranId}` router contract;
    - error emails;
    - the paired DealHub → Rillet mapping forms.
- **Built locally first, in `components/rillet/` in this repo**, as a self-contained package that can be copied
  as-is into DealHub's repo later:
  - its own `package.json`, lockfile, `tsconfig.json`, webpack, Jest, `.gitignore` and `.env_example`;
  - no npm workspaces;
  - no imports or paths outside the folder: the OpenAPI spec or generated SDK is copied inside.
  - Folder layout follows `dealhub-billing/` (`src/actions/<model>/`, `inputs/`, `endpoints/`, `dataSources/`,
    `errors/`, `util/`, `tests/`, `examplePayloads.ts`). It uses current Spectral (10.x), not their 9.0.4.
- **Key `rillet`, label "Rillet"** (provisional until DealHub confirms; the key is permanent once published).
- Local work (scaffold, code, offline Jest tests, sandbox reads) needs no org. Any publish, and
  `prism components:dev:test` (which publishes a temporary component), waits for explicit approval per org.

## Alternatives considered
- **DealHub-specific component** (actions taking DealHub payloads and returning callback payloads).
  - Fewer flow steps.
  - But DealHub payload changes would force a republish and version bump in every org.
  - It can't be reused or tested without DealHub fixtures.
  - It breaks the ERP-connector / integration split the other integrations follow.
- **Build directly in DealHub's repo.** We have read-only access and no agreed branch or PR process yet, and
  local iteration doesn't need their repo.
- **Stay with code steps only.** Kept for now (ADR 0005, first stage). It can't provide a connection type,
  test connection or reusable data sources.

## Consequences
- Some flow steps stay in the integration (mapping, typed reasons), so a flow uses component actions **and** code
  steps. That's the same shape as NetSuite and Xero.
- "Most agnostic we can, no promises": an exception is allowed when keeping it out costs clearly more. Record it
  in the component README with its reason.
- Open and owned by DealHub:
  - which org(s) it's published to, and who publishes;
  - the base branch and PR process for the move;
  - the logo (Rillet brand asset);
  - the marketplace listing text.
  These are tracked in `integrations/rillet/TARGET.md` §11.
