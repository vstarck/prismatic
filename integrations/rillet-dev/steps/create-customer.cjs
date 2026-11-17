// Code step "Create Customer". Paste this whole file into the code step.
// Runs only in the "Not Found" branch of "Customer Found?". Sends the body built by "Build Customer".
// Returns { id, name } of the new Rillet customer.

const SETTINGS_STEP = "validateRilletSettings";
const CUSTOMER_STEP = "buildCustomer";

module.exports = async ({ logger, configVars }, stepResults) => {
  const settings = stepResults[SETTINGS_STEP] && stepResults[SETTINGS_STEP].results;
  const customer = stepResults[CUSTOMER_STEP] && stepResults[CUSTOMER_STEP].results;
  assert(settings && settings.baseUrl, `No Rillet settings in step "${SETTINGS_STEP}". Run "Validate Rillet Settings" first.`);
  assert(customer && customer.body, `No customer in step "${CUSTOMER_STEP}".`);

  const res = await fetch(`${settings.baseUrl}/customers`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${String(configVars["RILLET_API_KEY"]).trim()}`,
      "X-Rillet-API-Version": settings.apiVersion,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(customer.body),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const detail = await res.json().then((b) => b && b.detail, () => null);
    const reason = res.status === 401 || res.status === 403 ? "AUTH_FAILED" : res.status < 500 ? "VALIDATION_ERROR" : "CUSTOMER_CREATE_FAILED";
    throw new Error(`${reason}: Rillet POST /customers failed for account ${customer.identifier}: HTTP ${res.status}${detail ? ` (${detail})` : ""}.`);
  }

  const created = await res.json();
  const result = { id: created.id, name: created.name };
  logger.info(`Rillet customer created for account ${customer.identifier}: ${JSON.stringify(result)}`);
  return { data: result };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
