// Code step "Get Event" (flow "Rillet Webhook").
// Reads the event the Rillet Webhook trigger verified: { entity, event, eventId, timestamp, id }. The trigger passes on
// nothing else, so nothing here comes from the unverified body.
// Returns { paymentsChanged, flowInput }: INVOICE + PAYMENT_UPDATED → { invoiceId } for "Update Invoice Payments";
// any other event is logged and ignored (acknowledged: the flow is asynchronous).

module.exports = async ({ logger }, stepResults) => {
  const { entity, event, eventId, id } = stepResults.rilletWebhookTrigger.results.body.data;

  if (entity !== "INVOICE" || event !== "PAYMENT_UPDATED") {
    logger.info(`Ignored Rillet event ${entity}/${event} (${eventId})`);
    return { data: { paymentsChanged: false, flowInput: null } };
  }
  if (typeof id !== "string" || id === "") {
    throw new Error(`PAYMENT_UPDATED without an invoice id (event ${eventId})`);
  }
  return { data: { paymentsChanged: true, flowInput: { invoiceId: id } } };
};
