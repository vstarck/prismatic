// response { id, tranId } is what the router reads: internalId = the Rillet invoice id, externalId = the DealHub
// invoice number. An invoice held for approval isn't an invoice yet: it returns { error }, so the router reports
// FAILURE.
module.exports = async ({ logger, configVars }, stepResults) => {
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const found = stepResults.findInvoice.results;
  const created = stepResults.createInvoice && stepResults.createInvoice.results;

  if (!(found && found.found) && created && created.held) {
    const error = `INVOICE_PENDING_APPROVAL_IN_ERP: invoice ${number} waits for approval in Rillet.`;
    return { data: { held: true, response: { error } } };
  }
  const invoice = found && found.found ? found.invoice : created && created.invoice;
  const id = invoice && invoice.id;
  assert(id, `INVOICE_CREATE_FAILED: no Rillet invoice for invoice ${number}.`);

  logger.info(`Invoice ${number}: ${found && found.found ? "found" : "created"} in Rillet (${id})`);
  return { data: { held: false, response: { id, tranId: number } } };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
