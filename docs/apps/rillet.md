# Rillet API notes

> Researched 2026-10-30 from Rillet's official API docs (sources inline). Third-party summaries disagreed
> on some numbers (see *Discrepancies*). **Official docs win.** Agent-friendly docs:
> <https://docs.api.rillet.com/llms.txt> (append `.md` to any docs URL).

Rillet is an AI-native ERP / accounting system with revenue recognition, contracts, invoicing and AR.
**No built-in Prismatic connector exists** (checked the October 2026 Prismatic connector catalog), so we use
HTTP component steps or code steps (`fetch` is built in), or build a custom connector (code, outside low-code).

## Basics

| Topic | Fact | Source |
|---|---|---|
| Auth | API key as `Authorization: Bearer <key>`. **API access must be enabled by the Rillet team**, then keys are created in Organization Settings → API Access | [Getting started](https://docs.api.rillet.com/docs/getting-started) |
| Base URLs | Production `https://api.rillet.com`, sandbox `https://sandbox.api.rillet.com` | Getting started |
| Versioning | `X-Rillet-API-Version: <n>` header (example `3`). The default without a header **was announced to switch from v1 to "latest" on 2026-08-01**. **Always send the header explicitly.** | Getting started |
| Rate limits | Per API key, rolling 1 min: **600 req/min in production, 100 req/min in sandbox**. HTTP 429 above that | Getting started |
| Pagination | Keyset, for every list endpoint: `cursor` + `limit` (default 25, max 100). Cursors are valid for **2 h** | Getting started |
| Idempotency | `Idempotency-Key` header on **POST** (ignored on other methods). Responses are kept 24 h. A concurrent duplicate gets `409 Conflict` | Getting started |
| Errors | RFC 9457 problem details (`type`, `title`, `status`, `detail`) for some 4xx | Getting started |
| MCP | Rillet runs a remote MCP server (useful for exploring sandbox data with an agent) | [MCP](https://docs.api.rillet.com/docs/mcp) |

## Entities (API groups relevant to CRM/ERP sync)

Customers (+ metadata, customer families), **Contracts** (create/amend/end, invoice-schedule preview,
milestones; draft contracts), Contract item usage records, **Invoices** (create/update/delete, sent status,
taxes, documents, metadata), **Invoice payments**, **Credit memos** (create/update, apply/unapply),
Products (bundles), Subsidiaries, Tax rates, Fields (custom fields), Metadata definitions, External reference
types, Journal entries, Reports. Full list: [llms.txt](https://docs.api.rillet.com/llms.txt).

- **Metadata** on customers, invoices, contracts and more (get/update/patch/bulk). This is the likely place to store the
  DealHub ids (UNVERIFIED until we read the endpoint schema).
- **External Reference Types** (create endpoint exists). This may be the intended mechanism for foreign ids (UNVERIFIED).

## Webhooks

| Topic | Fact |
|---|---|
| Events | `invoice-created/updated/deleted`, `invoice-payment-updated`, `credit-memo-created/updated/deleted`, `credit-memo-payment-updated`, `customer-created/updated/deleted`, `contract-created/updated/deleted`, plus bills, vendors and journal entries |
| Headers | `X-Rillet-Entity` (e.g. `INVOICE`), `X-Rillet-Event` (e.g. `CREATED`), `X-Rillet-Id` (**use it for dedup**), `X-Rillet-Timestamp`, `X-Rillet-Signature` |
| Signature | Base64 HMAC-SHA256 over **`$timestamp.$id.$entity.$event.$body`** (raw body), keyed by the webhook token. The header can hold up to 10 comma-separated signatures (token rotation). Compare in constant time |
| Delivery | Respond 2xx within **30 s**. Retries come in groups of 3 with exponential backoff, up to 5 groups, then the webhook is marked failed |
| Setup | Dashboard only (Organization Settings → Webhooks). **Max 5 webhooks per organization.** Each has a token (regenerating it invalidates the old one) |

Source: [Webhooks](https://docs.api.rillet.com/docs/webhooks); event list: [llms.txt](https://docs.api.rillet.com/llms.txt)

### Prismatic implications
- Prismatic's built-in **HMAC Webhook trigger hashes only the body**, so it **can't** verify Rillet's signature.
  Use a universal webhook trigger, then a code step that recomputes the HMAC from `rawBody.data` and the
  `X-Rillet-*` headers and throws on mismatch (or write a custom trigger in a custom connector).
- Rillet's 30 s timeout vs Prismatic: use **asynchronous** flows for Rillet webhooks. Prismatic acks immediately.
- **5 webhooks per org** while Prismatic gives one URL per flow per instance: plan one router flow per Rillet org
  (route on `X-Rillet-Entity`/`X-Rillet-Event`), not one webhook per entity flow.
- Prismatic webhook payload limit is 6 MB (fine for single-entity events).

## Discrepancies
- A third-party guide (Apideck, March 2026) says **60 req/min** and v3 as "current". Rillet's own Getting Started
  page says **600/min (prod) and 100/min (sandbox)**. We go with the official numbers.
- `updated.gt`-style incremental filters: the third-party guide says support varies by entity. Verify per endpoint.

## To verify with sandbox access
- Exact request and response schemas (OpenAPI) for customer, invoice, credit memo, contract and metadata.
- Whether invoices can be created standalone for our use case, or must come from contracts (accounting decision, see the target doc).
- Tax handling (tax rates are list-only; invoice tax update endpoint).
- Which `X-Rillet-API-Version` to pin.
