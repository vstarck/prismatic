// PRD Story 2: by the ERP id DealHub holds first (gone from Rillet → CUSTOMER_NOT_FOUND_IN_ERP, no new customer); else
// by our reference, else the one Sync Account created. The ACCOUNT callback goes out when found by reference (the ids)
// or gone from Rillet (FAILURE). found: false feeds "Return Customer Error" (the router reads `error` as FAILURE).
module.exports = async ({ logger, configVars }, stepResults) => {
  const { invoice, customerErpId, accountId, customerExternalId } = stepResults.getInvoicePayload.results;
  const number = invoice.invoiceNumber;
  const notFound = (error) => ({ data: { found: false, response: { error } } });

  if (customerErpId) {
    const linked = stepResults.getCustomer.results;
    if (!linked?.found) {
      const error = `CUSTOMER_NOT_FOUND_IN_ERP: invoice ${number}: Rillet no longer has the account's customer ${customerErpId}.`;
      const callback = {
        customerExternalId,
        status: "FAILURE",
        externalId: accountId,
        message: `CUSTOMER_NOT_FOUND_IN_ERP: Rillet no longer has customer ${customerErpId}. Resync the account first.`,
      };
      return { data: { found: false, response: { error }, sendAccountCallback: true, callback } };
    }
    return { data: { found: true, customerId: linked.customer.id, sendAccountCallback: false } };
  }

  const lookup = stepResults.findCustomer.results;
  if (lookup?.found === true) {
    const customerId = lookup.customer.id;
    const callback = {
      customerExternalId,
      status: "SUCCESS",
      internalId: customerId,
      externalId: accountId,
      message: "Rillet customer found.",
    };
    return { data: { found: true, customerId, sendAccountCallback: true, callback } };
  }

  const synced = stepResults.syncAccount?.results;
  if (synced?.id) return { data: { found: true, customerId: synced.id, sendAccountCallback: false } };
  const reason = synced?.error ? ` ${synced.error}` : "";
  return notFound(`CUSTOMER_NOT_FOUND_IN_ERP: no Rillet customer for invoice ${number}.${reason}`);
};
