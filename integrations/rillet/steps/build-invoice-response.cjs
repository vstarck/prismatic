// response { id, tranId } is what the router reads: internalId = the Rillet invoice id, externalId = the DealHub
// invoice number. An invoice held for approval isn't an invoice yet: it returns { error }, so the router reports
// FAILURE.
module.exports = async ({ logger, configVars }, stepResults) => {
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const lookup = stepResults.findInvoice.results;
  const wasFound = lookup?.found === true;
  const created = stepResults.createInvoice?.results;

  if (!wasFound && created?.held) {
    const error = `INVOICE_PENDING_APPROVAL_IN_ERP: invoice ${number} waits for approval in Rillet.`;
    return { data: { held: true, response: { error } } };
  }
  // DealHub numbers invoices per entity, and Find Invoice searches by the number (the router's entityId): an invoice
  // found in another subsidiary than this entity's is another entity's invoice, or the mapping changed since.
  const subsidiaryId = stepResults.getSubsidiary.results.subsidiaryId;
  if (wasFound && lookup.invoice?.subsidiary_id !== subsidiaryId) {
    const where = `subsidiary ${lookup.invoice?.subsidiary_id}; this invoice's entity maps to ${subsidiaryId}`;
    throw new Error(`INVOICE_CREATE_FAILED: invoice ${number} already exists in Rillet under ${where}.`);
  }
  const id = (wasFound ? lookup.invoice : created?.invoice)?.id;
  assert(id, `INVOICE_CREATE_FAILED: no Rillet invoice for invoice ${number}.`);

  logger.info(`Invoice ${number}: ${wasFound ? "found" : "created"} in Rillet (${id})`);
  return { data: { held: false, response: { id, tranId: number } } };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
