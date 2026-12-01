// Stub until DealHub has an endpoint to read and update an account (arc 0008): logs the update it would send.
module.exports = async ({ logger }, stepResults) => {
  const { customerId, accountId, name } = stepResults.checkCustomer.results;
  const result = { id: accountId, tranId: customerId, sent: false };

  const newName = String(name ?? "").trim();
  if (!newName) {
    logger.warn(`Rillet customer ${customerId} has no name: nothing to set on DealHub account ${accountId}`);
    return { data: { ...result, reason: "no_name" } };
  }

  logger.info(`DealHub account ${accountId}: would set name to "${newName}" (no DealHub endpoint yet)`);
  return { data: { ...result, reason: "no_dealhub_endpoint" } };
};
