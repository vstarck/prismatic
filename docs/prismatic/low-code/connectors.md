# Built-in connectors for low-code flows

Reference for the logic, trigger, helper and application connectors that our low-code integrations use or are likely to use, with each one's action keys, input labels, behaviour and the YAML input keys seen in our exports.

> Condensed from Prismatic docs (llms-full.txt, updated October 2026). Low-code only.

> **Per-component reference lives in the [component cards](../components/README.md)** (since 2026-10-30): one
> card per component we use or plan to use (branch, code, cross-flow, http, log, loop, persist-data, sleep,
> stop-execution, webhook/schedule/management triggers, recursive-flow, netsuite, sendgrid, prismatic,
> dealhub-billing). Each card has **generated** facts (action keys, YAML input keys seen in exports, versions,
> an example step) and **hand-written** behavior notes. Regenerate with `npm run cards`.
>
> This file keeps only helpers without a card, and cross-cutting discrepancies. **Action keys come from the docs,
> input keys do not:** never write an input key that a card doesn't mark ✅/⚠️ (seen in an export).

## Other helpers (no card yet: not used in our exports, no YAML keys known)

| Connector — key | Action key: label (inputs) |
|---|---|
| Collection Tools — `collection-tools` | Lists: `append`, `concatenate`, `count`, `create`, `deduplicate`, `filter`, `first`, `last`, `length`, `flatten`, `chunks`, `remove`, `sort`, `takeFirst`, `takeLast`, `selectItemFromList`, `aggregate`. `map` has a (Transform (map) Function, Filter Function, Context Data, List). Objects: `createObject` (Key & Value Pairs), `addKey`, `addMultipleKeys`, `toObject` / `fromObject` (KV list ↔ object), `fieldValueMapping`. `combineCollections` is deprecated. Also `processInOrder` for in-order processing across executions (Collection ID, Collection Length, Item, Item Index), `validateJsonSchema` and `validateXmlSchema`. Source: https://prismatic.io/docs/components/collection-tools.md |
| Change Data Format — `change-data-format` | `convertTo{Boolean,Int,Number,String}`. Convert between formats: `csvTo{Json,Xml,Yaml}`, `jsonTo{Csv,Xml,Yaml}`, `xmlTo{Csv,Json,Yaml}`, `yamlTo{Csv,Json,Xml}`, and `binaryTo{Csv,Json,Xml,Yaml}` (labelled "JavaScript Object to …"). Deserialize: `deserializeFrom{Json,Xml,Yaml,Csv,Binary}`, `deserializeFormData`, `deserializeJsonl`; serialize: `serializeFormData`, `serializeJsonl`; plus `prettyPrint`. Main input is Data. CSV actions add CSV Header and Un-Flatten CSV Keys; XML actions add "Parse numbers as strings?". Source: https://prismatic.io/docs/components/change-data-format.md |
| Date/Time — `datetime` | `adjustDateTime` (Date/Time, Days, Hours, Minutes, Seconds); `convertToEpoch` (Date/Time, Display Epoch In Seconds); `convertToISOString` / `convertToLocalISOString` (Date/Time, Time Zone); `convertFromEpoch` (Epoch Timestamp in Seconds, Epoch Timestamp); `formatDateTime` (Date/Time, Format, Time Zone); `getCurrentDateTime`: now in UTC (Display Epoch In Seconds). Source: https://prismatic.io/docs/components/datetime.md |
| JSONata — `jsonata` | `transform` (Data, Expression): applies a JSONata expression, e.g. `$sum(example.value)`. Source: https://prismatic.io/docs/components/jsonata.md |
| Math — `math` | `add`, `subtract`, `multiply`, `divide`, `hypot` (Numbers); `min` / `max` (Dynamic Numbers, Numbers); `pow` (Base, Exponent); `log` (Exponent Base, Number); `random` / `randomInt` (Max, Min); `evaluate` (Expression, e.g. `2 * 3 + 7`). Unary functions (Number): `abs`, `ceil`, `floor`, `round`, `trunc`, `sqrt`, plus trig and others. Source: https://prismatic.io/docs/components/math.md |
| Text Manipulation — `text-manipulation` | `split` (Separator, Text); `splitLines`; `join` (Separator, Strings); `joinLines`; `replace` / `replaceMultipleSubstring` (find and replace); `slice` (Slice start, Slice stop, Text); `match` (Regex, Regex Flags, Text); `trim`, `lowerCase`, `upperCase`, `stringLength`, `htmlEncode` / `htmlDecode` (Text); `encodeBase64` (Text or file) / `decodeBase64`. Source: https://prismatic.io/docs/components/text-manipulation.md |
| Data Mapper — `data-mapper` | `valueListMapper`: maps each item of a list through a map (Input Value List, Value Map); `valueMapper`: maps one value (Input Value, Value Map). Source: https://prismatic.io/docs/components/data-mapper.md |
| Process Data — `process-data` | `deDuplicate` (Data, Key Field Names): takes a list sorted descending and returns only the items not processed in earlier executions. Source: https://prismatic.io/docs/components/process-data.md |
| Result Placeholder — `result-placeholder` | `actions`: Mock Result (Code). Returns the input as a string, or as an object if it is valid JSON. Use it as a stand-in for a step that isn't built yet. Source: https://prismatic.io/docs/components/result-placeholder.md |
| CSV — `csv` | `parse` (CSV Data, Delimiter, Ignore Headers); `generateFromObject` (Delimiter, Include Header?, Input Array of flat objects); `generate` (deprecated: Delimiter, Data). Source: https://prismatic.io/docs/components/csv.md |
| UUID — `uuid` | `generateUUID`: v4 (Lower / Upper Case UUID, Remove dashes?); `emptyUUID`: nil UUID. Source: https://prismatic.io/docs/components/uuid.md |
| Hash — `hash` | Trigger `hmacWebhookTrigger` validates an HMAC header (HMAC Hash Function, HMAC Header Name, Secret Key, and the same response inputs as the webhook). `computeHash` (Hash Function, Message); `computeHmac` (Hash Function, Message, Secret Key); `compute<alg>` (Message), with the algorithm in lowercase, e.g. `computesha256`, `computemd5` or `computesha3-256`. Source: https://prismatic.io/docs/components/hash.md |

## Custom components (private connectors)

- **Per org, per region.** A custom component exists only in the org (tenant) it was published to. Multi-region
  setups publish to each region (`prism components:publish --profile eu`). An imported integration needs every
  private component it references to already exist in the target org, under the same key. Sources: llms-full #150
  "Publishing a Custom Component", #132 "Integrations in Multiple Regions".
- **Versions.** The first publish is v1, and each republish adds 1. Integrations stay pinned until someone clicks
  "Change version" in the designer. In YAML: `component: {isPublic: false, key: <key>, version: <n>}`.
  Exports made with `--latest-components` write `version: LATEST`; DealHub's own repo exports do this everywhere.
  Source: #150; `external/prismatic` exports (2026-11-12).
- **Build and publish.** Spectral (TypeScript): `npm run build` (webpack in older components, tsdown in the current template) creates `dist/`, then
  `prism components:publish` (optional `--comment`, `--commitHash`, `--commitUrl`, `--repoUrl`). This writes to the
  org. Source: #150; DealHub's `dealhub-billing/package.json`.
- **What publish uploads** (read in the `prism` 10.6.0 CLI source, 2026-11-13):
  1. Finds `package.json` upwards, `chdir`s into `dist/`, `require`s `dist/index.js` and reads its default export
     (the component definition). Checks `label`, `description` and that the icons exist and are `.png`.
  2. Zips **all of `dist/`**. The zip's SHA1 is the version's `signature` (`--skip-on-signature-match` skips an
     unchanged publish).
  3. GraphQL `publishComponent` sends the **metadata only**: definition, actions, triggers, data sources, connections
     (keys, labels, inputs), comment, customer, commit attributes. The org creates the next version number and
     returns pre-signed upload URLs.
  4. HTTP `PUT`s the icon, the connection icons and the zip. `--include-source` also uploads `package.json` plus
     the tsconfig `include` folders (default `src`). `--wait` (default) polls until the version is available.
  - No `node_modules` is uploaded: the bundle must contain every dependency (tsdown `alwaysBundle`). Anything in
    `dist/` ships, so keep `.env`, fixtures and notes out of it.
  - Source: `~/.npm/_npx/*/node_modules/@prismatic-io/prism/lib/index.js`; flags in #103 CLI reference; `signature`
    = "hex-encoded SHA1 hash of the uploaded Component package" (#93 Queries).
- **Testing.** Unit tests run offline with Jest and Spectral's test harness. `prism components:dev:test` runs an
  action in the real runner, but it **publishes a temporary component and test integration into the org**
  (`--clean-up` removes them), so it isn't read-only. `components:dev:run` runs a local command with an existing
  instance's connection values. Source: #103 CLI reference.
- **In our orgs (observed):** DealHub DEV has `dealhub-billing` (v15/16/21 pinned by different integrations) and
  `dealhub-billy` (v5, pinned by Xero). Source: `examples/dealhub-dev/*.yml`, 2026-11-12.

## Discrepancies and open questions

1. **Branch `isNotEmpty`** shows up in our YAML, but the docs list only "is empty". The YAML ids of the other operators, of `or`, and of `branchOnValue` / `selectExecutedStepResult` are unverified.
2. **Cross Flow `data`** "must be a string" according to the docs, but our exports pass object references, apparently without problems. The shape of the result that `invokeFlow` returns when the sibling is synchronous is unverified (code-native returns `response.data`).
3. **Stop Execution response body.** The connector offers a Response Body input (`jsonBody`), but the sync-invocation article says a final Stop Execution gives the caller a `null` body. Test this before relying on the body. The docs also don't say whether a stopped run counts as success or failure.
4. **Version drift.** The docs describe the latest component versions, and our exports pin older ones:
   - NetSuite v19 has `debugInput`, `limitInput` and `offsetInput` instead of "Pagination".
   - SendGrid v82 has separate attachment inputs.
   - HTTP v108 has no Max Redirects key.

   Upgrading a component in the designer will probably change the input keys. Re-export after an upgrade.
5. **Inconsistent retry keys.** HTTP uses `retryOnAllErrors`, but NetSuite rawRequest uses `retryAllErrors`. This is one more reason never to guess keys.
6. **Schedule trigger.** The connector page lists no inputs, and the low-code YAML for a schedule (fixed, config var or Never) hasn't been seen.
7. **Persist Data.** "Flow" actions have `Instance` in their keys. `Initialize Items` saves `''` and then `appendInstanceValueToList` appends to it; the docs don't say how appending to a non-list value behaves. The default `null` behaviour of Get Value when no default is given comes from the article, not from the connector page.
8. **HTTP defaults.** The docs give examples (timeout 30000, retries 3, 5 redirects), not confirmed defaults. Behaviour of an empty `timeout: ''` is unverified.
9. **Tooling note.** `pdocs connector 'data mapper'` misses `valueMapper` and its "Value Map" input, because a code fence inside a table cell breaks the parser. Other connectors may have the same gap, so check with `pdocs show` when in doubt.
10. **Page URLs.** The dump's page headers mostly read "URL unknown". The `Source:` URLs are links found in the page text, except Loop's looping article and the Management Triggers article, whose URLs come from page headers.
