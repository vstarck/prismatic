# Rillet: readability cleanup (design and checklist, short)

Approved by the maintainer 2026-12-01 ("both, with your calls") after two style reviews (integration code steps vs
DealHub's Xero/NetSuite/Sage/QuickBooks steps; the rillet component vs `dealhub-billing`).

## Intent
Nothing a reader would stop at: one dialect, one copy of each rule, no guards for impossible cases, short help texts.
Behaviour unchanged (exceptions listed); the existing tests prove it, updated only where a message or shape changes.

## Calls (maintainer: "with your calls")
- Keep Build Invoice's line-order check (unreachable only if "Return Line Error" stops the whole run: not verified).
- Sync Payment's balance: integer minor units at the inputs' largest scale, instead of the BigInt decimal adder.
- No breaking component changes (Create Customer keeps returning the bare customer); keep the invoice id guard.
- Line limit 120 columns (this repo's), not DealHub's ~80: no rewrap of untouched code.
- Get Payments Input stays strict (exactly `{ invoiceId }`), written plainly.

## Integration (`integrations/rillet/steps`), one re-import + publish
1. `?.` / `??` everywhere instead of `a && a.b && a.b.c`.
2. A found-lookup read once (`wasFound`) in Build Account/Invoice Response and Get Customer Id.
3. `configVar()` in Build Customer; optional fields with `if (x) body.k = …` (Build Invoice, Sync Payment).
4. Sync Payment: one `postDealhub()` helper returning the parsed result or a failure; cents arithmetic; the amount check
   by `Number.isFinite` alone; "TARGET Q22" reference replaced by plain words. Get DealHub Payments builds its request
   with the same helper text.
5. Impossible guards out: Build Payments Response (`Array.isArray`, `?? "?"`), Build Invoice's currency re-assert
   (Build Line asserts it), Check Invoice's unread `amountDue`.
6. Validate Line: plain field search, message "has no valid <field>"; `n` → `lineNo`.
7. Report Error steps (`build-error-email`, `get-recipients`, `check-recipients`; used by `rillet-dev`): 2–3 line
   headers (details to `integrations/rillet-dev/README.md`), no step-id constants, Map-based dedupe, no Xero jab.
8. Identical `assert` copies; lines ≤ 120 columns.

## Component (`external/prismatic/components/rillet`), one publish (v16)
1. Each rule stated once: "messages never quote values" in `errors/RilletApiError.ts`; retry policy in `shouldRetry`.
2. Input help texts and action descriptions: 1–2 sentences; details in the README (row 51 shortened too).
3. Shared helpers: `invalidInput()` (errors), `toTrimmedString` (inputs), one JSON-object cleaner for Create
   Customer/Invoice bodies.
4. Client: drop the unused `debug` option; `shouldRetry` as early returns; plain interceptor message.
5. Small: `RilletWebhookError` message map, `Number(amount) <= 0`, Health Check's double validation, restating comments.
