// The router's answer for Credit Memo Application Sync: { id, tranId } = the Rillet application id and the DealHub
// settlement id (Campfire's shape). After the write, the memo must hold an application on our invoice.
module.exports = async ({ logger }, stepResults) => {
  const { invoiceId } = stepResults.getApplicationInput.results;
  const { alreadyApplied, applicationId, label } = stepResults.checkApplication.results;
  const { creditMemoNumber: memo, invoiceNumber: invoice, settlementId, amount, currency, dueAfter } = label;
  if (alreadyApplied) {
    return { data: { response: { id: applicationId, tranId: settlementId, message: `Success. Rillet already had this application of ${memo} on ${invoice}.` } } };
  }
  const applications = stepResults.applyCreditMemo?.results?.creditMemo?.applications || [];
  const ours = applications.find((application) => application.invoice_id === invoiceId);
  if (!ours?.id) throw new Error(`CREDIT_MEMO_APPLY_FAILED: Rillet kept no application of ${memo} on ${invoice}.`);
  logger.info(`Credit memo ${memo}: ${amount} ${currency} applied to ${invoice} (${ours.id})`);
  return {
    data: {
      response: {
        id: ours.id,
        tranId: settlementId,
        message: `Success. Rillet applied ${memo} to ${invoice} (${amount} ${currency}). Amount due now ${dueAfter} ${currency}.`,
      },
    },
  };
};
