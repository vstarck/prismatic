// Code step "Check Rillet Connection" (flow "Rillet Health Check", integration "DEV – Rillet").
// Paste this whole file into the code step. Source of truth is this file; keep the designer copy in sync.
//
// Settings: from the "Validate Rillet Settings" step (../rillet/steps/validate-rillet-settings.cjs), which runs
// first and checks the three config vars. The key is read from configVars (RILLET_API_KEY); that step never
// returns it.
//
// Only checks that Rillet answers 2xx. The full client (retries, error parsing, pagination) lives elsewhere.
// Success: returns { data: {...} }. The flow then ends with a Stop Execution step "Return Health Check Response":
//          statusCode 200, contentType application/json, jsonBody = reference checkRilletConnection.results.
// Failure: throws → HTTP 400 {"error": "<message>"}. The API key is never logged or returned.

const SETTINGS_STEP = "validateRilletSettings";

module.exports = async ({ logger, configVars }, stepResults) => {
  const settings = stepResults[SETTINGS_STEP] && stepResults[SETTINGS_STEP].results;
  assert(settings && settings.baseUrl, `No Rillet settings in step "${SETTINGS_STEP}". Run "Validate Rillet Settings" first.`);

  const { baseUrl, apiVersion, environment } = settings;
  const apiKey = String(configVars["RILLET_API_KEY"]).trim();

  const get = async (path) => {
    const res = await fetch(baseUrl + path, {
      headers: { Authorization: `Bearer ${apiKey}`, "X-Rillet-API-Version": apiVersion },
      signal: AbortSignal.timeout(15000),
    });
    assert(res.ok, `Rillet GET ${path} failed: HTTP ${res.status}.`);
    return res.status;
  };

  const result = {
    ok: true,
    baseUrl,
    apiVersion,
    environment,
    apiKeyStatus: await get("/api-key"), // key check (200, empty body)
    subsidiariesStatus: await get("/subsidiaries?limit=1"), // proves the key can read the org
  };
  logger.info(`Rillet OK: ${JSON.stringify(result)}`);
  return { data: result };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
