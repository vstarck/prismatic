# DEV – Rillet

Dev-only integration where the Rillet flows are built and tried in the designer. Arc 0005.
Scratchpad since the MVP (2026-11-17): the real integration is "Rillet" (`../rillet/`). Its DEV-only step files live in `steps/` here.
Renamed from "DEV – Rillet Smoke Test" on 2026-11-09, when it grew past the connection check.

| Flow | Steps (source of truth) |
|---|---|
| Rillet Health Check | `steps/validate-rillet-settings.cjs`, then `check-rillet-connection.cjs` (this folder) |
| Invoice (mock-driven) | `steps/`: validate-rillet-settings, get-dummy-payload, get-payload, create-invoice |
| Sync Account Rillet (mock-driven) | `steps/`: validate-rillet-settings, get-dummy-account-input, build-customer, find-customer, create-customer, build-account-response |
| Report Error (cross-flow) | `steps/get-dummy-error.cjs`, then `../rillet/steps/`: get-recipients, build-error-email, check-recipients; then SendGrid Send Email and Stop Execution "Return Report Error Response". **Sending is deliberately off for now** (decided 2026-11-10): the Stop step sits *before* Send Email, so no email goes out until it is moved after it |

### Report Error steps (`../rillet/steps/`)

- **Get Recipients:** config vars "Support Error Emails Recipients" (org) and "Client Error Emails Recipients"
  (customer), value lists as in NetSuite and Xero; a plain comma-separated string is accepted too. Invalid entries are
  dropped, duplicates too (ignoring case). Returns only the list (`"a@example.com,b@example.com"`, SendGrid's To
  format), never config vars: step results are stored with the execution. An empty list isn't an error here.
- **Build Error Email:** input is the Invoke Flow data (`reportErrorTrigger.results.body.data`), error contract
  schemaVersion 1: `{ schemaVersion: 1, error: { code, sourceFlow, objectType, objectId, userMessage, action?: {
  message }, details?: { erpMessage, traceId }, lastAttempt } }`, or the legacy NetSuite/Xero `{ errorTitle,
  errorMessage }`. Without caller data (a designer test) it uses "Get Dummy Error". Returns `{ to, subject, text,
  html, code, objectId }`; `to` is a copy of Get Recipients' list so a Stop Execution before Send Email shows the
  whole email (Send Email itself references `getRecipients.results`). Tenant = the Prismatic customer's name (each
  DealHub tenant is a customer), not a config var. The sender is set on Send Email ("Error Email From", "Error Email
  From Name").
- **Check Recipients:** right before Send Email; fails the run when there is nobody to send to. It is separate from
  Get Recipients so the flow still runs up to a Stop Execution used as a preview.

**Never deploy it to a real customer or the marketplace.** The rest of this page covers the health check.

- **Prismatic integration ID:** _TBD (after first save)_ · **Org / stack:** sandbox org, `https://app.prismatic.io`
- **Status:** being built in the designer. Latest export (under the old name): `examples/dealhub-dev/dev-rillet-smoke-test-export.yml`.

## Shape

```
Flow "Rillet Health Check"   (Response type: Synchronous · Security type: Secured by Organization)
  ⚡ Universal Webhook trigger (response inputs left empty)
  </> Code "Validate Rillet Settings"  → steps/validate-rillet-settings.cjs
        checks the three config vars (https, Rillet host, key shape, sandbox key vs production, version 4)
        returns { baseUrl, apiVersion, environment }, never the key
  </> Code "Check Rillet Connection"  → check-rillet-connection.cjs
        GET /api-key → GET /subsidiaries?limit=1, each must answer 2xx (status only, bodies ignored)
        returns { ok, baseUrl, apiVersion, environment, apiKeyStatus, subsidiariesStatus }
        throws on any failure → HTTP 400 {"error": …}. No retries: the full client lives elsewhere
  ■  Stop Execution "Return Health Check Response"
        statusCode 200 · contentType application/json · jsonBody = reference checkRilletConnection.results
```

Every flow ends with a Stop Execution step (convention, see `../rillet/TARGET.md` §6).

Config vars (page "Rillet", visibility **Organization**):

| Var | Type | Default | Notes |
|---|---|---|---|
| `RILLET_ENVIRONMENT` | picklist: `Sandbox`, `Production` | `Sandbox` | Picks the host (`sandbox.api.rillet.com` / `api.rillet.com`). Replaced the free-text `RILLET_API_BASE_URL` on 2026-11-10 |
| `RILLET_API_KEY` | string | **none** | Set on the instance and in the designer test config. A default is exported in plain text. Becomes a connection after the ping works |
| `RILLET_API_VERSION` | string | `4` | |

## Setup checklist

1. Create a **separate Rillet sandbox key** for Prismatic (Rillet limits requests per key; it can be revoked on its own).
2. Paste `steps/validate-rillet-settings.cjs` and `check-rillet-connection.cjs` into their code steps,
   unchanged. These files are the source of truth.
3. Set the flow to **Synchronous** and the security type to **Secured by Organization**; generate the org endpoint key.
4. Test in the designer with the key entered in the test configuration, not as a default.
5. Deploy to the **dev test customer** only and enter `RILLET_API_KEY` on the instance.
6. Call it (keys in `.env`: `SMOKE_URL`, `SMOKE_API_KEY`):
   ```bash
   curl -sL -H "Api-Key: $SMOKE_API_KEY" -H 'content-type: application/json' -d '{}' "$SMOKE_URL"
   ```
   Keep `-L` and no `-X POST`: harmless if the response comes back directly, and needed if a 303 redirect to S3
   comes back (it must become a GET).
7. Export → save as `integration.yaml` here → `node tools/iview/iview.mjs check` + `npm run secrets`, **and search the
   YAML by hand for the org endpoint key** (its YAML key is unknown, so the scanner may miss it). Replace secrets
   with placeholders before committing.

## Expected responses

| Case | HTTP | Body |
|---|---|---|
| Key valid | 200, **expected directly** (no 303 when the last step is Stop Execution). UNVERIFIED: the docs also say the body is then `null`; this call settles it | `{"ok":true,"apiKeyStatus":200,"subsidiariesStatus":200,…}` |
| Key rejected | 400 | `{"error":"Rillet GET /api-key failed: HTTP 401."}` |
| Var empty | 400 | `{"error":"RILLET_API_KEY is empty. …"}` (from Validate Rillet Settings, before any call) |
| Environment empty or unknown | 400 | `{"error":"RILLET_ENVIRONMENT \"…\" is not supported. Choose Sandbox or Production."}` (no call made) |
| Sandbox key, Production chosen | 400 | `{"error":"RILLET_API_KEY is a sandbox key but RILLET_ENVIRONMENT is Production."}` (no call made) |
| Wrong version | 400 | `{"error":"Unsupported RILLET_API_VERSION \"3\". Set it to 4."}` |
| Rillet unreachable / timeout (15 s) | 400 | `{"error":"fetch failed"}` (or a timeout error), straight from `fetch` |
| Missing or wrong `Api-Key` header | Prismatic's own rejection (status UNVERIFIED) | — |

## Running the step locally

The repo is ESM, so the step is `.cjs` and loads as CommonJS, as in Prismatic. With `.env` filled in:

```bash
set -a; . ./.env; set +a
node -e '
const cv = { RILLET_ENVIRONMENT: "Sandbox", RILLET_API_KEY: process.env.RILLET_API_KEY,
  RILLET_API_VERSION: process.env.RILLET_API_VERSION };
const run = (f, sr) => require(f)({ logger: console, configVars: cv }, sr).then((r) => r.data);
(async () => {
  const sr = { validateRilletSettings: { results: await run("./integrations/rillet-dev/steps/validate-rillet-settings.cjs", {}) } };
  console.log(await run("./integrations/rillet-dev/check-rillet-connection.cjs", sr));
})()'
```

Verified 2026-11-04 against the sandbox (single-step version): valid key → `ok` (both 200); bad key, version 3 and unreachable host → the
errors above. The key never appears in output or errors.

Verified 2026-11-09 with Validate Rillet Settings first: valid key → `ok` (`environment: sandbox`); bad key → 401
error; version 3 and a non-Rillet host → rejected by the validate step before any call; no validate step → a clear
error.

Verified 2026-11-10 with `RILLET_ENVIRONMENT`: `Sandbox` → `ok` (both 200). Empty, unknown or a pasted URL, and a
sandbox key with `Production`, are rejected before any call.

## Next

- Upgrade `RILLET_API_KEY` to a connection (Write Only), as the real integration needs.
- The full Rillet client (retries, error parsing, pagination, idempotency) is built separately, not in this step.
