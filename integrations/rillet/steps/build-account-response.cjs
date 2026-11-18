// Code step "Build Account Response" (flow "Create Account Rillet").
// Picks the Rillet customer (found, or just created) and returns:
// - found: false when there is no customer id; then response is { error } for the early return "Return Customer Error";
// - response: { id, tranId } for the Stop Execution step "Return Account Response" (what callers read);
// - callback: the ACCOUNT payload for the "Send Account Callback" step (dealhub-billy, entityData).
// Rillet customers have no number, so externalId/tranId = the DealHub account id (spec §5.1).

module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getAccountInput.results;
  const found = stepResults.findCustomer.results;
  const created = stepResults.createCustomer && stepResults.createCustomer.results;
  const customer = found && found.found ? found.customer : created;
  const id = customer && customer.id;
  if (!id) {
    const error = `CUSTOMER_CREATE_FAILED: no Rillet customer for account ${input.accountId}.`;
    return { data: { found: false, response: { error } } };
  }

  const message = found && found.found ? "Rillet customer found." : "Rillet customer created.";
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

