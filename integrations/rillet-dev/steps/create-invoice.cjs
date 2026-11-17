// Code step "Create Rillet Invoice". Paste this whole file into the code step.
// Source of truth is this file; keep the designer copy in sync.
//
// Input: the request body, built by an earlier step (POST /invoices, scope REVENUE_RECOGNITION_ONLY).
//        Change PAYLOAD_STEP to that step's id (derived from its name, e.g. "Get Payload" → getPayload).
// Settings: from the "Validate Rillet Settings" step (validate-rillet-settings.cjs), which must run first.
//           The key is read from configVars (RILLET_API_KEY); that step never returns it.
//
// Only checks success or not. The full client (retries, error parsing, idempotency) lives elsewhere.
// Success = HTTP 200 only. 202 means "held for approval": no invoice exists yet, so it fails here.
// Returns { data: { id, tranId, ... } }: id = Rillet invoice id, tranId = invoice number (router callback contract).
// The flow then ends with a Stop Execution step "Return Invoice Response": statusCode 200, contentType
// application/json, jsonBody = reference createRilletInvoice.results. Keep "account" OUT of that step's name: the
// router sets entityType "account" when the last step's name contains it.

const SETTINGS_STEP = "validateRilletSettings";
const PAYLOAD_STEP = "getPayload";

module.exports = async ({ logger, configVars }, stepResults) => {
  const settings = stepResults[SETTINGS_STEP] && stepResults[SETTINGS_STEP].results;
  const payload = stepResults[PAYLOAD_STEP] && stepResults[PAYLOAD_STEP].results;

  assert(settings && settings.baseUrl, `No Rillet settings in step "${SETTINGS_STEP}". Run "Validate Rillet Settings" first.`);
  assert(payload && typeof payload === "object", `No invoice payload in step "${PAYLOAD_STEP}".`);

  const { baseUrl, apiVersion } = settings;
  const apiKey = String(configVars["RILLET_API_KEY"]).trim();

  const res = await fetch(`${baseUrl}/invoices`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Rillet-API-Version": apiVersion,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  assert(res.status !== 202, `Rillet is holding invoice ${payload.invoice_number} for approval (HTTP 202). Approve it in Rillet, then resync.`);
  assert(res.status === 200, `Rillet POST /invoices failed for invoice ${payload.invoice_number}: HTTP ${res.status}.`);

  const invoice = await res.json();
  const result = { id: invoice.id, tranId: invoice.invoice_number, status: invoice.status, total: invoice.total };
  logger.info(`Rillet invoice created: ${JSON.stringify(result)}`);
  return { data: result };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
