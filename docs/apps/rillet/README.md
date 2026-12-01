# Rillet API reference files

Our notes are in [`../rillet.md`](../rillet.md). Read them first. This folder holds the raw reference behind them.

| File | What | Source | Fetched |
|---|---|---|---|
| `openapi.json` | Rillet Accounting API, OpenAPI 3.1.0, `info.version: v4.0`, 164 paths, plus the webhook payloads (`webhooks`) | <https://docs.api.rillet.com/openapi/rillet-accounting-api.json> (linked from <https://docs.api.rillet.com/openapi>) | 2026-12-01, sha256 `05c172f724f56dc7b626556adfbfeeadf4d9335cd69679d0479098482025a60b` (previous: 2026-11-02, 115 paths, `c393d010…`) |

## Reading the spec

It is ~477 KB (roughly 120k tokens). **Don't read it whole.** Query it with `jq`:

```bash
S=docs/apps/rillet/openapi.json
jq -r '.paths | keys[]' $S                                   # every path
jq -c '.paths["/invoices"].post | {parameters, responses: (.responses | map_values(.description))}' $S
jq -c '.components.schemas.CreateRevenueRecognitionOnlyInvoiceRequest | {required, props: (.properties | keys)}' $S
jq -r '.webhooks | keys[]' $S                                # webhook events
```

## Refreshing

```bash
curl -sSf -o docs/apps/rillet/openapi.json https://docs.api.rillet.com/openapi/rillet-accounting-api.json
sha256sum docs/apps/rillet/openapi.json
git diff --stat docs/apps/rillet/openapi.json
```

Then update the table above, re-check the facts in `../rillet.md` that cite the spec, and run `npm run secrets`.
The spec has one example email (`bobjohnson@somedomain.com`), which is allowlisted in `tools/secrets/allow.json`.

## Refresh log
- 2026-12-01: 115 → 164 paths (new: budgets, capitalized commissions, intangible assets, prepaid expenses, journal entry
  metadata, `/integrations/health`, …); none removed. Unchanged for us: `/invoices`, `/invoices/{id}`, invoice payments
  (still no `Idempotency-Key` parameter), `/invoice-payments`, `/customers`, `/bank-accounts`. `GET /products` gained
  `id` and `external_reference_id` filters (relevant to TARGET Q10, product lookup). Invoice webhooks now reference
  `InvoiceWebhook` ("keeps the shape invoice webhooks have always had": unrounded amounts, numeric quantities, no
  `shipping_customer_id`/`sent_at`/`email_selection`); our Rillet Webhook reads only the envelope (`entity`, `event`,
  `eventId`, `id`).
