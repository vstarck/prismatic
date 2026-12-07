module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const { found, invoice } = stepResults.getInvoice.results;

  // A signed Rillet event named this invoice, so not finding it means the connection is on another org or environment.
  if (!found || !invoice) {
    throw new Error(
      `Rillet invoice ${invoiceId} not found: ` +
        "the Rillet Connection may point at another Rillet org or environment than the webhook",
    );
  }

  // Invoice Posted gives every invoice one CUSTOMER_CUSTOM reference; Rillet returns it as Customer_Custom.
  const references = invoice.external_references ?? [];
  if (!references.some((r) => r?.type?.toUpperCase() === "CUSTOMER_CUSTOM")) {
    logger.info(
      `Rillet invoice ${invoiceId} was not created by this integration (no CUSTOMER_CUSTOM reference). Skipping.`,
    );
    const data = { invoiceId, invoiceNumber: null, total: null, subsidiaryId: null };
    return { data: { shouldContinue: false, reason: "invoice_not_ours", ...data } };
  }

  // subsidiaryId: Sync Payment picks the subsidiary's DealHub bank account (temporary, design 2026-12-07).
  const invoiceNumber = invoice.invoice_number;
  const subsidiaryId = invoice.subsidiary_id ?? null;
  const total = invoice.total.amount;
  return { data: { shouldContinue: true, reason: null, invoiceId, invoiceNumber, total, subsidiaryId } };
};
