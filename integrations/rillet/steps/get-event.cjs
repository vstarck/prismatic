// The trigger has already verified the signature and passes on only { entity, event, eventId, timestamp, id }.
module.exports = async ({ logger }, stepResults) => {
  const { entity, event, eventId, id } = stepResults.rilletWebhookTrigger.results.body.data;

  if (entity !== "INVOICE" || event !== "PAYMENT_UPDATED") {
    logger.info(`Ignored Rillet event ${entity}/${event} (${eventId})`);
    return { data: { shouldContinue: false, reason: "event_not_handled", flowInput: null } };
  }
  if (!id) throw new Error(`PAYMENT_UPDATED without an invoice id (event ${eventId})`);

  return { data: { shouldContinue: true, reason: null, flowInput: { invoiceId: id } } };
};
