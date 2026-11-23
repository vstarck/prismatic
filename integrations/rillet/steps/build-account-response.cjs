// Rillet customers have no number, so tranId is the DealHub account id. found: false (no customer id) feeds
// "Return Customer Error"; callback is the ACCOUNT payload for "Send Account Callback".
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

