// The router's answer: { id, tranId } = the Rillet payment id (DealHub stores it on its payment), and PRD Story 11's
// message. A created payment without an id fails the run (the router reports FAILURE).
module.exports = async ({ logger, configVars }, stepResults) => {
  const checked = stepResults.checkPayment.results;
  const payment = checked.alreadyRecorded ? checked.payment : stepResults.createInvoicePayment?.results?.payment;
  const id = payment?.id;
  if (!id) throw new Error(`PAYMENT_CREATE_FAILED: Rillet returned no payment for invoice ${checked.invoiceNumber}.`);

  const message = checked.alreadyRecorded
    ? `Success. Rillet already had this payment on ${checked.invoiceNumber}.`
    : `Success. Rillet recorded the payment on ${checked.invoiceNumber}. Rillet invoice status: ${checked.status}.`;
  return { data: { response: { id, tranId: id, message } } };
};
