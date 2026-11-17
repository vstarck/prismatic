// Code step "Validate Rillet Settings". Run it first in every flow that calls Rillet.
// Paste this whole file into the code step. Source of truth is this file; keep the designer copy in sync.
//
// Config vars: RILLET_ENVIRONMENT (picklist: Sandbox | Production), RILLET_API_KEY (string for now, no default),
//              RILLET_API_VERSION (4).
// Success: returns { data: { baseUrl, apiVersion, environment } }, normalized. Later steps read these from
//          stepResults.validateRilletSettings.results, and read the key itself from configVars.
//          The key is NEVER returned: step results are stored with the execution and visible in its logs.
// Failure: throws → the flow stops before any Rillet call (HTTP 400 {"error": …} on a synchronous flow).

// The environment picks the host; no URL is typed anywhere, so the Bearer key can only go to a Rillet API host.
// Keys: the picklist options, lowercased. Values: the base URL and the `environment` returned to later steps.
const RILLET_ENVIRONMENTS = {
  sandbox: { baseUrl: "https://sandbox.api.rillet.com", environment: "sandbox" },
  production: { baseUrl: "https://api.rillet.com", environment: "production" },
};
const SUPPORTED_API_VERSIONS = ["4"];

module.exports = async ({ logger, configVars }, stepResults) => {
  const rawEnvironment = String(configVars["RILLET_ENVIRONMENT"] || "").trim();
  const apiKey = String(configVars["RILLET_API_KEY"] || "").trim();
  const apiVersion = String(configVars["RILLET_API_VERSION"] || "").trim();

  assert(rawEnvironment, "RILLET_ENVIRONMENT is empty. Choose Sandbox or Production on the instance.");
  const target = RILLET_ENVIRONMENTS[rawEnvironment.toLowerCase()];
  assert(target, `RILLET_ENVIRONMENT "${rawEnvironment}" is not supported. Choose Sandbox or Production.`);
  const { baseUrl, environment } = target;

  assert(apiKey, "RILLET_API_KEY is empty. Set it on the instance (never as a default).");
  assert(!/^bearer\s/i.test(apiKey), "RILLET_API_KEY must be the key only, without \"Bearer \".");
  assert(!/\s/.test(apiKey), "RILLET_API_KEY contains whitespace. Paste the key again.");
  // Sandbox keys start with "sandbox_" (observed on two keys, 2026-11). Catch a sandbox key aimed at production.
  assert(!(apiKey.startsWith("sandbox_") && environment === "production"), "RILLET_API_KEY is a sandbox key but RILLET_ENVIRONMENT is Production.");

  assert(SUPPORTED_API_VERSIONS.includes(apiVersion), `Unsupported RILLET_API_VERSION "${apiVersion}". Set it to ${SUPPORTED_API_VERSIONS.join(" or ")}.`);

  const settings = { baseUrl, apiVersion, environment };
  logger.info(`Rillet settings OK: ${JSON.stringify(settings)}`);
  return { data: settings };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
