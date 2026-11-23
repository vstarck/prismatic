// Takes { invoiceId } only (from Rillet Webhook, or a manual call): every fact is re-read from Rillet and DealHub.
module.exports = async (_context, stepResults) => {
  const data = stepResults.updateInvoicePaymentsTrigger.results.body.data;
  const isPlainObject = data !== null && typeof data === "object" && !Array.isArray(data);
  const invoiceId = isPlainObject && typeof data.invoiceId === "string" ? data.invoiceId.trim() : "";

  if (!invoiceId || Object.keys(data).length !== 1) throw new Error("Update Invoice Payments expects { invoiceId }");
  return { data: { invoiceId } };
};
