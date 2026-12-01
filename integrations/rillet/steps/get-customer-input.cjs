// Takes exactly { customerId } (from Rillet Webhook, or a manual call): everything else is re-read from Rillet.
module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.accountSyncTrigger.results.body.data;
  const isPlainObject = data !== null && typeof data === "object" && !Array.isArray(data);
  const customerId = isPlainObject && typeof data.customerId === "string" ? data.customerId.trim() : "";
  if (!customerId || Object.keys(data).length !== 1) throw new Error("Account Sync expects { customerId }");

  return { data: { customerId } };
};
