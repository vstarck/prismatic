module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const { found, invoice } = stepResults.getInvoice.results;

  // A signed Rillet event named this invoice, so not finding it means the connection is on another org or environment.
  if (!found || !invoice) {
    throw new Error(
      `Rillet invoice ${invoiceId} not found: the Rillet Connection may point at another Rillet org or environment than the webhook`,
    );
  }

  // Invoice Posted gives every invoice one CUSTOMER_CUSTOM reference; Rillet returns it as Customer_Custom.
  const references = Array.isArray(invoice.external_references) ? invoice.external_references : [];
  if (!references.some((r) => r?.type?.toUpperCase() === "CUSTOMER_CUSTOM")) {
    logger.info(`Rillet invoice ${invoiceId} was not created by this integration (no CUSTOMER_CUSTOM reference). Skipping.`);
    return {
      data: { shouldContinue: false, reason: "invoice_not_ours", invoiceId, invoiceNumber: null, amountDue: null, total: null },
    };
  }

  return {
    data: {
      shouldContinue: true,
      reason: null,
      invoiceId,
      invoiceNumber: invoice.invoice_number,
      amountDue: invoice.amount_due.amount,
      total: invoice.total?.amount ?? null,
    },
  };
};
