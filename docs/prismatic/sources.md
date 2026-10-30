# Sources

## For agents (start here)

- **Curated low-code reference:** [`low-code/`](low-code/README.md). Read this first.
- **Full docs dump:** <https://prismatic.io/docs/llms-full.txt> (~15 MB). It is downloaded locally to
  `docs/prismatic/llms-full.txt` (git-ignored, `npm run docs:fetch`) and must be read only through
  `node tools/pdocs/pdocs.mjs` (see [tools/pdocs](../../tools/pdocs/README.md)).
- Docs index for LLMs: <https://prismatic.io/docs/llms.txt>
- Every docs page has a Markdown version: append `.md` to the URL.
- **Prism MCP server**: a local MCP server that wraps the Prismatic API and the `prism` CLI for
  AI assistants. It has an `integration` toolset (list, init, convert, flows test, import, generate
  flow/config page) and a `component` toolset. It needs `prism login` first.
  <https://prismatic.io/docs/dev-tools/prism-mcp.md>

  Generic MCP config (works with any MCP-capable agent; where it goes depends on the agent):

  ```json
  {
    "mcpServers": {
      "prism": {
        "type": "stdio",
        "command": "npx",
        "args": ["-y", "@prismatic-io/prism-mcp", "."],
        "env": { "PRISMATIC_URL": "https://app.prismatic.io" }
      }
    }
  }
  ```

  Note: it targets custom connectors and **code-native** integrations. Its docs page says nothing about
  low-code YAML.

## Core docs

- CLI: <https://prismatic.io/docs/cli.md>
- Low-code vs code-native: <https://prismatic.io/docs/integrations/low-code-vs-code-native/>
- Low-code designer steps: <https://prismatic.io/docs/integrations/low-code-integration-designer/steps/>
- Code step: <https://prismatic.io/docs/integrations/low-code-integration-designer/code-step.md>
- Flows: <https://prismatic.io/docs/integrations/flows.md>
- Config pages: <https://prismatic.io/docs/integrations/config-wizard/config-pages/>
- Config variables: <https://prismatic.io/docs/integrations/config-wizard/config-variables.md>
- YAML export/import (multi-region): <https://prismatic.io/docs/configure-prismatic/integrations-multiple-regions>
- Convert low-code to code-native: <https://prismatic.io/docs/integrations/code-native/get-started/convert-low-code-code-native.md>
- Testing code-native: <https://prismatic.io/docs/integrations/code-native/testing/>
- Unit testing custom connectors: <https://prismatic.io/docs/custom-connectors/unit-testing/>
- Instances: <https://prismatic.io/docs/instances.md>
- Executions: <https://prismatic.io/docs/monitor-instances/executions.md>
- Fetching step results (API): <https://prismatic.io/docs/api/common-queries/fetching-step-results.md>

## Packages

- `@prismatic-io/prism`: CLI
- `@prismatic-io/prism-mcp`: MCP server
- `@prismatic-io/spectral`: SDK for custom components and code-native integrations
  (testing utilities live in `@prismatic-io/spectral/dist/testing`)
