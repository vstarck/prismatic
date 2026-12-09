// Account Sync's outcome in NetSuite's shapes. The router reads `response` (id/tranId, or error) and sends the ACCOUNT
// callback; called from Invoice Posted, the flow sends `callback` itself and answers with ignoreCallback. Always 200:
// Invoke Flow throws on any other status. Rillet errors arrive as `error` (the Rillet steps ignore errors).
module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getAccountInput.results;
  const decision = stepResults.decideAccountSync.results;
  const { id, message, error } = outcome(decision, stepResults);
  if (error) logger.warn(`Account ${input.accountId}: ${error}`);

  const callback = { customerExternalId: input.customerExternalId, status: error ? "FAILURE" : "SUCCESS" };
  if (!error) callback.internalId = id;
  Object.assign(callback, { externalId: input.accountId, message: error || message, syncSourceId: input.syncSourceId });

  const response = input.calledFromInvoicePosted
    ? invoiceAnswer(input, id, error)
    : routerAnswer(input, id, message, error);
  return { data: { accountSynced: !error, customerId: id, response, callback } };
};

// { id, message } when the customer is in Rillet, else { error }.
function outcome(decision, stepResults) {
  switch (decision.action) {
    case "fail":
      return { error: decision.error };
    case "none":
      return { id: decision.customerId, message: "Success. Rillet customer up to date." };
    case "update": {
      const updateError = stepResults.updateCustomerFields?.results?.error;
      if (updateError) return { error: failureMessage(errorText(updateError), "CUSTOMER_UPDATE_FAILED") };
      const fields = decision.changed.join(", ");
      return { id: decision.customerId, message: `Success. Rillet updated these fields: ${fields}.` };
    }
    default: {
      const created = stepResults.createCustomer?.results;
      if (created?.id) return { id: created.id, message: "Success. Rillet created the customer." };
      // A failed create searched again (NetSuite's "Duplicate"): a 409 means another run created it.
      const refound = stepResults.findCustomerAgain?.results;
      if (refound?.found) return { id: refound.customer.id, message: "Success. Rillet customer found." };
      const text = errorText(created?.error);
      if (/failed: HTTP 409/.test(text)) {
        return { error: "CUSTOMER_CREATE_FAILED: Rillet is creating this customer in another run. Resync." };
      }
      return { error: failureMessage(text, "CUSTOMER_CREATE_FAILED") };
    }
  }
}

function routerAnswer(input, id, message, error) {
  if (error) return { error, status: "FAILURE", syncSourceId: input.syncSourceId };
  const { accountId: tranId, syncSourceId, objectUpdatedOn } = input;
  return { id, tranId, syncSourceId, objectUpdatedOn, flowSyncMessage: message };
}

// `failure` is what Invoice Posted stops with: no ignoreCallback, so the router still reports the invoice's FAILURE.
function invoiceAnswer(input, id, error) {
  const answer = { id: id || "", tranId: input.accountId, accountSynced: !error, error: error || "" };
  answer.ignoreCallback = true;
  if (!error) return answer;
  const document = input.syncSourceDocument || `invoice ${input.syncSourceId}`;
  const invoiceError = `CUSTOMER_NOT_FOUND_IN_ERP: ${document}: the account did not sync. ${error}`;
  return { ...answer, failure: { error: invoiceError } };
}

// The PRD's typed reason from the component's message (`Rillet <METHOD> <path> failed: HTTP <status>`, or the network
// error when Rillet did not answer). Rillet's body never reaches the message: it can echo customer data.
function failureMessage(text, failedCode) {
  const status = Number(/failed: HTTP (\d{3})/.exec(text)?.[1]);
  if (status === 401 || status === 403) {
    return "AUTH_FAILED: Rillet rejected the API key. Check the key and the environment in the integration settings.";
  }
  if (status === 429 || status >= 500 || (!status && /^Rillet \S+ \S+ failed: /.test(text))) {
    return `${failedCode}: Rillet did not answer. Resync.`;
  }
  if (status >= 400) return `VALIDATION_ERROR: Rillet rejected the customer (HTTP ${status}).`;
  return `${failedCode}: ${text}`;
}

// A step that ignores errors carries a string or an error object. Only its message: the object may hold the request.
function errorText(error) {
  if (typeof error === "string") return error;
  return error?.message || "unknown error";
}
