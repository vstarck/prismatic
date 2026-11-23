# DEV – Rillet Webhook Capture

**Scratch** integration for the arc 0007 spike: capture a real Rillet webhook delivery. Delete it from DealHub DEV
when the spike is done. No TARGET.md: it ships nothing.

- **Org / stack:** DealHub - EU - Dev, `https://app.eu-west-2.prismatic.io` (prism profile `dealhub-dev`)
- **Prismatic integration ID:** `SW50ZWdyYXRpb246MzhiYjM5YWMtMDUwMy00MmNmLWIyMmQtMDliYjU0ZTllNzhm` (imported 2026-11-23).
  Test URL: `prism integrations flows list <id> --profile dealhub-dev`
- **Build:** `node integrations/rillet-webhook-capture/build-yaml.mjs --write` (from `steps/capture.cjs`, tested by `npm test`)

## Shape

```
Flow "Capture Rillet Webhook"   (asynchronous · customer_optional, no API keys)
  ⚡ Universal Webhook "Rillet Webhook Trigger"
  </> Code "Capture" → steps/capture.cjs
```

Config var `Rillet Webhook Token` (string, org-only): the token Rillet generates for the webhook.

## What the spike answers

| Question | Where in the Capture step's result |
|---|---|
| Header names and casing as Prismatic delivers them | `headerNames`, `rillet` |
| Whether a JSON body keeps `rawBody.data` in a code step, and in what form | `rawBody.kind`, `rawBody.equalsReserialized` |
| Signature recipe: token as is or Base64-decoded; raw or re-serialized body; Base64 or hex | `verification.matches` (empty = none of the four guesses; the spec's "AES encrypted" then needs a look) |
| Timestamp unit (seconds, ms, ISO) | `timestamp` |
| `invoice-payment-updated` payload: the invoice, as the spec suggests? | `body` |
| Whether a deleted payment fires an event | a second execution after the deletion |
| Whether the flow URL survives an integration version update | `webhookUrl` before and after (needs a deployed instance; the test instance doesn't count) |

The step never returns the token or a computed signature. The trigger's own results (headers, signature, body) stay
visible in the execution: sandbox data only.

## Runbook

1. Import (new integration, no `--replace`):
   `npx prism integrations import --path integrations/rillet-webhook-capture/rillet-webhook-capture.yml --profile dealhub-dev`
2. Designer → test configuration: copy the flow's webhook URL.
3. Rillet sandbox → Organization Settings → Webhooks: add a webhook to that URL for `invoice-payment-updated`
   (one of 5 per org). Copy the generated token into `Rillet Webhook Token` (test configuration). Not in git, not in chat.
4. Rillet UI: record a payment on INV-TEST-1, then delete it.
5. Read each execution's Capture result (designer → executions), or
   `npx prism executions step-result get -e <executionId> -s Capture --profile dealhub-dev --yes -p .tmp/…json`
   (`--yes`: the CLI marks it as mutating because of the local file; it only queries. It then fails its own output
   schema check, but the file is written. `executions steps/get` don't find test-instance executions)
6. Record the answers in `docs/apps/rillet.md` (Webhooks, Discrepancies) and arc 0007. A sanitized body can become a
   fixture.
7. Clean-up: delete the Rillet webhook, then this integration in DEV.
