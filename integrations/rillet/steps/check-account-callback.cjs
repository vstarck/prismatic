// Two callers: Create Account Rillet and Invoice Posted, after "Send Account Callback". That step ignores errors (a
// DealHub hiccup must not fail the account or the invoice), so a failed callback is logged here at error level, where a
// "Log Level" alert monitor can catch it. No payload in the log.
module.exports = async ({ logger, configVars }, stepResults) => {
  const error = stepResults.sendAccountCallback.results?.error;
  if (!error) return { data: { sent: true } };

  const { accountId } = (stepResults.getAccountInput || stepResults.getInvoicePayload).results;
  logger.error(`DealHub ACCOUNT callback failed for account ${accountId}: ${errorText(error)}`);
  return { data: { sent: false } };
};

// A step that ignores errors carries a string or an error object. Only its message: the object may hold the request.
function errorText(error) {
  if (typeof error === "string") return error;
  return error?.message || "unknown error";
}
