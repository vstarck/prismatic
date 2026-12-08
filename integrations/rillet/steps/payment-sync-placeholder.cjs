// DealHub's outbound "Payment Sync" event (Phase 2) until the flow is built: answers the router with a FAILURE and
// calls nothing. The trigger body stays on the run; the log shows only its shape (keys), never values.
const NOT_BUILT =
  "PAYMENT_SYNC_NOT_BUILT: DealHub → Rillet payments are not supported yet; nothing was recorded in Rillet.";

module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.paymentSyncTrigger.results.body.data;
  logger.warn(`Payment Sync not built yet. Event keys: ${keysOf(data)}; dataPayload keys: ${keysOf(data?.dataPayload)}.`);
  return { data: { response: { error: NOT_BUILT } } };
};

function keysOf(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "(none)";
  return Object.keys(value).sort().join(", ");
}
