// The customer "Find Customer" found, else the one "Sync Account" (Invoke Flow → "Create Account Rillet") returned.
// found: false feeds "Return Customer Error" (the router reads `error` as FAILURE).
module.exports = async ({ logger, configVars }, stepResults) => {
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const lookup = stepResults.findCustomer.results;
  const synced = stepResults.syncAccount?.results;

  const customerId = lookup?.found === true ? lookup.customer.id : synced?.id;
  if (customerId) return { data: { found: true, customerId } };

  const reason = synced?.error ? ` ${synced.error}` : "";
  const error = `CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer for invoice ${number}.${reason}`;
  return { data: { found: false, response: { error } } };
};
