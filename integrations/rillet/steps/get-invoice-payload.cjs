// invoiceId is the router's entityId (the DealHub invoice id). Never change the idempotencyKey format: a re-sent
// invoice held for approval must get the same key (Create Invoice turns it into a UUID v8). accountSyncRequest is the
// body for Invoke Flow → "Account Sync" (NetSuite's shape). Only the fields later steps read: personal data where used.
module.exports = async ({ logger, configVars }, stepResults) => {
  const data = stepResults.invoicePostedTrigger.results.body.data;
  assert(data && typeof data === "object", "MAPPING_INCOMPLETE: the event has no body.");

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
      idempotencyKey: `dealhub:invoice:${data.entityId}`,
      accountId: account.id,
      customerExternalId: data.customerExternalId || null,
      invoice: pick(invoice, ["invoiceNumber", "invoiceDate", "dueDate", "currency", "total", "invoiceItems"]),
      entity: dataPayload.entity ? pick(dataPayload.entity, ["entityId", "displayId", "name"]) : null,
      charges,
      accountSyncRequest: {
        calledFromInvoicePosted: true,
        eventType: "Invoice Posted",
        entityId: account.id,
        customerExternalId: data.customerExternalId || null,
        syncSourceId: invoice.invoiceNumber,
        dataPayload: {
          account: pick(account, ["id", "name", "updatedOn"]),
          accountSyncData: pick(dataPayload.accountSyncData || {}, ["objectType", "erpInternalId"]),
          billingAddress: invoice.billingContact?.address ?? null,
          billingEmail: invoice.billingContact?.email ?? null,
        },
      },
    },
  };
};

function pick(object, keys) {
  return Object.fromEntries(keys.map((key) => [key, object[key] ?? null]));
}

// Throws with `message` when `condition` is falsy. The message becomes the HTTP 400 body of a synchronous flow.
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
