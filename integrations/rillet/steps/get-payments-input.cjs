// Code step "Get Input" (flow "Update Invoice Payments").
// The flow works from an invoice id alone: { invoiceId } from Rillet Webhook (Invoke Flow), or from a manual call to
// its URL. Anything else is refused: every fact is re-read from Rillet and DealHub, so a caller can only name an invoice.
// Returns { invoiceId } (trimmed).

module.exports = async (_context, stepResults) => {
  const data = stepResults.updateInvoicePaymentsTrigger.results.body.data;
  const valid =
    data !== null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Object.keys(data).length === 1 &&
    typeof data.invoiceId === "string" &&
    data.invoiceId.trim() !== "";
  if (!valid) throw new Error("Update Invoice Payments expects { invoiceId }");

  return { data: { invoiceId: data.invoiceId.trim() } };
};
