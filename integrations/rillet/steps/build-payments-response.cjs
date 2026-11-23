// Fails the run when any payment failed: Rillet already got its 2xx, so recovery is the next event on the invoice or
// a manual run. Otherwise returns DealHub's usual { id, tranId }.
module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const invoiceNumber = stepResults.checkInvoice.results.invoiceNumber;
  const loopResults = stepResults.loopOverItems?.results;
  const results = Array.isArray(loopResults) ? loopResults : [];

  const failedIds = results.filter((r) => r?.shouldContinue !== true).map((r) => r?.paymentId ?? "?");
  if (failedIds.length) throw new Error(`syncPayment failed for Rillet payment(s): ${failedIds.join(", ")}`);

  logger.info(`Synced ${results.length} Rillet payment(s) to DealHub for invoice ${invoiceId}`);
  return { data: { id: invoiceId, tranId: invoiceNumber } };
};
