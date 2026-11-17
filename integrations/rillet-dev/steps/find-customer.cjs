// Code step "Find Customer". Paste this whole file into the code step.
// Searches Rillet for the customer by its external reference (the DealHub account id), before any create.
// Returns { found, id, name }. The branch "Customer Found?" reads findCustomer.results.found.
//
// Rillet has no idempotency on POST /customers, so this search is the only guard against duplicates.
// Two matches means a duplicate already exists: fail, a person picks the right one.

const SETTINGS_STEP = "validateRilletSettings";
const CUSTOMER_STEP = "buildCustomer";

module.exports = async ({ logger, configVars }, stepResults) => {
  const settings = stepResults[SETTINGS_STEP] && stepResults[SETTINGS_STEP].results;
  const customer = stepResults[CUSTOMER_STEP] && stepResults[CUSTOMER_STEP].results;
  assert(settings && settings.baseUrl, `No Rillet settings in step "${SETTINGS_STEP}". Run "Validate Rillet Settings" first.`);
  assert(customer && customer.externalReference, `No customer in step "${CUSTOMER_STEP}".`);

  const { type, id } = customer.externalReference;
  const query = new URLSearchParams({ external_reference_type: type, external_reference_id: id, limit: "2" });
  const res = await fetch(`${settings.baseUrl}/customers?${query}`, {
    headers: headers(settings, configVars),
    signal: AbortSignal.timeout(15000),
  });
  await assertOk(res, `Rillet GET /customers for account ${id}`);

  const { customers = [] } = await res.json();
  assert(customers.length <= 1, `VALIDATION_ERROR: Rillet has ${customers.length} customers with external reference ${type} ${id}. Merge or remove the duplicate in Rillet, then resync.`);

  const match = customers[0];
  const result = match ? { found: true, id: match.id, name: match.name } : { found: false, id: null, name: null };
  logger.info(`Rillet customer for account ${id}: ${JSON.stringify(result)}`);
  return { data: result };
};

function headers(settings, configVars) {
  return {
    Authorization: `Bearer ${String(configVars["RILLET_API_KEY"]).trim()}`,
    "X-Rillet-API-Version": settings.apiVersion,
    Accept: "application/json",
  };
}

// 2xx or a typed failure. Rillet's "detail" is added when the body has one.
async function assertOk(res, what) {
  if (res.ok) return;
  const detail = await res.json().then((b) => b && b.detail, () => null);
  const reason = res.status === 401 || res.status === 403 ? "AUTH_FAILED" : res.status < 500 ? "VALIDATION_ERROR" : "RILLET_UNAVAILABLE";
  throw new Error(`${reason}: ${what} failed: HTTP ${res.status}${detail ? ` (${detail})` : ""}.`);
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
