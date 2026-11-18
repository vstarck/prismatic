// Code step "Get Account Input" (flow "Create Account Rillet").
// Returns the account to sync, from the trigger body. Two callers:
// - Invoice Posted, through Invoke Flow: { id, encodedId, account, billingContact, shippingContact, customerExternalId }
// - a direct call (NetSuite Subskribe's account flow shape): the same keys without id, plus entity.
// Returns { accountId, name, customerExternalId, billingContact, shippingContact }.

module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.createAccountRilletTrigger.results.body.data;
  assert(data && typeof data === "object", "MAPPING_INCOMPLETE: the request has no body.");

  const account = data.account || {};
  assert(account.id, "MAPPING_INCOMPLETE: the event has no account id.");

  return {
    data: {
      accountId: account.id,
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
