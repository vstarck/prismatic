// Placeholder: DealHub's router hard-codes Order Executed (ACCOUNT) → a flow named "Account Sync". DealHub → Rillet
// account sync isn't built yet (TARGET Q29), so skip: `ignoreCallback` stops the router's callback, as Xero's skips.
module.exports = async ({ logger }, stepResults) => {
  const data = stepResults.accountSyncTrigger.results.body.data;
  const event = data && typeof data === "object" && data.entityId ? `${data.entity} ${data.entityId}` : "event";
  logger.info(`Account Sync: not built yet, ${event} skipped`);

  return { data: { error: "Account Sync (DealHub → Rillet) is not built yet", ignoreCallback: true } };
};
