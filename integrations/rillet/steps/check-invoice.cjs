// Code step "Check Invoice" (flow "Update Invoice Payments").
// Decides whether the invoice is one this integration created: Invoice Posted gives every invoice one CUSTOMER_CUSTOM
// external reference (Rillet stores it as Customer_Custom, so compare case-insensitively).
// Returns { ours, invoiceNumber, amountDue, response }: amountDue is Rillet's decimal string; response is the body of
// "Return Skipped" when the flow stops (not found, not ours).

module.exports = async ({ logger }, stepResults) => {
  const invoiceId = stepResults.getInput.results.invoiceId;
  const { found, invoice } = stepResults.getInvoice.results;

  const skip = (skipped) => {
    logger.info(`Update Invoice Payments stopped: ${skipped} for Rillet invoice ${invoiceId}`);
    return { data: { ours: false, invoiceNumber: null, amountDue: null, response: { invoiceId, skipped } } };
  };

  if (!found || !invoice) return skip("NOT_FOUND");
  const references = Array.isArray(invoice.external_references) ? invoice.external_references : [];
  if (!references.some((r) => /^customer_custom$/i.test(String(r && r.type)))) return skip("NOT_OURS");

  return {
    data: { ours: true, invoiceNumber: invoice.invoice_number, amountDue: invoice.amount_due.amount, response: null },
  };
};
