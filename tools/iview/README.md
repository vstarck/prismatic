# iview

Token-efficient viewer for Prismatic integration YAML exports. It lets an agent (or a human)
understand a 4,000+ line export by asking narrow questions, instead of reading the whole file.

```bash
npm install                                   # once, at repo root
node tools/iview/iview.mjs --help
node tools/iview/iview.mjs summary path/to/integration.yaml
```

## Recommended workflow (agents: follow this)

1. `summary <file>`: what the integration is, its flows with step counts and line ranges, and a check result.
2. `tree <file> --flow <N>`: the steps of one flow. Add `--inputs` to see inputs inline.
3. `step <file> <id> [--flow N]`: one step's action, inputs, what it uses, and what uses it.
4. `code <file> <id> [--flow N]`: a code step's JavaScript, unescaped.
5. `get <file> <path>` or `step ... --raw`: the original YAML, only when you need exact text
   (for example right before editing). Line ranges (`L120-180`) let you read just that slice.

Before editing YAML by hand, run `check` before and after the edit.

## Measured on `examples/dacodes-stm/netsuite-v1.yaml` (4,424 lines, 137 steps)

| Operation | ≈ tokens |
|---|---|
| Read the whole file | 37,600 |
| `summary` | 360 |
| `tree --flow 5` (69 steps) | 1,900 |
| `step <id>` | 200 |
| Typical session: summary + one flow tree + one step + one code block | 2,800 |
| Reading the raw slice of that same flow | 15,000 |

## Commands

| Command | Purpose |
|---|---|
| `summary` | Overview (the default when only a file is given) |
| `tree [--flow F] [--inputs] [--all]` | Step tree. Marks: `*` trigger, `?` branch, `@` loop |
| `step <S> [--flow F] [--code] [--raw]` | Step detail, dependencies (`uses`) and reverse dependencies (`used by`) |
| `code <S>` / `code --var <KEY>` | JavaScript of a code step, or of a config var's data source |
| `extract-code --out <DIR>` | Write all code blocks as `.js` files plus `index.json`. Use it for grepping, linting, or reading in an editor. **Read-only copies**: edits there do not go back into the YAML |
| `vars [<KEY>] [--reveal]` | Config var table, or one var's detail and usages. Connection inputs are masked unless `--reveal` |
| `pages` | Config wizard pages and their elements |
| `find <regex> [--limit N]` | Case-insensitive search over step names, inputs, code lines and config vars |
| `get <path> [--full] [--reveal]` | Original YAML at a path (`flows.2.steps.0.inputs` or `flows[2].steps[0]`). Connection inputs are masked unless `--reveal` |
| `check` | Consistency checks. Exits 1 if there are errors (including `possible-secret`) |

Global: `--json` (stable, untruncated, machine-readable), `--width N` (text truncation, default 100),
`--reveal`. Credential-shaped values (private keys, tokens, auth headers) are masked in every command's
output unless `--reveal`, so agents don't copy secrets into their context. Text output also strips
terminal control sequences.
The YAML file can be given anywhere among the arguments.

### Selectors
- **Flow** (`--flow F`): 1-based index, name, camelCase id, or a unique substring.
- **Step** (`S`): its reference id (e.g. `getInvoice`), its name, a unique substring, or an address
  like `7.Exist.2` (step 2 inside branch `Exist` of top-level step 7). Addresses need `--flow`.
  Step ids are only unique within a flow, so pass `--flow` when the tool says a selector is ambiguous.

### Input notation
| Shown as | Meaning |
|---|---|
| `"text"` | literal `value` (Prismatic exports booleans and numbers as strings too) |
| `ref:getInvoice.results.data` | `reference` to a previous step's result |
| `cv:"NetSuite Connection"` | `configVar` |
| `tpl:"..."` | `template` |
| `[a, Name: b]` | `complex` list (items can be named, e.g. headers) |
| `and(exists(ref:x))` | branch condition expression (prefix notation, as stored) |
| `<js N lines>` | code. Read it with `code` |

Empty inputs are hidden. Use `tree --inputs --all` to show them.

### Checks
| Code | Level | Meaning |
|---|---|---|
| `unresolved-reference` | error | A `reference` input points to a step id that doesn't exist in the flow |
| `unknown-config-var` | error | A step input, code, or another config var uses an undeclared config var |
| `page-unknown-config-var` | error | A config page lists an undeclared config var |
| `unknown-flow` | error | A cross-flow `invokeFlow` targets a flow name that doesn't exist |
| `duplicate-step-id` | error | Two steps in one flow produce the same reference id |
| `unknown-step-in-code` | warning | Code reads `stepResults.<id>` and no such step exists (heuristic) |
| `unused-config-var` | warning | Declared, but nothing references it |
| `config-var-not-on-page` | warning | Declared, but not on any config page |
| `no-trigger` | warning | The flow has no `isTrigger` step |

## Known limitations

- Code scanning is regex-based, not a JS parser. Dynamic access such as `stepResults[name]` is not seen.
- The step id rule (`camelCase` in `lib/model.mjs`) was observed from a real export, not taken from
  documentation. `check` re-verifies it on every file: if Prismatic changes the rule, you'll see
  `unresolved-reference` errors everywhere.
- The tool is read-only. Editing is done on the YAML itself. A write path (inject edited code back,
  normalize) belongs to later work in arc 0002.

## Development

- Code: `iview.mjs` (CLI and commands), `lib/model.mjs` (parsing and indexing), `lib/render.mjs`,
  `lib/check.mjs`.
- Tests: `npm test`. The fixture `test/fixtures/sample.yaml` is synthetic; never put real exports in fixtures.
