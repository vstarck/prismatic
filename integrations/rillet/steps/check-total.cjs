// PRD Story 8: "Zero-total invoices do not sync. Negative-total invoices do not sync: NEGATIVE_INVOICE_TOTAL." A zero
// total stops as a success with nothing created (maintainer, 2026-12-02); a negative one as a failure.
module.exports = async ({ logger }, stepResults) => {
  const { invoice } = stepResults.getInvoicePayload.results;
  const number = invoice.invoiceNumber;
  const total = invoice.total;
  if (typeof total !== "number" || !Number.isFinite(total)) {
    throw new Error(`MAPPING_INCOMPLETE: invoice ${number} has no total.`);
  }

  if (total > 0) return { data: { hasTotal: true, response: null } };
  if (total === 0) {
    logger.info(`Invoice ${number} has a zero total: not recorded in Rillet (PRD).`);
    return { data: { hasTotal: false, response: { tranId: number } } };
  }
  const error =
    `NEGATIVE_INVOICE_TOTAL: invoice ${number} has a negative total (${total}). ` + "Issue a credit memo instead.";
  return { data: { hasTotal: false, response: { error } } };
};
