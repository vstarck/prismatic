// The trigger has already verified the signature and passes on only { entity, event, eventId, timestamp, id }.
// route picks the work flow ("Route Event"); id is the invoice for a payment update, the customer for a customer update.
const ROUTES = {
  "INVOICE/PAYMENT_UPDATED": { route: "payments", input: (id) => ({ invoiceId: id }) },
  "CUSTOMER/UPDATED": { route: "account", input: (id) => ({ customerId: id }) },
};

module.exports = async ({ logger }, stepResults) => {
  const { entity, event, eventId, id } = stepResults.rilletWebhookTrigger.results.body.data;
  const name = `${entity}/${event}`;
  const handled = ROUTES[name];

  if (!handled) {
    logger.info(`Ignored Rillet event ${name} (${eventId})`);
    return { data: { route: null, reason: "event_not_handled", flowInput: null } };
  }
  if (!id) throw new Error(`${name} without an id (event ${eventId})`);

  return { data: { route: handled.route, reason: null, flowInput: handled.input(id) } };
};
