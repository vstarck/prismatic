// A customer is ours when it carries a reference of the "External Reference Type" (Invoice Posted sets it to the
// DealHub account id). Rillet may change the type's case (Customer_Custom), so it is matched ignoring case.
module.exports = async ({ logger, configVars }, stepResults) => {
  const customerId = stepResults.getInput.results.customerId;
  const { found, customer } = stepResults.getCustomer.results;

  // A signed Rillet event named this customer, so not finding it means the connection is on another org or environment.
  if (!found || !customer) {
    throw new Error(
      `Rillet customer ${customerId} not found: ` +
        "the Rillet Connection may point at another Rillet org or environment than the webhook",
    );
  }

  const type = String(configVars["External Reference Type"] || "").trim();
  if (!type) throw new Error('Config var "External Reference Type" is empty');

  const reference = (customer.external_references ?? []).find((r) => r?.type?.toLowerCase() === type.toLowerCase());
  if (!reference?.id) {
    logger.info(`Rillet customer ${customerId} has no ${type} reference: not a DealHub account. Skipping.`);
    return { data: { shouldContinue: false, reason: "customer_not_ours", customerId, accountId: null, name: null } };
  }

  return { data: { shouldContinue: true, reason: null, customerId, accountId: reference.id, name: customer.name } };
};
