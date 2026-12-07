// The Rillet invoices to hand to Update Invoice Payments, once each: those of the listed payments (any invoice; that
// flow skips the ones that aren't ours or that DealHub doesn't know), or the given ones.
module.exports = async ({ logger, configVars }, stepResults) => {
  const { since, invoiceIds: given, list } = stepResults.getInput.results;
  const payments = list ? stepResults.listPayments.results.payments : [];
  const invoiceIds = list ? [...new Set(payments.map((p) => p?.invoice_id).filter(Boolean))] : given;

  logger.info(
    `Rillet Payments Sync: ${invoiceIds.length} invoice(s) to sync (${list ? `payments updated after ${since}` : "given"})`,
  );
  return { data: { since, invoiceIds, items: invoiceIds.map((invoiceId) => ({ invoiceId })) } };
};
