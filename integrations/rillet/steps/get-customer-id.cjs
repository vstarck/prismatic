// Code step "Get Customer Id" (flow "Invoice Posted"). The Rillet customer for the invoice: the one "Find Customer"
// found, else the one "Sync Account" (Invoke Flow → "Create Account Rillet") returned as { id, tranId }.
// Returns { found: true, customerId }, or { found: false, response: { error } } for the early return
// "Return Customer Error" (the router reads `error` as FAILURE).

module.exports = async ({ logger, configVars }, stepResults) => {
  const number = stepResults.getInvoicePayload.results.invoice.invoiceNumber;
  const found = stepResults.findCustomer.results;
  const synced = stepResults.syncAccount && stepResults.syncAccount.results;

  const customerId = found && found.found ? found.customer.id : synced && synced.id;
  if (customerId) return { data: { found: true, customerId } };

  const reason = synced && synced.error ? ` ${synced.error}` : "";
  return {
    data: {
      found: false,
      response: { error: `CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer for invoice ${number}.${reason}` },
    },
  };
};
