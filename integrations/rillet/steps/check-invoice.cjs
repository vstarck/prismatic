module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const { found, invoice } = stepResults.getInvoice.results;

  // A signed Rillet event named this invoice, so not finding it means the connection is on another org or environment.
  if (!found || !invoice) {
    const where = "the Rillet Connection may point at another Rillet org or environment than the webhook";
    throw new Error(`Rillet invoice ${invoiceId} not found: ${where}`);
  }

  // Invoice Posted gives every invoice one CUSTOMER_CUSTOM reference; Rillet returns it as Customer_Custom.
  const references = invoice.external_references ?? [];
  if (!references.some((r) => r?.type?.toUpperCase() === "CUSTOMER_CUSTOM")) {
    const notOurs = "was not created by this integration (no CUSTOMER_CUSTOM reference)";
    logger.info(`Rillet invoice ${invoiceId} ${notOurs}. Skipping.`);
    return { data: { shouldContinue: false, reason: "invoice_not_ours", invoiceId, invoiceNumber: null, total: null } };
  }

  const invoiceNumber = invoice.invoice_number;
  return { data: { shouldContinue: true, reason: null, invoiceId, invoiceNumber, total: invoice.total.amount } };
};
