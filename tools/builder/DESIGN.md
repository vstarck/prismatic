# builder: design

- Status: draft (2026-11-13), not built
- Owner: the maintainer. Arc: to be created on approval

## Intent

One channel from a custom component's source to a Prismatic org. Every check that matters (technical, security,
data visibility) runs inside it, so a publish needs no extra knowledge or manual steps. It also speeds up
iteration: the same checks run without a deploy.

It is **our** tool. It lives in this repo, not in the component's repo, and whoever else works on a component's code doesn't need it.

**A framework, consumer-agnostic** (maintainer, 2026-11-13): the builder knows nothing about any component, client or
integration. No component, company or org names in its code, tests, fixtures or defaults. Everything specific (source
path, orgs, surface, probes, hooks) lives in `components/<key>/`, next to the component it describes.

## Goals
- `publish` is the only way we put a component version into an org, and it runs every check first.
- **Deploy with intention:** only what we chose to ship goes out (the surface list). Half-finished actions never
  reach an org.
- Each publish is traceable: what went live (surface snapshot), from which commit, in which org.
- Breaking changes to a published surface are caught before publishing.
- Every piece of data the component touches stays in the places it is allowed to reach (see *Data visibility*).
- Works for any component that follows the current Prismatic template.

## Non-goals (for now)
- Components built on the legacy toolchain (webpack, Jest). The builder targets components from the current
  Prismatic template (tsdown, Vitest, Biome), which is what we build (my call).
- Code-native integrations and low-code integration YAML. The stages are generic so they can be added later.
- CI, and use by anyone outside our team.
- Bundle size. The surface is what matters (a template component's `index.js` is ~2.7 MB of dependencies; an
  action adds KBs).

## Anti-goals (failure even if it works)
- Publishing without an explicit, per-org confirmation.
- Printing a secret or a personal value in its own output.
- Writing into the component's repo (source or `dist/`). The builder only reads there.
- Checks so noisy that people bypass them. Every rule has a documented, per-line or per-key allow mechanism.

## Constraints
- Our tool conventions apply (`tools/README.md`): non-interactive, `--help`, `--json`, exit codes `0`/`1`/`2`,
  deterministic output, never print secrets. **One documented exception:** `publish` writes to Prismatic
  (convention 5). It needs `--confirm <org>`.
- Agent rules (AGENTS.md): explicit human approval per org for any write. `--confirm` is that approval in tool form.
- Component code may live in another repo (path set in `builder.json`) and pins its own Node version, which can
  differ from ours (26). The builder runs the component's scripts with the component's `.nvmrc`.
- `prism` isn't installed globally: it's an exact-pinned devDependency of this repo (was `npx @prismatic-io/prism@10.6.0` until 2026-11-16; see README). How publish works (read in the CLI source):
  `docs/prismatic/low-code/connectors.md` → "What publish uploads". The upload is all of `dist/` plus metadata read
  from `dist/index.js`.
- Prismatic: an org keeps every version, integrations stay pinned until someone changes them, and a component key is
  permanent.

## Approaches considered
| | Approach | Verdict |
|---|---|---|
| A | No builder. Registering an action in `src/actions/index.ts` is shipping it | Rejected: no record of intent, no diff of what changes |
| B | Surface list + snapshot of what's live + a diff command | **Chosen**, then generalised into this builder |
| C | Named build profiles (`mvp`, `full`, `dev`) | Deferred: "full"/"dev" builds are the half-finished surface we don't want in an org; `prism components:dev:test` already publishes a throwaway `-testing` component |

Location: **our repo** (`tools/builder`), run against any component folder. Rejected: shared tooling in the
component's repo ("providing them the tool that does my job is not the best idea").

## Design

### Files
```
tools/builder/                 the tool (entry, test/, fixtures/, README)
components/<key>/              per component, in OUR repo
  builder.json                 source path, surface list, orgs, hooks
  probes/<action>.json         data-visibility probe fixtures (see below)
  published/<org>.json         snapshot of what is live in that org (written by publish)
.tmp/builder/<key>/            staging: package.json + dist/ that prism publishes (git-ignored)
```
The component's repo carries no builder file: its `src/index.ts` keeps registering every action, as plain Spectral.

### Commands
| Command | Does | Writes |
|---|---|---|
| `check <key>` | All stages up to *verify*. No Prismatic call | `.tmp/` only |
| `surface <key> [--org <name>]` | What would ship; diff against `published/<org>.json`; breaking changes flagged | nothing |
| `status <key>` | Live version per org: number, date, commit, signature (read-only `prism` query) | nothing |
| `publish <key> --org <name> --confirm <name>` | `check`, then publish the staged package, then write `published/<org>.json` | **the org**, our `components/<key>/published/` |

Flags: `--json` everywhere. `publish` only: `--allow-breaking`.

### Pipeline (fixed order; any failure stops it)
1. **Source**: the component's own `lint`, `typecheck`, `test` scripts, with its Node version.
2. **Build**: a generated entry imports the component's definition and keeps only the surface list; tsdown bundles it
   into `.tmp/builder/<key>/dist/` with the component's tsdown config; the assets are copied there.
3. **Transform**: hooks that change the definition (not source text): the surface filter (built in), plus optional
   per-component scripts named in `builder.json`. **No stamps in the bundle** (my call): the version number is
   assigned per org at publish time, and a commit hash in the definition would change the zip signature on every
   commit (breaking `--skip-on-signature-match` and determinism). Commit and comment go only in the publish flags.
4. **Verify**: everything under *Checks* runs against the **staged** package, i.e. exactly what would upload.
5. **Publish** (`publish` only): refuses on a failed check, an unconfirmed org, uncommitted changes in the
   component folder (its repo), or uncommitted changes in `components/<key>/` (ours). A component commit that
   isn't pushed is a warning, not a refusal (my call). So a first publish needs a commit in the component's repo,
   which the maintainer makes or asks for. Runs
   `prism components publish` from the staging folder with `--profile`, `--comment`, `--commit-hash`, `--yes`,
   `--skip-on-signature-match`; never `--include-source`.
6. **Record**: writes `published/<org>.json`: version, signature, date, **both commits** (the component repo's,
   which is also `--commitHash`, and ours, which holds the surface list and probes), and the surface with input
   keys, types and required flags.

### Checks
**Technical**
- The source scripts pass (stage 1).
- The staged definition loads; it has `key`, `label`, `description`, a PNG icon; every surface-list key exists in the
  full definition; nothing outside the list remains.
- Surface diff against the org's snapshot. Breaking: removed action/data source/trigger/connection, removed or
  renamed input key, input newly required, input type changed. Additive changes are fine.

**Security**
- Secret and personal-data scan (`tools/core/secrets.mjs`) over the component source and the staged `dist/`.
- `dist/` holds only `index.js` and the declared icons.

**Data visibility.** Every piece of data has a bounded set of places it may reach.

| Data | Step result | Logs | Error message | Published metadata | Bundle |
|---|---|---|---|---|---|
| Credentials (keys, tokens) | ✗ | ✗ | ✗ | ✗ | ✗ |
| Personal / financial data | ✓ (flows need it) | ✗ | ✗ (field name and reason only) | ✗ | ✗ |
| Ids, statuses | ✓ | ✓ | ✓ | examples only, synthetic | – |

Proven by:
- **Declarations:** connection inputs and action inputs that hold secrets are `type: "password"`.
- **Metadata scan:** labels, comments, `examplePayload` of every shipped action pass the secret and personal-data scanner.
- **Canary probe:** for every shipped action, run it with a connection whose secret
  fields hold a unique credential canary. HTTP is intercepted (nock) and answered from `probes/<action>.json`, whose
  bodies carry a personal-data canary. At least one success case and one error case (an API error that echoes the
  request). Capture the result, every logger call and the final error message. The probe runs the **staged
  bundle's** `perform`, which Spectral already wraps with input cleaning and the component's `hooks.error`
  (`convertComponent.js`), so the error message is the one users would see. It builds the action context itself
  (as Spectral's `invoke()` does), so it needs nothing from the component's dependencies.
  Fails if the credential canary appears anywhere, or the personal-data canary appears in logs or errors.
  **Debug counts like everything else** (maintainer, 2026-11-13): each probe also runs with any `debug` input on,
  and captures `console` output too. Spectral's `createClient({ debug: true })` logs request and response bodies
  (≤10 KB, auth headers redacted), so a component must replace it with a debug mode that logs only method, path,
  status, timing and the API's error type. To see a payload, capture it in a sandbox test, not in an org's logs.
  **Every runnable surface item needs a probe** (my call): actions (`invoke`), data sources (`invokeDataSource`),
  the trigger (`invokeTrigger`), and the connection test if the component defines one. A missing probe fails the
  check. An API error detail passed into a message counts as an echo if it carries the canary: the probe decides.
  A trigger that verifies a signature keyed by a connection secret can only succeed on a payload signed with that
  run's canary: its probe file names a `prepare` module that signs the payload inside the probe child (2026-11-23).
  The builder's job ends at blocking. Fixing a component that fails is component work, in the component's own arc.

### Output
A report per stage: pass/fail, findings with file/line/rule (values never printed), the surface diff. Exit `0`
all green, `1` a check failed, `2` usage or internal error.

## Left to the builder
- `builder.json` and probe fixture schemas.
- How the generated entry filters the definition. UNVERIFIED: the shape of Spectral's `component()` export (filter
  its keyed `actions` object, or rebuild via `component()` from the raw parts). Verify against a real `dist/index.js`.
- Mapping orgs to `prism` profiles and logging in.
- Report layout.
- Which of the checks above `iview` or the viewer can reuse later.
