// Two callers: Invoice Posted through Invoke Flow ({ id, encodedId, account, billingContact, shippingContact,
// customerExternalId }), or a direct call in NetSuite Subskribe's account-flow shape (the same keys without id).
// idempotencyKey: two runs creating the same account at once get one Rillet customer.
module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.createAccountRilletTrigger.results.body.data;
  assert(data && typeof data === "object", "MAPPING_INCOMPLETE: the request has no body.");

  const account = data.account || {};
  assert(account.id, "MAPPING_INCOMPLETE: the event has no account id.");

  return {
    data: {
      accountId: account.id,
      idempotencyKey: `dealhub:account:${account.id}`,
      name: String(account.name || "").trim(),
      customerExternalId: data.customerExternalId || null,
      billingContact: data.billingContact || null,
      shippingContact: data.shippingContact || null,
    },
  };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
