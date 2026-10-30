# <Integration name>: integration target

> Copy to `integrations/<slug>/TARGET.md`. This is the contract for **what** the integration must do and
> **why**. The YAML is the **how**. Keep it current, because agents and reviewers read this first.
> Mark every unsettled item `DECISION NEEDED` or `UNVERIFIED`, and give every external fact a source.

- **Status:** draft | agreed | in progress | live
- **Owners:** <names>. **Client / stakeholders:** <names>
- **Arc:** `arc/NNNN-<slug>.md`
- **Systems:** <A> ⇄ <B> via Prismatic (low-code)
- **Related:** baseline integrations, app notes in `docs/apps/`

## 1. Goal and success criteria
What changes for the business when this is live? List 3–6 measurable acceptance criteria
(e.g. "a won deal in A creates a customer and invoice in B within 2 minutes, and A shows the B ids").

## 2. Systems
| | System A | System B |
|---|---|---|
| Role | | |
| API / auth | | |
| Environments (sandbox / prod) | | |
| Limits (rate, payload, pagination) | | |
| Events / webhooks | | |
| Prismatic connector | built-in / custom / HTTP | |
| Notes | `docs/apps/<a>.md` | `docs/apps/<b>.md` |

## 3. Scope: entity matrix
| Entity | Direction | Trigger (event / schedule) | Operations | Source of truth | Priority |
|---|---|---|---|---|---|
| Customer | A → B | A webhook `…` | create, update | A | P0 |

Out of scope (explicitly): …

## 4. Identity, matching and idempotency
- Where each system stores the other's id, both directions (field names).
- Matching rules for records that already exist (e.g. match customer by external id, then by tax id).
- Idempotency: what makes a retry safe (idempotency keys, upsert-by-external-id).
- Deletes and cancellations: how they propagate (hard delete, void, credit memo…).

## 5. Field mapping
One table per entity, or link `mappings/<entity>.md` / a CSV if large.
| Source field | Target field | Transform | Required | Configurable by customer? | Notes |
|---|---|---|---|---|---|

## 6. Flow design
| Flow | Trigger | Sync? | Steps (summary) | Calls back to | Notes |
|---|---|---|---|---|---|
- Routing pattern, callback pattern, error flow.
- Ordering and concurrency (FIFO? throttling?), long-running work, pagination.

## 7. Configuration (config wizard)
| Config var | Type | Visibility (customer / org / embedded) | Default | Purpose |
|---|---|---|---|---|
Connections: which type (customer, org, integration-scoped, template) and why.

## 8. Non-functional requirements
Volumes (per day, peak), latency expectations, rate-limit budget per flow, Prismatic limits that apply
(see `docs/prismatic/low-code/README.md`), initial load / backfill plan, data retention, PII.

## 9. Errors, observability, support
What the user sees in each system when something fails. Retry policy, alerting (who, how),
and the runbook for common failures.

## 10. Test plan
Sandboxes and test data. Fixtures (sanitized payloads in `integrations/<slug>/fixtures/`).
Acceptance scenarios (happy path, duplicates, retries, partial failures, cancellations, rate limiting).

## 11. Open questions and decisions
| # | Question | Owner | Status | Answer / decision (date) |
|---|---|---|---|---|

## 12. Change log
- YYYY-MM-DD: …
