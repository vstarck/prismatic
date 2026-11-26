# Rillet → DealHub payments: webhook trigger and "Update Invoice Payments" (design)

Status: approved 2026-11-23 (plan: `docs/superpowers/plans/2026-11-23-rillet-payments-webhook.md`) · Arc 0007 Phase 1 · Integration: `integrations/rillet/` · Component: `external/prismatic/components/rillet`

## Why
Client request (arc 0007): a payment recorded in Rillet shows up on the DealHub invoice. The client chose Rillet's
webhook over polling (2026-11-19), the in-instance approach over a singleton router, and one webhook URL per instance
so a customer registers a single Rillet webhook (2026-11-23).

## Goals
- A payment recorded in Rillet on an invoice we created appears on the DealHub invoice, once.
- One Rillet webhook URL per instance. Every request is verified before any step runs; nobody can remove the check
  from the designer by deleting a step.
- The work runs from an invoice id alone, so the same flow serves the webhook, a manual resync and a later backfill.

## Non-goals
- DealHub → Rillet (arc 0007 Phase 2), and the echo it creates (R7, DealHub's side).
- Acting on payments deleted or failed in Rillet after sync: logged only.
- Other Rillet events (invoices, customers, credit memos): the entry flow is shaped for them, nothing more.
- Error emails ("Report Error"): `rillet.yml` has none yet.
- The PRD's "Ingest uncleared payments" switch.

## Anti-goals
- Trusting the webhook body. Only the entity type, event and invoice id are taken from it; every fact is re-read.
- A way to skip the signature check (config var, test flag, `isSimulatedTestExecution`). Tests sign their requests.
- Xero's delete-on-failure: a failed `syncPayment` never touches the Rillet payment.
- Logging the token, signatures or a rejected body.

## Constraints
- DealHub's way first (maintainer, 2026-11-19): their shapes and names, hardened inside.
- YAML keys only from real exports (AGENTS.md, component cards). The new trigger's keys need an export first.
- Component release loop: commit both repos, the maintainer pushes `DEV-51920` and publishes (facts.md).
- Rillet signature (observed, `docs/apps/rillet.md` Webhooks): Base64 HMAC-SHA256 over
  `X-Rillet-Timestamp.X-Rillet-Id.X-Rillet-Entity.X-Rillet-Event.rawBody`, key = the Base64-**decoded** token; up to 10
  comma-separated signatures; timestamp ISO 8601 with nanoseconds. Header names arrive in mixed case.
- `PAYMENT_UPDATED` fires for an added and a deleted payment alike; the body is the invoice after the change.
- DealHub's invoice internal id is the Rillet invoice id (Invoice Posted returns it as `id`).
- DealHub's payment endpoints have no component action: Xero calls them from code steps with `fetch` and its own HMAC
  (`docs/apps/dealhub-billy.md`, ERP payments). `syncPayment` is not known to be idempotent (R1 pending).

## Approaches
Where the signature check lives:

| | Approach | Trade-off |
|---|---|---|
| A | Code step after a universal webhook trigger (Xero, QuickBooks) | DealHub's pattern, proven by the spike. Anyone in the designer can edit or delete it |
| **B (picked)** | A `rillet` component trigger, "Rillet Webhook", that verifies before the flow runs | Can't be removed without replacing the trigger. Needs a component release and one designer round-trip to learn its YAML keys |
| C | A component action after a universal trigger | Logic locked, but the step can be deleted or branched around. Raw-body Buffer as an action input unverified |

The maintainer picked B (2026-11-23): the check is security-related, and component code is much harder to change than
a code block. Testability is the same for all three (all need signed requests).

Flow shape (maintainer, 2026-11-23): take only the entity and id from the webhook, read the data from Rillet, and do the
work in a flow named "Update Invoice Payments" that can also serve a manual resync. Same split as Xero's and
QuickBooks' router → "Process Webhook", collapsed into the instance.

## Design

```
Rillet ─▶ "Rillet Webhook" (async)       trigger rillet/rilletWebhook: verify; output { entity, event, eventId, timestamp, id }
            ├ INVOICE + PAYMENT_UPDATED ─▶ Invoke Flow "Update Invoice Payments"  data { invoiceId: id }
            └ anything else              ─▶ log, stop (acknowledged, ignored)
DealHub router (later, R8)    ─▶ "Update Invoice Payments" by name (not built now)

"Update Invoice Payments" (async, universal webhook trigger, Sequential (FIFO))
  Get Input              code: invoice id from { invoiceId }; anything else → throw
  Get Invoice            rillet/getInvoice                       → not found: fail (see Consistency checks)
  Is Ours?               code: a CUSTOMER_CUSTOM reference (case-insensitive) → else stop
  List Invoice Payments  rillet/listInvoicePayments
  Get DealHub Payments   code: POST /prismatic/getPaymentsByInvoiceInternalId (Billy connection, Xero's HMAC)
  Get Missing Payments   code: Rillet SUCCESSFUL|UNCLEARED payments whose id DealHub lacks, oldest first; logs the
                         rest (FAILED skipped; DealHub ids missing in Rillet = deleted; synced then FAILED; synced
                         with another amount)
  Loop Over Items        Sync Payment: code, builds the body, POST /prismatic/syncPayment, returns { shouldContinue, reason, paymentId }
  Build Response         code: throws if any payment failed; else { id: invoice id, tranId: invoice number }
```

### Component (`rillet`, v11)
- **Trigger `rilletWebhook`** ("Rillet Webhook"). Inputs: `connection` (the Rillet connection). Perform:
  1. Token from `connection.fields.webhookToken`; empty → throw (fail closed).
  2. Headers looked up case-insensitively; any of the four `X-Rillet-*` or the signature missing → throw.
  3. Timestamp parsed as ISO 8601; more than 5 minutes from now, either way → throw.
  4. Expected = Base64 HMAC-SHA256(Base64-decode(token), `ts.id.entity.event.` + raw body bytes). Compare in constant
     time against each comma-separated signature; none matches → throw.
  5. Return the payload with `body.data` replaced by `{ entity, event, eventId, timestamp, id }` (`id` = the body's
     top-level `id`) and no raw body, so later steps can't read unverified data.
  Throw messages name the reason (`missing signature`, `stale timestamp`, `bad signature`, `no webhook token`), never a
  value. `scheduleSupport: "invalid"`, `synchronousResponseSupport: "valid"`.
- **Connection field `webhookToken`** on `rilletApiKey`: type `password`, optional, comment pointing to Rillet's
  Organization Settings → Webhooks. Optional keeps it non-breaking for existing instances.
- Unit tests with Spectral's `harness.trigger`, built on the spike's recipe and a fake token made at runtime; a builder
  probe for the trigger; the README row.

### Integration (`rillet.yml`, generated by `build-yaml.mjs`)
- Two new flows as drawn above; code steps in `integrations/rillet/steps/`, tested with the existing harness.
- **Sync Payment body** (Xero's fields): `invoiceInternalId` = Rillet invoice id; `externalId` = `internalId` = Rillet
  payment id; `amount` (number); `invoice_balance` = DealHub's balance before this payment, which `syncPayment` checks (updated
  2026-11-26: Rillet `total` minus every DealHub payment and the earlier missing ones; it was `amount_due` plus this and
  every later missing payment, as Xero computes it, which broke once a synced payment was deleted in Rillet);
  `payment_bank_account_id` = config var `DealHub Bank Account Id` when set (interim, TARGET Q22); `currency` from the payment; `payment_date` = the payment's `date` at
  `T12:00:00Z` (noon UTC, maintainer 2026-11-23: midnight UTC shows the day before in the Americas); `payment_type: "EXTERNAL"`; `note: "Imported from Rillet payment <id>"`.
- **Order**: the two flows go after the existing ones (the router posts unknown events to an instance's first flow).
- **No router input yet** (review, 2026-11-23): an early stop ("not found", "not ours") would end with no `id`, and the
  router would report SUCCESS with an empty `internalId`, which could wipe the invoice's ERP id in DealHub. The router
  shape is added with R8, once DealHub defines it, with a defined result for every stop path.
- **Failures**: one failing `syncPayment` doesn't stop the others; the run fails at the end, listing the failed ids.
  Rillet already got its 2xx (async), so recovery is the next event on that invoice or a manual run.

### Consistency checks (maintainer, 2026-11-23)
Comparing the webhook body with the re-read would fail on normal traffic (changes between send and read, FIFO waits)
and adds nothing the signature doesn't. Two checks instead:
- **Invoice not found fails the run.** A signed event named it, so the connection points at another Rillet org or
  environment than the webhook; a quiet stop would lose every payment. "Not ours" stays a quiet stop.
- **Amount drift is logged.** A synced payment whose Rillet amount differs from DealHub's (Rillet allows editing an
  `UNCLEARED` payment) gets a warning naming both amounts; nothing is changed (asked of DealHub: can a payment be updated).

### Concurrency and duplicates (maintainer, 2026-11-23: use Prismatic's FIFO)
- Two events for one invoice seconds apart (two payments, a payment and its deletion, a Rillet retry) would otherwise
  run in parallel, both see "DealHub lacks X", and both sync it.
- "Update Invoice Payments" runs **Sequential (FIFO)**: one run at a time per instance flow, in arrival order
  (`docs/prismatic/low-code/flows-and-triggers.md`). The second run re-reads DealHub and finds the payment. No flow
  retry on it (retries block the queue). No deduplication id: a repeated event just finds nothing to do.
- So no dedup on `X-Rillet-Id` either (the arc's design inputs had it): serialized runs that re-read make repeats
  harmless. The trigger still outputs `eventId` for logs.
- R1 is still asked of DealHub (a second guard, and the only one for anything outside this flow).
- YAML keys for Flow control: UNVERIFIED, learned in the rollout's round-trip. To check there: runs started by Invoke
  Flow go through the queue. If they don't: keep FIFO for direct calls, and hold end-to-end sign-off on R1.

### Security of "Update Invoice Payments"
Its URL is open, like every DealHub flow ("Secured by Customer (optional)", no keys; TARGET Q14). A caller can only
name an invoice id: every fact is re-read from Rillet and DealHub, and FIFO serializes the runs, so the worst case is
wasted runs. Accepted as for Invoice Posted (my proposal; a required API key would also block R8, since the router
sends none).

### Testing
- `npm test` (steps), component `npm test` + probes, mocked runs (`rillet:mocked`).
- **`integrations/rillet/send-test-webhook.mjs`**: signs a fixture with `RILLET_WEBHOOK_TOKEN` from `.env` and POSTs it to
  a given URL. The repeatable form of the spike's smoke test; never prints the token or signature.
- End to end in DEV: point the sandbox webhook at the instance's "Rillet Webhook" URL, record a payment on an invoice
  that DealHub DEV knows (the 2026-11-18 E2E invoice), check DealHub; deliver the same event twice, check one payment.

## Rollout
1. Component v11 (trigger + `webhookToken`): commit, maintainer pushes and publishes to DEV.
2. Round-trip: in the scratch "DEV – Rillet Webhook Capture" designer, add a flow with the new trigger, set the capture
   flow to Sequential (FIFO), add an Invoke Flow into it; export, `npm run cards`. Check that invoked runs queue. Then
   delete the scratch integration (approval).
3. Generate `rillet.yml`; mocked runs; back up and re-import "Rillet" in DEV (approval); publish; update the DEV instance.
4. End to end, then the open checks below.

## Requirements for DealHub (add to arc 0007)
- R1 stays the key one: with two deliveries for one invoice seconds apart, both runs can pass the "DealHub lacks it"
  check until `syncPayment` rejects a known `internalId`.
- R8 (new, optional, later): a manual "Update Invoice Payments" router event for an invoice (e.g. its ERP internal id
  in `dataPayload`, as in their "Payment Sync"). We add the router input and its stop-path results when they define it.

## To verify in DEV
- What Rillet receives when the trigger throws (a 4xx, or a 200 because the flow is async), and whether Rillet then
  retries. A wrong token on a real delivery must not loop forever. **Observed 2026-11-26:** a 400 (BAD_SIGNATURE);
  Rillet sent 5 deliveries within ~6 s, then stopped. A later event on the invoice syncs what was missed.
- Whether Rillet's retries carry a new timestamp and signature. If they replay the original, retries after the
  5-minute window are rejected (my call: 5 minutes, as Stripe and Slack; revisit with this answer).
- Whether retries carry a new timestamp and signature: still open (all 5 came within 6 s, so the window never mattered).
- That the replaced `body.data` is what later steps see (fallback: keep the body, steps read only `id`).
- The designer's test payload goes through the custom trigger (docs describe it for webhook triggers in general).
- The instance URL across an integration version update. **Observed 2026-11-26:** the URL recorded at v8 still received
  the signed replay after the instance's update to v9.
- `getPaymentsByInvoiceInternalId` for an invoice DealHub doesn't know (error or empty list).

## Also in this work
- Bring `integrations/rillet/TARGET.md` in line with arc 0007 (payments rows, the webhook token now a connection field),
  with a change-log entry.

## Left to the builder
Step names beyond those above, log wording, the fixture contents, how `send-test-webhook.mjs` takes its arguments.
