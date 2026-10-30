# pdocs

Page-level access to Prismatic's full docs dump (`llms-full.txt`, ~15 MB, about 3.8M tokens), so agents
read **one page** instead of the whole file. It works like `iview`, but for Prismatic's docs instead of our YAML.

```bash
node tools/pdocs/pdocs.mjs fetch                       # download the latest dump (git-ignored)
node tools/pdocs/pdocs.mjs toc                         # sections, page counts, token sizes
node tools/pdocs/pdocs.mjs toc --section 'logic'       # pages in matching sections, with #ids and URLs
node tools/pdocs/pdocs.mjs show looping                # one page, cleaned (#id, exact title or unique substring)
node tools/pdocs/pdocs.mjs search 'currentItem' --section 'build productized'
node tools/pdocs/pdocs.mjs connector loop              # action keys + input labels
```

## When to use it

1. **First, read the curated docs** in `docs/prismatic/low-code/`. They condense the low-code parts of
   this dump and cite their sources.
2. Use `pdocs` when the curated docs don't answer the question, or to verify a claim. Prefer
   `search` → `show '#id'` over guessing.
3. Never `cat`/`Read` the dump itself.

## Facts about the dump

- **Source:** https://prismatic.io/docs/llms-full.txt. The header says "Documentation updated October 2026".
  `fetch` replaces the local copy. It is git-ignored (15 MB per refresh would bloat history).
- **Structure:** `### Section` groups, and pages start at headings *without* a `Direct link` anchor. 525 pages.
  About 3M of the ~3.8M tokens are connector reference pages.
- **No URLs in page bodies.** `pdocs` recovers them from cross-links elsewhere in the dump (about half the pages).
  This is **best-effort** and occasionally wrong. When citing, prefer a URL that appears as a link inside the page text.
- **Connector pages give action keys but only input *labels*** (e.g. "Number of Iterations"), not the
  YAML input keys. YAML keys must come from real exports (`docs/prismatic/yaml-format.md`).

## Options

`--json` on every command, `--max N` (show; default 24000 chars), `--limit N` (search; default 30),
`--file PATH` or `PDOCS_FILE` to use another copy. Exit codes: 0 ok, 1 no results, 2 usage error or missing dump.
