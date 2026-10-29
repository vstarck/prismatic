# memory

Plain-Markdown memory shared by every agent (and readable by humans). It is vendor-neutral on purpose:
no agent's proprietary memory store is the source of truth.

## What goes where

| Kind of knowledge | Location |
|---|---|
| Durable, non-obvious facts: preferences, environment quirks, gotchas, conventions discovered | `memory/facts.md` |
| What happened in a session: progress, dead ends, things to pick up next | `memory/log/YYYY-MM-DD.md` |
| Technical knowledge about Prismatic or our tools | `docs/` (not here) |
| Decisions with trade-offs | `docs/decisions/` (ADRs) |
| Planned work | `arc/` |

Rule of thumb: if a fact explains *why the code or docs look the way they do*, it probably belongs
in docs or an ADR. Memory holds the things you would otherwise have to rediscover.

## `facts.md` format

Group facts under headings, one fact per bullet:

```markdown
- <fact> _(source: <where it came from>, YYYY-MM-DD)_
```

Edit it in place. Delete facts that are no longer true instead of leaving contradictions. Keep it short:
once it grows past ~150 lines, promote stable material to `docs/`.

## `log/` format

One file per day, named `YYYY-MM-DD.md`. Append to the day's file if it already exists. Never rewrite past logs.

```markdown
## <agent or human> — <short session title>
- Arc: NNNN
- Did: …
- Learned: …
- Next: …
```

## Never store

Secrets, tokens, customer data, raw webhook payloads.
