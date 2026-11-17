// Code step "Get Invoice Payload" (flow "Invoice Posted"). Paste this whole file into the code step.
// Reads the body the Subskribe Generic Router posts: { dataPayload, account, entityId, entity, customerExternalId }
// (dataPayload = Subskribe's Payload: invoice, account, entity, plans, …). Returns:
// - invoiceId (the DealHub invoice id, router `entityId`), customerExternalId, invoice;
// - idempotencyKey: a UUID derived from invoiceId (Rillet's idempotency_key must be a UUID; same invoice, same key);
// - charges: { chargeId: display name } from dataPayload.plans, for the line descriptions;
// - accountFlowInput: the body for Invoke Flow → "Create Account Rillet" (same shape Xero sends its account flow).

const crypto = require("crypto");

const TRIGGER_STEP = "invoicePostedTrigger";
// Fixed namespace for idempotency keys. Never change it: re-sent events must get the same key as the first one.
const IDEMPOTENCY_NAMESPACE = "73619983-8d91-407e-a934-1e43713d6253";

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
      idempotencyKey: uuidV5(String(data.entityId), IDEMPOTENCY_NAMESPACE),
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

// Name-based UUID, version 5 (RFC 4122 §4.3): SHA-1 of namespace + name, with the version and variant bits set.
function uuidV5(name, namespace) {
  const hash = crypto
    .createHash("sha1")
    .update(Buffer.from(namespace.replace(/-/g, ""), "hex"))
    .update(name, "utf8")
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
module.exports.uuidV5 = uuidV5; // for the tests; Prismatic only calls module.exports

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
