// Code step "Get Invoice Payload" (flow "Invoice Posted"). Paste this whole file into the code step.
// Reads the body the Subskribe Generic Router posts: { dataPayload, account, entityId, entity, customerExternalId }
// (dataPayload = Subskribe's Payload: invoice, account, entity, plans, …). Returns:
// - invoiceId (the DealHub invoice id, router `entityId`), customerExternalId, invoice;
// - charges: { chargeId: display name } from dataPayload.plans, for the line descriptions;
// - accountFlowInput: the body for Invoke Flow → "Create Account Rillet" (same shape Xero sends its account flow).

const TRIGGER_STEP = "invoicePostedTrigger";

module.exports = async ({ logger, configVars }, stepResults) => {
  const trigger = stepResults[TRIGGER_STEP] && stepResults[TRIGGER_STEP].results;
  const data = trigger && trigger.body && trigger.body.data;
  assert(data && typeof data === "object", `MAPPING_INCOMPLETE: no body data in step "${TRIGGER_STEP}".`);

  const dataPayload = data.dataPayload || {};
  const invoice = dataPayload.invoice;
  assert(invoice && typeof invoice === "object", "MAPPING_INCOMPLETE: the event has no invoice.");
  assert(data.entityId, "MAPPING_INCOMPLETE: the event has no invoice id (entityId).");
  const account = dataPayload.account || data.account;
  assert(account && account.id, `MAPPING_INCOMPLETE: invoice ${invoice.invoiceNumber} has no account id.`);

  const charges = {};
  for (const plan of Object.values(dataPayload.plans || {})) {
    for (const charge of (plan && plan.charges) || []) {
      if (charge && charge.id) charges[charge.id] = charge.displayName || charge.name || null;
    }
  }

  return {
    data: {
      invoiceId: data.entityId,
      customerExternalId: data.customerExternalId || null,
      invoice,
      charges,
      accountFlowInput: {
        id: account.id,
        encodedId: account.id,
        account,
        billingContact: invoice.billingContact || null,
        shippingContact: invoice.shippingContact || null,
        customerExternalId: data.customerExternalId || null,
      },
    },
  };
};

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
