# Rillet Invoice Posted: loop over invoice lines (design)

Status: draft, 2026-11-19 · Arc 0005 · Integration: `integrations/rillet/`

## Why
DealHub asked for it: "we do it that way". Their Subskribe-era invoice flows (Xero flow #2, `ns-billy` flow #5) loop
over `invoiceItems` with a per-line code step and a branch that stops on a bad line. DealHub's team maintains these
integrations in the designer, so Invoice Posted should have the shape they know.

## Goals
- Invoice Posted iterates the lines with a Prismatic loop. Each line is validated and mapped in its own steps.
- A bad line ends the run with an early return that names the line, like the flow's other early returns.
- Same Rillet body as today for every valid invoice (the three real DEV fixtures map identically).

## Non-goals
- Product lookup per line, a product mapping, SKUs. Every line still uses the "Rillet Product Id" config var (MVP option A).
- Any other change to the mapping (quantities, discounts, tax): those wait on DealHub (TODO.md).

## Anti-goals
- Saved state (persist-data) to collect lines. Xero resets and appends a **flow-level** list (`items`), shared by
  every run of the flow in the instance, so two invoices at once can mix their lines. Don't copy it.

## Approaches
| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Loop: Validate Line → Line Valid? (Else: early return) → Build Line. Build Invoice takes the loop's results as items | DealHub's shape without saved state. Relies on the loop returning its last step's results (documented, not yet seen in an export) |
| B | Copy Xero: reset a saved list, append per line, read it back | Most familiar. Flow-level state races; execution-level state uses YAML keys not seen in any export |
| C | Loop that only validates; Build Invoice still maps all lines | Smallest change. Every check exists twice |

The maintainer picked A (2026-11-19).

## Design
```
8.Else  (Invoice Exists → Else)
  1 Loop Over Items          loop/loopOverItems, items = getInvoicePayload.results.invoice.invoiceItems
    1 Validate Line          code: checks loopOverItems.currentItem → { valid, response: { error } }
    2 Line Valid?            branch isTrue(validateLine.results.valid); Else → Return Line Error (Stop, 400)
    3 Build Line             code: maps the current line to one Rillet item (last step: the loop's result)
  2 Build Invoice            code: header + loopOverItems.results as items
  3 Create Invoice           unchanged
```
- **Names:** the loop is "Loop Over Items" (id `loopOverItems`), as in Xero and `ns-billy`.
- **Validate Line checks:**
  - today's check: the line has an `id`
  - new (deferred from the final review): `amount` and `quantity` are finite numbers, `taxAmount` is a finite number
    when present, and the period dates are Unix timestamps when present
  - message: `MAPPING_INCOMPLETE: line <n> of invoice <number> has no <field>.`; `<n>` = `invoiceLineNumber`, else `index + 1`
- **Split of today's code:** Build Line takes today's per-line mapping (money, period, description from
  `charges`, line reference). Build Invoice keeps the header, the config-var checks and the "no lines" check (an
  empty `invoiceItems` makes an empty loop). `toDate` is needed in both: code steps can't share modules, so it is
  copied, and both copies are tested.
- **Tests:** a harness helper runs the loop the way Prismatic does (per item: Validate Line, then Build Line; results in
  order) and feeds Build Invoice. The existing Build Invoice and real-fixture tests run through it unchanged in what
  they assert. New tests cover each Validate Line check.
- **Generator:** `build-yaml.mjs` gets a loop helper. Loop component version: the latest public one in DEV, checked
  read-only before writing.

## To verify in the first mocked run
- `loopOverItems.results` is the array of Build Line results, in line order (`docs/prismatic/components/loop.md`
  says so from the docs, not from an export). If not, fall back to B with execution-level state, after asking.
- A Stop Execution inside the loop ends the run with its status and body (expected; not yet observed inside a loop).

## Left to the builder
Step file names, the exact helper API in `build-yaml.mjs` and the harness, test names.

## Rollout
Regenerate `rillet.yml`, `iview check`, `validate-yaml`, then the maintainer's re-import (back up the live export
first), mocked runs (valid invoice, one bad line), integration v5, and DealHub's instance update. TARGET.md change log updated.
