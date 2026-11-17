# docs

Durable technical knowledge. If it should still be true next month, it belongs here.
Session notes go in `memory/`, and planned work goes in `arc/`.

## Index

### Prismatic
- [low-code/](prismatic/low-code/README.md): **curated low-code reference** (flows, triggers, steps, config, connections,
  runtime limits, patterns, connectors), condensed from the full docs dump. Start here.
- [components/](prismatic/components/README.md): **component cards**, the per-component YAML reference (generated + notes)
- [concepts.md](prismatic/concepts.md): glossary of the Prismatic domain model
- [yaml-format.md](prismatic/yaml-format.md): what we know about the integration YAML, with confidence levels
- [cli.md](prismatic/cli.md): `prism` CLI commands we use, with caveats
- [sources.md](prismatic/sources.md): links to the official docs, including the agent-friendly versions

### Third-party systems
- [apps/rillet.md](apps/rillet.md): Rillet ERP API (auth, limits, idempotency, endpoints, invoices, payments, webhooks), with sources
- [apps/rillet/](apps/rillet/README.md): Rillet's OpenAPI spec (v4.0). Query it with `jq`, never read it whole
- [apps/dealhub.md](apps/dealhub.md): the DealHub ⇄ ERP contract as implemented in our NetSuite integration

### Templates
- [templates/integration-target.md](templates/integration-target.md): integration target doc (copy to `integrations/<slug>/TARGET.md`)

### Decisions
- [decisions/](decisions/README.md): Architecture Decision Records

## Conventions

- Cite sources. Mark claims nobody has checked yet as `UNVERIFIED`.
- Prefer one topic per file. Link to other pages instead of copying their content.
- Update the index above when you add a page.
