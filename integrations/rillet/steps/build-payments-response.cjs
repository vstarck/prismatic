// Code step "Build Response" (flow "Update Invoice Payments").
// Ends the run: fails it when any syncPayment failed (Rillet already got its 2xx: recovery is the next event on the
// invoice, or a manual run of this flow). Otherwise returns DealHub's usual result, { id, tranId } (Invoice Posted's
// shape), here the Rillet invoice id and number.

module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const invoiceNumber = stepResults.checkInvoice.results.invoiceNumber;
  const loopResults = stepResults.loopOverItems && stepResults.loopOverItems.results;
  const results = Array.isArray(loopResults) ? loopResults : [];

  const failed = results.filter((r) => !r || !r.ok).map((r) => (r && r.paymentId) || "?");
  if (failed.length) throw new Error(`syncPayment failed for Rillet payment(s): ${failed.join(", ")}`);

  logger.info(`Synced ${results.length} Rillet payment(s) to DealHub for invoice ${invoiceId}`);
  return { data: { id: invoiceId, tranId: invoiceNumber } };
};
