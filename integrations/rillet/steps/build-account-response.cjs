// Rillet customers have no number, so tranId is the DealHub account id. Without a customer, found: false feeds
// "Return Customer Error"; otherwise callback is the ACCOUNT payload for "Send Account Callback".
module.exports = async ({ logger, configVars }, stepResults) => {
  const input = stepResults.getAccountInput.results;
  const lookup = stepResults.findCustomer.results;
  const wasFound = lookup?.found === true;
  const customer = wasFound ? lookup.customer : stepResults.createCustomer?.results;
  const id = customer?.id;
  if (!id) {
    const error = `CUSTOMER_CREATE_FAILED: no Rillet customer for account ${input.accountId}.`;
    return { data: { found: false, response: { error } } };
  }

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
