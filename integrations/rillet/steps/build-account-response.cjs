// Rillet customers have no number, so tranId is the DealHub account id. callback is the ACCOUNT payload for "Send
// Account Callback": SUCCESS with the ids, or FAILURE with the reason (PRD Story 2: errors show on the account). Find
// Customer and Create Customer ignore errors, so a Rillet failure arrives here as their `error`.
module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getAccountInput.results;
  const lookup = stepResults.findCustomer.results;
  const created = stepResults.createCustomer?.results;
  const failure = (error) => {
    logger.warn(`Account ${input.accountId}: ${error}`);
    const callback = { customerExternalId: input.customerExternalId, status: "FAILURE", externalId: input.accountId };
    return { data: { found: false, response: { error }, callback: { ...callback, message: error } } };
  };

  const rilletError = lookup?.error || created?.error;
  if (rilletError) return failure(failureMessage(errorText(rilletError)));

  const wasFound = lookup?.found === true;
  const id = wasFound ? lookup.customer?.id : created?.id;
  if (!id) return failure(`CUSTOMER_CREATE_FAILED: no Rillet customer for account ${input.accountId}.`);

  const message = wasFound ? "Rillet customer found." : "Rillet customer created.";
  logger.info(`Account ${input.accountId}: ${message} (${id})`);

  return {
    data: {
      found: true,
      response: { id, tranId: input.accountId },
      callback: {
        customerExternalId: input.customerExternalId,
        status: "SUCCESS",
        internalId: id,
        externalId: input.accountId,
        message,
      },
    },
  };
};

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
