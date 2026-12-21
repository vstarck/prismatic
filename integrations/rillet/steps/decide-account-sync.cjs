// What Account Sync does with the account, as NetSuite's Account Sync minus its frozen checks (a Rillet customer has
// no subsidiary or currency). Compares DealHub's values (Build Customer's body) with the Rillet customer; fields holds
// only what differs, for Update Customer Fields. Rillet errors arrive as `error` (the lookups ignore errors).
module.exports = async ({ logger, configVars }, stepResults) => {
  const { accountId, erpId } = stepResults.getAccountInput.results;
  const body = stepResults.buildCustomer.results;
  const lookup = erpId ? stepResults.getCustomer.results : stepResults.findCustomer.results;
  const decision = (action, customerId, fields = {}, changed = [], error = null) => ({
    data: { action, customerId, fields, changed, error },
  });
  const fail = (error) => decision("fail", null, {}, [], error);

  if (body?.error) return fail(errorText(body.error));
  if (lookup?.error) return fail(failureMessage(errorText(lookup.error)));
  if (!lookup?.found) {
    if (!erpId) return decision("create", null);
    return fail(`CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer ${erpId}. Resync the account first.`);
  }

  const customer = lookup.customer;
  const fields = {};
  const changed = [];
  if (body.name !== customer.name) {
    fields.name = body.name;
    fields.name_on_invoice = body.name; // Rillet set it from the name: a rename must reach the invoices
    changed.push("name");
  }
  const address = body.billing_addresses?.[0];
  if (address && !sameAddress(address, customer.billing_addresses?.[0])) {
    // DealHub's address replaces the list; never with `address`: Rillet refuses both on update (400, 2026-12-21).
    fields.billing_addresses = [address];
    changed.push("billing address");
  }
  if (body.emails?.length && !customer.emails?.length) {
    fields.emails = body.emails; // fills, never replaces: an account event carries no email
    changed.push("email");
  }

  logger.info(`Account ${accountId}: Rillet customer ${customer.id}, changed: ${changed.join(", ") || "nothing"}`);
  return decision(changed.length ? "update" : "none", customer.id, fields, changed);
};

// Build Customer's address fields, trimmed, country upper-case; Rillet's own address id is not compared.
function sameAddress(a, b) {
  if (!b) return false;
  const KEYS = ["line1", "line2", "city", "state", "zip_code", "country"];
  const norm = (address, key) => String(address[key] || "").trim().toLowerCase();
  return KEYS.every((key) => norm(a, key) === norm(b, key));
}

// The PRD's typed reason from the component's message (`Rillet <METHOD> <path> failed: HTTP <status>`, or the network
// error when Rillet did not answer). Rillet's body never reaches the message: it can echo customer data.
function failureMessage(text) {
  const status = Number(/failed: HTTP (\d{3})/.exec(text)?.[1]);
  if (status === 401 || status === 403) {
    return "AUTH_FAILED: Rillet rejected the API key. Check the key and the environment in the integration settings.";
  }
  if (status === 429 || status >= 500 || (!status && /^Rillet \S+ \S+ failed: /.test(text))) {
    return "CUSTOMER_CREATE_FAILED: Rillet did not answer. Resync.";
  }
  if (status >= 400) return `VALIDATION_ERROR: Rillet rejected the customer (HTTP ${status}).`;
  return `CUSTOMER_CREATE_FAILED: ${text}`;
}

// A step that ignores errors carries a string or an error object. Only its message: the object may hold the request.
function errorText(error) {
  if (typeof error === "string") return error;
  return error?.message || "unknown error";
}
