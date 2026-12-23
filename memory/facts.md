# Facts

## People & preferences
- **Every Rillet interaction goes through a `rillet` component action** (or component data source): no direct Rillet API calls from integration code steps or forms (maintainer, 2026-12-07). Known exception to fix: `steps/subsidiary-form.cjs` calls `/subsidiaries` (TODO). _(source: maintainer, 2026-12-07)_
- The maintainer is a senior full-stack developer (15+ years), mostly PHP and ES5-era JavaScript. _(source: maintainer, 2026-10-29)_
- The maintainer wants directness and pushback, sources cited, and mutual respect. _(source: maintainer, 2026-10-29)_
- The repo must stay agent-agnostic. _(source: maintainer, 2026-10-29)_

## Prismatic
- There is no public full schema for the integration YAML. The docs show only top-level keys. _(source: docs research, 2026-10-29)_
- Low-code to code-native conversion is one-way. _(source: Prismatic docs, 2026-10-29)_
- The official Prism MCP server (`@prismatic-io/prism-mcp`) focuses on code-native integrations and connectors, not low-code YAML. _(source: Prismatic docs, 2026-10-29)_

- Step reference ids derive from step names; renaming a step breaks references to it. Rule: see docs/prismatic/yaml-format.md. _(source: netsuite-v1 export, 2026-10-29)_
- Exports include connection input values (placeholders in the sandbox sample). _(source: netsuite-v1 export, 2026-10-29)_

## Tooling
- Secrets: `npm run secrets` (`--staged`, `--history`); a pre-commit hook blocks findings. Tests build fake credentials at runtime so they pass the scan. _(source: session, 2026-10-30)_
- Use `tools/iview` to explore integration YAML. Never read exports whole (netsuite-v1 ≈ 37k tokens). _(source: session, 2026-10-29)_
- `npm test` runs `tools/run-tests.mjs`, which lists the test files itself: Node 20 does not expand globs in `node --test`, and Node 22 rejects directories. _(source: session, 2026-10-30)_

- Flow Viewer: `npm run viewer` (port 5173). Review notes live in `<export>.review.yaml`. _(source: arc 0004, 2026-10-29)_
- Dependency versions in use: Vite 8, React 19, TypeScript 7 (native compiler). Node is pinned to 26.13.0 (LTS) in `.nvmrc` with `engine-strict`; see ADR 0004. _(source: session, 2026-10-30)_
- I can't download Node binaries in my cloud environment (blocked), so Node-version checks run on the maintainer's machine via nvm (`npm run verify`). _(source: session, 2026-10-30)_

- Prismatic docs: read `docs/prismatic/low-code/` first. Use `tools/pdocs` for page lookups. Never read `llms-full.txt` (git-ignored, `npm run docs:fetch`). _(source: session, 2026-10-30)_
- Branch `exists` is false for 0, false, "", NaN, null, undefined. Don't use it on counts or booleans. _(source: Prismatic Branching docs, 2026-10-30)_

- DealHub ⇄ ERP integrations: DealHub posts `{eventType,...}` where `eventType` = **target flow name**. Callbacks carry `erpSyncStatus/erpInternalId/erpExtId/erpSyncMessage/erpLastSyncDate` (NetSuite / DealHub router). The **Subskribe router** sends `{customerExternalId, status, internalId, externalId, message}` instead. See docs/apps/dealhub.md (old platform) and docs/apps/dealhub-billy.md (Subskribe). _(source: netsuite-v1 export, 2026-10-30; subskribe router export, 2026-11-04; DealHub repo, 2026-11-12)_
- DealHub's own repo (Bitbucket `dealhubio/prismatic`: component source + all integration exports) is cloned at `external/prismatic` (git-ignored). Its git config pins the `~/.ssh/dh` key. Work happens on branch `DEV-51920` (the Jira story, created from `DealHub` on 2026-11-12). No commits or pushes there unless the maintainer explicitly asks. _(source: maintainer, 2026-11-12)_
- **Git workflow (maintainer, 2026-11-13):** our repo (`prismatic`) stays simple: feature branches merge into `main` locally, no PRs. DealHub's repo (`external/prismatic`) goes through proper pull requests: the formal path. _(source: maintainer, 2026-11-13)_
- **Commits in DealHub's repo** (no written rules; mimic them, maintainer 2026-11-16): subject `DEV-NNNNN: <Jira title> - <this change>.` (trailing period), no body, no trailers (no `Co-Authored-By`). DEV-51920's Jira title: `Rillet integration (Prismatic) - ERP integration V2`. Author: repo-local identity = the maintainer's **@dealhub.io** address (set in `external/prismatic/.git/config`, from 2026-11-16; `24e6e9b` was made with the dacodes `+dev` alias). The dacodes `+dev` alias is the Prismatic login for DealHub's orgs; `+demo` is for DaCodes' sandbox instance. Untracked placeholder READMEs (`README.md`, `components/README.md`) are the maintainer's, to fill later: don't commit or delete them. _(source: `git log --all` analysis + maintainer, 2026-11-16)_
- DealHub's backend endpoints for Prismatic (`/prismatic/syncPayment`, `/prismatic/getPaymentsByInvoiceInternalId`, …) are owned by DealHub's devs: assume they will make reasonable changes we need; write them down as requirements (arc 0007), don't design around their current gaps. We have a direct line to their backend team: when something is a blocker or behaves oddly, ask them (support or a change) rather than infer it from tests. _(source: maintainer, 2026-11-19; 2026-11-23)_
- **DealHub's way first:** the client asked us to build things their way (their patterns: Xero, NetSuite Subskribe). Secure the implementation as much as possible *within* those patterns (hardening inside steps), rather than introducing different structures; flag where their pattern and a simpler design diverge and let the maintainer decide. _(source: maintainer, 2026-11-19)_
- Reporting to DealHub: only behavior bugs and security issues in their integrations. Don't report their repo hygiene (branches, `master`, stale tests, folder naming); the maintainer considers it a known mess. _(source: maintainer, 2026-11-12)_

- Component cards: `docs/prismatic/components/<key>.md`. Only ✅/⚠️ input keys are safe to write. Regenerate with `npm run cards`. _(source: session, 2026-10-30)_ `npm run verify` **skips** the cards check when the docs dump is missing, so run `npm run docs:fetch` on every machine (23 cards went stale unnoticed, 2026-12-03).

- Template inputs: `{{$<stepId>.results.<path>}}` (verified in an export). Branch operator ids seen: and, or, exists, isNotEmpty, isTrue, greaterThan, equal. _(source: generic-router export, 2026-10-30)_
- Rillet: our notes are `docs/apps/rillet.md`; the OpenAPI spec is `docs/apps/rillet/openapi.json` (~120k tokens, query with `jq`, never read whole). Its guides and spec disagree in places; trust neither blindly. _(source: session, 2026-11-02)_
- Rillet sits behind the **Subskribe Generic Router** (`examples/dealhub-dev/subskribe-generic-router-export.yml`), not the DealHub one. Its poll/retry loop will be ported from the dealhub-dev Generic Router. _(source: maintainer, 2026-11-04)_
- Rillet scope beyond the PRD (DealHub answer): **parent–child accounts: supported**; **multi-entity with one Rillet org: yes** (entity → subsidiary in one instance); **multi-entity across several Rillet orgs: no** (no Xero-style fan-out across instances). Unclear: whether parent–child means Rillet customer families or only liable billing. _(source: DealHub via maintainer, 2026-11-09)_
- DealHub DEV sandbox since its Salesforce integration (2026-12-21): most accounts are Salesforce-managed, read-only in DealHub and without a billing address, so they can't invoice. Newac22 (`JGhFRwpVYCdZIB7N`) and test7 (`XZSZ9fQJlnmqUYew`) are editable in DealHub: use them for end-to-end tests. _(source: maintainer, 2026-12-21)_
- DealHub sandbox can't issue GBP invoices, so the DHUK entity (`ENT-34XEK8K`, `functionalCurrency: USD`) invoices in USD even for GBP accounts; the client said to use USD. Rillet's UK subsidiary converts at its own FX rate. Don't read USD on UK invoices as a mapping bug. _(source: maintainer relaying the client, 2026-12-03)_
- **DealHub platforms:** the old DealHub billing platform is being deprecated; all new integrations (Rillet included) are built on **Subskribe**. So Rillet uses the **"Dealhub Billy Connection"** and the `dealhub-billy` component, like Xero, not "Dealhub Billing" / `dealhub-billing` (NetSuite, Sage). Xero is the reference integration for DealHub-side patterns; NetSuite and Sage only for ERP-side ideas. `dealhub-billy` actions (from its source): `dealhubCallback`, `getAccount`, `createPayment`; the published version in each org is still unknown. _(source: maintainer, 2026-11-10)_
- Rillet HTTP client: `fetch` in code steps; in the component, Spectral's `createClient` (axios + axios-retry), not the ReadMe SDK. _(source: maintainer, 2026-11-09; component scaffold, 2026-11-12)_
- DealHub events enter through the **Generic Router** integration, which fans out to each live instance's "Integration Router" flow. _(source: generic-router export, 2026-10-30)_

## Rillet component (`external/prismatic/components/rillet`, branch `DEV-51920`)
- Scope and status: the ✅/⬜ list in the component's `README.md`. Rationale: ADR 0006 (agnostic) and 0007 (location). _(source: session, 2026-11-12)_
- Node 22 everywhere (`.nvmrc`, `@types/node@22`, tsdown `target: node22`): Prismatic's runner is Node 22. `npm install` crashes on Node 20 / npm 10.8 ("edgesOut"); run `nvm use` in the folder first. _(source: Prismatic docs + session, 2026-11-12)_
- Checks: `npm test` (nock, offline), `npm run test:live` (read-only GETs, needs `.env` from `.env.example`), `npm run typecheck`, `npm run lint`, `npm run build`. Then our scanner: `node tools/secrets/secrets.mjs --repo <path>` before any commit there. _(source: session, 2026-11-12)_
- axios-retry runs the response error interceptor again on every retried request, so the interceptor must pass a `RilletApiError` through untouched (else it double-wraps as UNAVAILABLE). _(source: session, 2026-11-12)_
- DealHub's DEV org is **"DealHub - EU - Dev"**; DealHub's Prismatic orgs are on the **eu-west-2 stack** (`https://app.eu-west-2.prismatic.io`), not prism's default `app.prismatic.io`: there the login succeeds (shared Auth0) but every API call returns 401 "Not authenticated". prism profile for the DEV org: `dealhub-dev` (`login --profile dealhub-dev` with `PRISMATIC_URL` set). The maintainer uses a dedicated DealHub-invited account for it. _(source: maintainer + `prism me`, 2026-11-16)_
- Publishing and `prism components:dev:test` write to a Prismatic org: explicit approval per org. `prism` isn't installed globally: it is this repo's devDependency (exact pin, 11.4.0 since 2026-11-16; `npx prism … --profile dealhub-dev` from the repo root). prism 11 needs Node ≥ 22.19: run it on the repo's Node 26, not the bash default Node 20. _(source: session, 2026-11-12; updated 2026-11-17)_
- Rillet sandbox: read-only GETs are fine; **writes are approved per action**, ask for each new one. Approved so far: Create Customer and Create Invoice (one opt-in live test run per change, `RILLET_LIVE_WRITE=1`, test records stay; a 400 creates nothing); one invoice payment for the arc 0007 spike (done 2026-11-19, not a standing approval for payments). _(source: maintainer, 2026-11-12; updated 2026-11-19)_
- DealHub ids in Rillet: customers use the org-wide type **`dealhub`**; invoices and lines use **`CUSTOMER_CUSTOM`** (Rillet allows only its own integration types, one per object, on revenue-recognition-only invoices: ADR 0009). (No per-entity types; other DealHub ERPs use the ERP's native external id, so there was no name to copy.) Sandbox also has a stray `external_id` type (admin asked to delete). Default slug to be a config var, NetSuite-style. _(source: maintainer, 2026-11-16/17; docs/apps/rillet.md)_
- Component release loop: commit both repos (the builder refuses a dirty component folder, README row included), maintainer pushes `DEV-51920` and runs `builder publish rillet --org dev --confirm dev`, then `status` and commit `published/dev.json`. New actions get no `debug` input (Spectral's debug logs bodies). **A new action ships only if it is in `components/<key>/builder.json` `surface.actions` with a `probes/action.<key>.json`**: otherwise the builder publishes without it and nothing fails (rillet v13 shipped without Create Invoice Payment, 2026-11-26); check `builder surface <key> --org dev` shows `+ action:<key>` before publishing. _(source: session, 2026-11-17; 2026-11-26)_
- Component code follows its `biome.json`: line width **100** (not our 120). Run `npx biome format .` in the component before committing; it should report no fixes. _(source: format fix `ffecbbf`, 2026-11-24)_

- prism 11 (2026-11-23): `executions steps/get/list` don't see designer test-instance executions; use
  `executions step-result get -e <id> -s <step> --yes -p <file>` (flagged mutating only for the local file; it ends with
  an `OUTPUT_SCHEMA_MISMATCH` error but writes the file). _(source: session + CLI source, 2026-11-23)_

- **Each import round, Prismatic moves the designer test configuration reference** (`configuration.instance.version`); follow it in `build-yaml.mjs` and `yaml.test.mjs` by replacing that exact old value, never "the first UUID" (2026-12-21 a script swapped `BILLY_SCOPED_VAR` instead; a test now pins it). Check before every import and publish. _(source: sessions 2026-12-14 to 21)_

## Environment
- Repo lives at `~/code/dacodes/prismatic` on the maintainer's machine. _(source: session, 2026-10-29)_
- Docs style: keep docs dry and simple: short lists and tables, no narrative, no repetition. _(source: maintainer, 2026-11-12)_

## DealHub router and APIs (2026-12-03)
- DEV tenant entities in use: **ENT-1** (`ENT-WNKGYB2`, USD) is the US entity in practice (every US invoice so far, mapped to Rillet US; owns bank account Test1 `BANK-9FYFPGN`); **DHUK** (`ENT-34XEK8K`) → Rillet UK; **DHUS** (`ENT-TE657BZ`) was created by the maintainer but is unused. _(source: maintainer, 2026-12-07)_
- DealHub's router remaps `Order Executed` → flow "Account Sync" for every integration: a temporary hack (DealHub's developer, Slack); a sales-order flow comes later and the remap goes. "Account Sync" is DealHub's name for DealHub → ERP account sync; ours for Rillet → DealHub is "Rillet Account Sync". _(source: Slack + router logs, 2026-12-03)_
- A routed flow whose last-ended step's body has `ignoreCallback` gets **no** callback from the router; a synchronous callee must answer **200** (Invoke Flow is `axios.post`: throws on non-2xx). So a failure body for the router never carries `ignoreCallback`. _(source: v22 run + Spectral source + v23 review, 2026-12-03)_
- DealHub's public API for a tenant: `https://service-eu3-billy.dealhub.io/<path>` with `X-API-Key` (`.env` `DEALHUB_API_TOKEN`, DEV tenant 1526, never expires, demo/dev only); `api.app.subskribe.com` rejects EU tenants' keys. `GET /entities` works. _(source: probes, 2026-12-03)_
- DealHub's reference for account sync: NetSuite's "Account Sync" from DealHub branch `DEV-52862`, now merged into `DealHub` (PR #69; branch deleted), summarised in docs/apps/dealhub-billy.md. Vasyl Bodak publishes the router (no comments, not committed to their repo). _(source: their repo + Prismatic versions, 2026-12-03)_
